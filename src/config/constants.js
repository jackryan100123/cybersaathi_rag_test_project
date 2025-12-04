/**
 * Application constants
 */

// Language codes
export const LANGUAGES = {
  ENGLISH: "en",
  HINDI: "hi",
  PUNJABI: "pa",
  HINGLISH: "hinglish",
};

// LLM Modes
export const LLM_MODES = {
  REMOTE: "remote",
  LOCAL: "local",
  HYBRID: "hybrid",
};

// Intent Types
export const INTENT_TYPES = {
  INFORMATION: "information",
  FAQ: "faq",
  REPORT: "report",
  URGENT: "urgent",
  EDUCATIONAL: "educational",
};

// Response Status
export const RESPONSE_STATUS = {
  SUCCESS: "success",
  ERROR: "error",
  PARTIAL: "partial",
};

// Error Messages
export const ERROR_MESSAGES = {
  INVALID_REQUEST: "Invalid request",
  LLM_ERROR: "Failed to get response from AI assistant",
  VECTOR_STORE_ERROR: "Vector store operation failed",
  EMBEDDING_ERROR: "Failed to generate embeddings",
  INGESTION_ERROR: "Knowledge base ingestion failed",
};

// Default Values
export const DEFAULTS = {
  CHUNK_SIZE: 1500,        // Optimal for RAG: balances context and granularity
  CHUNK_OVERLAP: 300,      // 20% overlap for better context continuity
  MIN_CHUNK_SIZE: 100,     // Minimum chunk size to avoid tiny fragments
  MAX_TOKENS: 1024,
  TEMPERATURE: 0.3,
  TOP_P: 0.9,
};

// Cyber Saathi Constants
export const CYBER_SAATHI = {
  NAME: "CyberSaathi",
  ROLE: "Chandigarh Cyber Police's official helpline chatbot",
  HELPLINE_1930: "1930",
  HELPLINE_CHANDIGARH: "0172-2749900",
  CYBERCRIME_PORTAL: "cybercrime.gov.in",
};

export default {
  LANGUAGES,
  LLM_MODES,
  INTENT_TYPES,
  RESPONSE_STATUS,
  ERROR_MESSAGES,
  DEFAULTS,
  CYBER_SAATHI,
};

