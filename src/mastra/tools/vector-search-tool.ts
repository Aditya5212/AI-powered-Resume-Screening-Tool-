import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { queryDocumentsByThread } from "../../services/documentProcessor.js";

/**
 * Vector similarity search tool for resume screening
 * 
 * This tool enables semantic search over uploaded resumes and job descriptions.
 * It searches through document chunks stored in the vector database to find
 * relevant information based on semantic similarity.
 * 
 * The tool automatically handles thread-based indexing, allowing searches
 * across resumes and job descriptions for a specific screening session.
 */
export const vectorSearchTool = createTool({
  id: "resume-vector-search",
  description: `Search through uploaded resumes and job descriptions using semantic similarity.
    Use this tool to find relevant information from resumes and job descriptions based on meaning and context.
    The tool searches across all document chunks stored for the current thread and returns the most relevant matches.
    
    Examples of when to use this tool:
    - "Find resumes with experience in React and TypeScript"
    - "Search for candidates with 5+ years of software engineering experience"
    - "Find job requirements related to machine learning"
    - "Search for education requirements in the job description"
    - "Find resumes matching specific skills mentioned in the job description"
    
    The tool automatically uses the threadId from the current conversation context.`,
  inputSchema: z.object({
    query: z.string().describe("The search query to find relevant information from resumes or job descriptions"),
    documentType: z.enum(["resume", "job-description"]).optional().describe("Optional: Filter search to specific document type. If not specified, searches both resumes and job descriptions"),
    topK: z.number().int().min(1).max(20).optional().default(5).describe("Number of top results to return (default: 5, max: 20)"),
    threadId: z.string().optional().describe("Optional: Thread ID for the search. If not provided, will use the current conversation thread from context"),
  }),
  outputSchema: z.object({
    relevantContext: z.string().describe("Combined text from the most relevant document chunks"),
    sources: z.array(z.object({
      id: z.string(),
      score: z.number().describe("Similarity score (0-1, higher is more relevant)"),
      documentType: z.enum(["resume", "job-description"]),
      chunkText: z.string(),
      originalFilename: z.string(),
      metadata: z.record(z.string(), z.any()),
    })).describe("Array of retrieval results with metadata"),
  }),
  execute: async ({ context, runtimeContext }) => {
    // Get threadId from context parameter or runtime context (set by memory system)
    const threadId = (context.threadId as string | undefined) || runtimeContext?.get<string>("threadId") || runtimeContext?.get<string>("thread");
    
    if (!threadId || typeof threadId !== "string") {
      throw new Error("threadId is required for vector search. Either provide it as a parameter or make sure you're using this tool within a conversation thread with memory enabled.");
    }

    // Extract and validate context values with explicit type checks
    const queryText = typeof context.query === "string" ? context.query : String(context.query);
    const documentTypeFilter: "resume" | "job-description" | undefined = 
      context.documentType === "resume" || context.documentType === "job-description" 
        ? context.documentType 
        : undefined;
    const topKValue = typeof context.topK === "number" ? context.topK : 5;

    // Query documents using the existing function
    const results = await queryDocumentsByThread(
      threadId,
      queryText,
      documentTypeFilter,
      topKValue
    );

    // Combine relevant chunks into a single context string
    const relevantContext = results
      .map((result, index) => {
        const source = result.metadata.documentType === "resume" ? "Resume" : "Job Description";
        return `[${source} - ${result.metadata.originalFilename}]\n${result.text}`;
      })
      .join("\n\n---\n\n");

    // Format sources for output
    const sources = results.map((result) => ({
      id: result.id,
      score: result.score,
      documentType: result.metadata.documentType,
      chunkText: result.text,
      originalFilename: result.metadata.originalFilename,
      metadata: result.metadata,
    }));

    return {
      relevantContext: relevantContext || "No relevant documents found for the query.",
      sources,
    };
  },
});

