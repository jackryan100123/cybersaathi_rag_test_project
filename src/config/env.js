import dotenv from "dotenv";

// Load environment variables
dotenv.config();

/**
 * Environment configuration
 * Centralized configuration for all environment variables
 */
export const config = {
  // Server
  server: {
    port: parseInt(process.env.PORT || "5000", 10),
    host: process.env.HOST || "0.0.0.0",
  },

  // LLM Configuration
  llm: {
    mode: process.env.LLM_MODE || "remote", // remote, local, hybrid
    useRag: process.env.USE_RAG === "true",
    local: {
      baseUrl: process.env.LOCAL_LLM_BASE_URL || "http://localhost:11434",
      model: process.env.LOCAL_LLM_MODEL || "llama3",
    },
    remote: {
      apiKey: process.env.GROQ_API_KEY,
      baseUrl:
        process.env.REMOTE_LLM_BASE_URL || "https://api.groq.com/openai/v1",
      model: process.env.REMOTE_LLM_MODEL || "llama-3.3-70b-versatile",
    },
  },

  // Embedding Configuration
  embedding: {
    mode: process.env.EMBEDDING_MODE || "fallback", // local, remote, fallback (default to fallback for easier setup)
    local: {
      url:
        process.env.LOCAL_EMBEDDING_URL ||
        "http://localhost:11434/api/embeddings",
    },
    model: process.env.EMBEDDING_MODEL || "all-MiniLM-L6-v2",
    dimensions: parseInt(process.env.EMBEDDING_DIMENSIONS || "384", 10),
  },

  // Vector Store Configuration
  vectorStore: {
    type: process.env.VECTOR_STORE_TYPE || "chroma", // chroma (default), memory (fallback)
    chroma: {
      persistDirectory: process.env.CHROMA_PERSIST_DIRECTORY || "./chroma_db",
      url:
        process.env.CHROMA_URL ||
        process.env.CHROMA_SERVER_URL ||
        "http://localhost:8000",
    },
  },

  // RAG Configuration
  rag: {
    topK: parseInt(process.env.RAG_TOP_K || "5", 10),
    similarityThreshold: parseFloat(
      process.env.RAG_SIMILARITY_THRESHOLD || "0.3"
    ), // Lower threshold for fallback embeddings
    maxHistoryTurns: parseInt(process.env.MAX_HISTORY_TURNS || "10", 10),
  },

  // Feature Flags
  features: {
    enableLangDetection: process.env.ENABLE_LANG_DETECTION !== "false",
    enableIntentClassification:
      process.env.ENABLE_INTENT_CLASSIFICATION === "true",
    enableRateLimiting: process.env.ENABLE_RATE_LIMITING === "true",
    rateLimit: {
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000", 10),
      maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "100", 10),
    },
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || "info",
  },

  // Knowledge Base
  knowledgeBase: {
    directory: process.env.KNOWLEDGE_BASE_DIR || "./Knowledge_data",
  },
};

// Validate required configuration
if (!config.llm.remote.apiKey && config.llm.mode === "remote") {
  console.warn("⚠️  WARNING: GROQ_API_KEY not set. Remote LLM will not work.");
}

export default config;
