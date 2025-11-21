import { Mastra } from "@mastra/core/mastra";
import { resumeScreeningAgent } from "./agents/resume-screening-agent.js";
import { LibSQLStore } from "@mastra/libsql";

export const mastra = new Mastra({
  agents: {
    resumeScreeningAgent,
  },
  observability: {
    default: {
      enabled: true,
    },
  },
  storage: new LibSQLStore({
    url: process.env.LIBSQL_URL || "file:./data/resume-screening.db", // Storage is required for tracing
  }),
  //   server: {
  //     port: 8080,
  //     host: "0.0.0.0",
  //   },
});
