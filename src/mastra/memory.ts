import { Memory } from "@mastra/memory";
import { LibSQLStore, LibSQLVector } from "@mastra/libsql";
import { fastembed } from "@mastra/fastembed";
import { mkdirSync } from "fs";
import { dirname, resolve } from "path";

// Ensure data directory exists
let dbPath = process.env.LIBSQL_URL || "file:./data/resume-screening.db";
if (dbPath.startsWith("file:")) {
  const dbFilePath = dbPath.replace("file:", "");
  // Resolve to absolute path to ensure it works from any working directory
  const absolutePath = resolve(process.cwd(), dbFilePath);
  const dbDir = dirname(absolutePath);
  try {
    mkdirSync(dbDir, { recursive: true });
  } catch (error) {}
  // Use absolute path for LibSQL
  dbPath = `file:${absolutePath}`;
}

// Create memory instance with LibSQL storage and vector database
export const memory = new Memory({
  storage: new LibSQLStore({
    url: dbPath,
  }),
  vector: new LibSQLVector({
    connectionUrl: dbPath,
  }),
  embedder: fastembed,
  options: {
    lastMessages: 10, // Keep last 10 messages in context
    semanticRecall: {
      topK: 5, // Retrieve top 5 most relevant messages
      messageRange: 2, // Include 2 messages before and after each match for context
    },
    threads: {
      generateTitle: true, // Automatically generate thread titles
    },
  },
});
