import { MDocument } from "@mastra/rag";
import { readFileSync } from "fs";
import { LibSQLVector } from "@mastra/libsql";
import { fastembed } from "@mastra/fastembed";
import { embedMany } from "ai";
import { resolve } from "path";
// import { PDFParse } from "pdf-parse";

// Dynamic import for pdf-parse (ESM compatibility)
async function parsePDF(buffer: Buffer): Promise<{ text: string }> {
  const pdfParseModule = await import("pdf-parse");
  // pdf-parse exports PDFParse class
  const PDFParse = pdfParseModule.PDFParse;
  // PDFParse is a class, instantiate and call getText method
  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText();
  return { text: result.text || "" };
}

// Get the vector store instance (reuse from memory config)
let vectorStore: LibSQLVector | null = null;

export function getVectorStore(): LibSQLVector {
  if (!vectorStore) {
    let dbPath = process.env.LIBSQL_URL || "file:./data/resume-screening.db";
    if (dbPath.startsWith("file:")) {
      const dbFilePath = dbPath.replace("file:", "");
      const absolutePath = resolve(process.cwd(), dbFilePath);
      dbPath = `file:${absolutePath}`;
    }
    vectorStore = new LibSQLVector({
      connectionUrl: dbPath,
    });
  }
  return vectorStore;
}

// Extract text from file based on type
async function extractTextFromFile(filePath: string, mimeType: string): Promise<string> {
  if (mimeType === "application/pdf") {
    const dataBuffer = readFileSync(filePath);
    const data = await parsePDF(dataBuffer);
    return data.text;
  } else if (mimeType === "text/plain") {
    return readFileSync(filePath, "utf-8");
  } else {
    throw new Error(`Unsupported file type: ${mimeType}`);
  }
}

// Process and store document with thread-based indexing
export async function processAndStoreDocument(
  filePath: string,
  mimeType: string,
  threadId: string,
  documentType: "resume" | "job-description",
  metadata?: Record<string, any>
): Promise<{
  chunksCount: number;
  vectorsStored: number;
  indexName: string;
}> {
  // 1. Extract text from file
  const text = await extractTextFromFile(filePath, mimeType);

  // 2. Create MDocument instance
  const doc = MDocument.fromText(text);

  // 3. Chunk the document
  // For resumes, use recursive strategy with sentence-aware separators
  // This preserves structure while keeping chunks manageable
  const chunks = await doc.chunk({
    strategy: "recursive",
    maxSize: 512, // Optimal for resume sections (skills, experience, education)
    overlap: 50, // Small overlap to maintain context between chunks
    separators: ["\n\n", "\n", ". ", " "], // Prioritize paragraph breaks, then sentences
  });

  // 4. Generate embeddings using fastembed
  const { embeddings } = await embedMany({
    model: fastembed,
    values: chunks.map((chunk) => chunk.text),
  });

  // 5. Prepare metadata for each chunk
  const chunkMetadata = chunks.map((chunk, index) => ({
    threadId,
    documentType,
    chunkIndex: index,
    chunkText: chunk.text,
    originalFilename: metadata?.filename || "unknown",
    uploadedAt: new Date().toISOString(),
    ...metadata,
  }));

  // 6. Create index name based on thread and document type
  // Format: resume_threadId or job-description_threadId
  const indexName = `${documentType}_${threadId}`.replace(/[^a-zA-Z0-9_]/g, "_");

  // 7. Get vector store and ensure index exists
  const store = getVectorStore();
  const embeddingDimension = embeddings[0]?.length || 384; // fastembed default is 384

  try {
    // Check if index exists, create if not
    const indexes = await store.listIndexes();
    if (!indexes.includes(indexName)) {
      await store.createIndex({
        indexName,
        dimension: embeddingDimension,
        metric: "cosine",
      });
    }
  } catch (error) {
    // Index might already exist, continue
    console.log(`Index ${indexName} setup:`, error instanceof Error ? error.message : "unknown");
  }

  // 8. Store embeddings with metadata
  await store.upsert({
    indexName,
    vectors: embeddings,
    metadata: chunkMetadata,
  });

  return {
    chunksCount: chunks.length,
    vectorsStored: embeddings.length,
    indexName,
  };
}

// Query documents by thread
export async function queryDocumentsByThread(
  threadId: string,
  queryText: string,
  documentType?: "resume" | "job-description",
  topK: number = 5
): Promise<Array<{
  id: string;
  score: number;
  metadata: {
    threadId: string;
    documentType: "resume" | "job-description";
    chunkIndex: number;
    chunkText: string;
    originalFilename: string;
    uploadedAt: string;
    [key: string]: any;
  };
  text: string;
}>> {
  const store = getVectorStore();

  // Generate query embedding
  const { embeddings: queryEmbeddings } = await embedMany({
    model: fastembed,
    values: [queryText],
  });

  const queryVector = queryEmbeddings[0];
  if (!queryVector) {
    throw new Error("Failed to generate query embedding");
  }

  // Determine which indexes to query
  const indexes: string[] = [];
  if (documentType) {
    indexes.push(`${documentType}_${threadId}`.replace(/[^a-zA-Z0-9_]/g, "_"));
  } else {
    // Query both resume and job-description indexes for this thread
    indexes.push(`resume_${threadId}`.replace(/[^a-zA-Z0-9_]/g, "_"));
    indexes.push(`job-description_${threadId}`.replace(/[^a-zA-Z0-9_]/g, "_"));
  }

  // Query all relevant indexes and combine results
  const allResults: Array<{
    id: string;
    score: number;
    metadata: {
      threadId: string;
      documentType: "resume" | "job-description";
      chunkIndex: number;
      chunkText: string;
      originalFilename: string;
      uploadedAt: string;
      [key: string]: any;
    };
    text: string;
  }> = [];

  for (const indexName of indexes) {
    try {
      const results = await store.query({
        indexName,
        queryVector,
        topK,
        filter: { threadId }, // Ensure we only get results for this thread
      });

      allResults.push(
        ...results
          .filter((result) => result.metadata) // Filter out results without metadata
          .map((result) => {
            const metadata = result.metadata!;
            return {
              id: result.id,
              score: result.score,
              metadata: {
                threadId: metadata.threadId as string,
                documentType: metadata.documentType as "resume" | "job-description",
                chunkIndex: metadata.chunkIndex as number,
                chunkText: metadata.chunkText as string,
                originalFilename: metadata.originalFilename as string,
                uploadedAt: metadata.uploadedAt as string,
                ...metadata,
              },
              text: (metadata.chunkText as string) || "",
            };
          })
      );
    } catch (error) {
      // Index might not exist yet, skip
      console.log(`Index ${indexName} not found, skipping`);
    }
  }

  // Sort by score and return top K
  return allResults
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

// Delete documents by thread (cleanup)
export async function deleteDocumentsByThread(
  threadId: string,
  documentType?: "resume" | "job-description"
): Promise<void> {
  const store = getVectorStore();

  const indexes: string[] = [];
  if (documentType) {
    indexes.push(`${documentType}_${threadId}`.replace(/[^a-zA-Z0-9_]/g, "_"));
  } else {
    indexes.push(`resume_${threadId}`.replace(/[^a-zA-Z0-9_]/g, "_"));
    indexes.push(`job-description_${threadId}`.replace(/[^a-zA-Z0-9_]/g, "_"));
  }

  for (const indexName of indexes) {
    try {
      await store.deleteIndex({ indexName });
    } catch (error) {
      // Index might not exist, ignore
      console.log(`Index ${indexName} not found for deletion`);
    }
  }
}

