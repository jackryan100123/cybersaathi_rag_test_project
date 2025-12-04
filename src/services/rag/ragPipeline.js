import logger from "../../utils/logger.js";
import { config } from "../../config/env.js";
import { detectLanguage } from "../language/languageDetector.js";
import { detectVictimStatus } from "../intent/victimDetector.js";
import { generateEmbedding, generateEmbeddings } from "./embeddingService.js";
import { routeLLM } from "../llm/llmRouter.js";
import { ChromaStore } from "../../data/vectorStore/chromaStore.js";
import { MemoryStore } from "../../data/vectorStore/memoryStore.js";
import { generateSystemPrompt } from "../../utils/promptBuilder.js";
import { cleanResponse } from "../../utils/responseFormatter.js";

/**
 * RAG Pipeline
 * Retrieval-Augmented Generation pipeline for context-aware responses
 */

let vectorStore = null;

/**
 * Initialize vector store for RAG
 */
async function initializeVectorStore() {
  if (!vectorStore) {
    const storeType = config.vectorStore.type || "chroma";

    if (storeType === "memory") {
      logger.info("Using in-memory vector store for RAG");
      vectorStore = new MemoryStore({
        collectionName: "cybersaathi_knowledge",
      });
      await vectorStore.initialize();
    } else {
      // Use ChromaDB service (default)
      try {
        logger.info("Connecting to ChromaDB service for RAG...");
        vectorStore = new ChromaStore({
          collectionName: "cybersaathi_knowledge",
        });
        await vectorStore.initialize();
        logger.info("✅ ChromaDB service connected for RAG");
        return vectorStore;
      } catch (error) {
        logger.error(`❌ ChromaDB service connection failed: ${error.message}`);
        logger.warn(
          "💡 To use ChromaDB service, start it with: npm run chromadb:start"
        );
        logger.warn(
          "   Or set VECTOR_STORE_TYPE=memory for in-memory fallback"
        );
        throw error; // Don't fallback automatically - user should explicitly choose
      }
    }
  }
  return vectorStore;
}

/**
 * Retrieve relevant documents from knowledge base
 * @param {string} query - User query
 * @param {string} language - Query language
 * @param {number} topK - Number of documents to retrieve
 * @returns {Promise<Array>} - Array of relevant documents
 */
async function retrieveDocuments(query, language, topK = null) {
  try {
    const store = await initializeVectorStore();
    const k = topK || config.rag.topK;

    // Generate query embedding
    logger.debug("Generating query embedding...");
    const queryEmbedding = await generateEmbedding(query);

    // Search for similar documents
    logger.debug(`Searching for top ${k} relevant documents...`);
    const results = await store.similaritySearch(queryEmbedding, k, {
      language: language, // Optional: filter by language
    });

    // Filter by similarity threshold
    const threshold = config.rag.similarityThreshold;

    // For fallback embeddings, use a much lower threshold (can be negative for cosine distance)
    // ChromaDB uses cosine distance (0-2), converted to similarity (1 to -1)
    // Negative similarities are common with fallback embeddings
    const effectiveThreshold =
      config.embedding.mode === "fallback"
        ? -0.5 // Accept negative similarities for fallback embeddings
        : threshold;

    logger.debug(
      `Searching with threshold: ${effectiveThreshold}, found ${results.length} documents before filtering`
    );

    // Log similarity scores for debugging
    if (results.length > 0) {
      const topScores = results.slice(0, 3).map((r) => ({
        similarity: r.similarity?.toFixed(3),
        distance: r.distance?.toFixed(3),
      }));
      logger.debug(
        `Top results - Similarity: ${topScores
          .map((s) => s.similarity)
          .join(", ")}, Distance: ${topScores
          .map((s) => s.distance)
          .join(", ")}`
      );
    }

    const filteredResults = results.filter(
      (doc) => doc.similarity >= effectiveThreshold
    );

    logger.info(
      `Retrieved ${filteredResults.length} relevant documents (threshold: ${effectiveThreshold}, total found: ${results.length})`
    );

    // If no results with threshold, return top results anyway (for debugging/fallback)
    if (filteredResults.length === 0 && results.length > 0) {
      logger.warn(
        `No documents above threshold ${effectiveThreshold}, returning top ${Math.min(
          3,
          results.length
        )} results anyway`
      );
      return results.slice(0, Math.min(3, results.length));
    }

    return filteredResults;
  } catch (error) {
    logger.error("Error retrieving documents:", error.message);
    // Return empty array on error (non-blocking)
    return [];
  }
}

/**
 * Build context from retrieved documents
 * @param {Array} documents - Retrieved documents
 * @returns {string} - Formatted context string
 */
function buildContext(documents) {
  if (!documents || documents.length === 0) {
    return "";
  }

  const contextParts = documents.map((doc, index) => {
    const source =
      doc.metadata?.sourceName || doc.metadata?.source || "Unknown";
    return `[Source ${index + 1}: ${source}]\n${doc.content}`;
  });

  return contextParts.join("\n\n---\n\n");
}

/**
 * Summarize conversation history if too long
 * @param {Array} history - Conversation history
 * @param {number} maxTurns - Maximum number of turns to keep
 * @returns {Array} - Summarized or truncated history
 */
function summarizeHistory(history, maxTurns = null) {
  const max = maxTurns || config.rag.maxHistoryTurns;

  if (!history || history.length <= max * 2) {
    // Each turn is user + assistant, so max*2 messages
    return history || [];
  }

  // Keep most recent turns
  return history.slice(-max * 2);
}

/**
 * Build RAG prompt with context
 * @param {string} userQuery - User's question
 * @param {Array} retrievedDocs - Retrieved documents
 * @param {Array} conversationHistory - Conversation history
 * @param {string} language - Detected language
 * @param {boolean} isVictim - Whether user is a victim
 * @returns {string} - Complete prompt for LLM
 */
function buildRAGPrompt(
  userQuery,
  retrievedDocs,
  conversationHistory,
  language,
  isVictim
) {
  const context = buildContext(retrievedDocs);
  const history = summarizeHistory(conversationHistory);

  // Build history summary
  let historyText = "";
  if (history.length > 0) {
    historyText = "\n\nRecent conversation:\n";
    history.forEach((msg, index) => {
      const role = msg.role === "user" ? "User" : "Assistant";
      historyText += `${role}: ${msg.content}\n`;
    });
  }

  // Base system prompt
  const basePrompt = generateSystemPrompt(language, isVictim, false);

  // Add RAG-specific instructions
  const ragInstructions = `
KNOWLEDGE BASE CONTEXT:
${
  context
    ? `The following information is from the official Cyber Saathi knowledge base:\n\n${context}\n\n`
    : "No specific knowledge base context available for this query.\n\n"
}

IMPORTANT INSTRUCTIONS:
- Use the knowledge base context above to provide accurate, verified information
- If the context contains relevant information, prioritize it over general knowledge
- Cite sources when using information from the knowledge base (e.g., "According to [Source Name]...")
- If the context doesn't contain relevant information, clearly state that and provide general guidance
- Always encourage users to use official channels (1930, cybercrime.gov.in) for reporting
- Maintain the Cyber Saathi persona and tone
- Respond in ${
    language === "hi"
      ? "Hindi (Devanagari script)"
      : language === "hinglish"
      ? "Hinglish"
      : "English"
  }
${historyText}
`;

  return `${basePrompt}\n\n${ragInstructions}\n\nUser Question: ${userQuery}`;
}

/**
 * Answer user query using RAG pipeline
 * @param {Object} options - Query options
 * @param {string} options.message - User's message
 * @param {Array} options.conversationHistory - Conversation history
 * @param {Object} options.metadata - Additional metadata
 * @returns {Promise<Object>} - Response with answer, sources, etc.
 */
export async function answer(options = {}) {
  const { message, conversationHistory = [], metadata = {} } = options;

  if (!message || typeof message !== "string") {
    throw new Error("Message is required and must be a string");
  }

  try {
    logger.info("🔍 Starting RAG pipeline...");

    // Step 1: Detect language
    const allMessages = [
      ...conversationHistory,
      { role: "user", content: message },
    ];
    const detectedLanguage = detectLanguage(allMessages);
    logger.debug(`Detected language: ${detectedLanguage}`);

    // Step 2: Detect victim status (if not provided)
    const isVictim =
      metadata.isVictim !== undefined
        ? metadata.isVictim
        : detectVictimStatus(allMessages);

    // Step 3: Retrieve relevant documents
    logger.debug("Retrieving relevant documents...");
    const retrievedDocs = await retrieveDocuments(
      message,
      detectedLanguage,
      config.rag.topK
    );

    // Step 4: Build prompt with context
    logger.debug("Building RAG prompt...");
    const prompt = buildRAGPrompt(
      message,
      retrievedDocs,
      conversationHistory,
      detectedLanguage,
      isVictim
    );

    // Step 5: Call LLM via router
    logger.debug("Calling LLM...");
    const llmMessages = [
      { role: "system", content: prompt },
      ...conversationHistory.slice(-config.rag.maxHistoryTurns * 2),
      { role: "user", content: message },
    ];

    const llmResponse = await routeLLM(llmMessages, {
      max_tokens: 1024,
      temperature: 0.3,
    });

    // Step 6: Format response
    const rawAnswer = llmResponse.content || "";
    const cleanedAnswer = cleanResponse(rawAnswer);

    // Extract sources
    const sources = retrievedDocs.map((doc) => ({
      source: doc.metadata?.sourceName || doc.metadata?.source || "Unknown",
      title: doc.metadata?.title || "",
      similarity: doc.similarity,
      chunkIndex: doc.metadata?.chunkIndex,
    }));

    const response = {
      answer: cleanedAnswer,
      sources: sources,
      language: detectedLanguage,
      usedLlmMode: llmResponse.usedMode || config.llm.mode,
      safetyFlags: {
        isVictim: isVictim,
        hasUrgentContent: isVictim || message.toLowerCase().includes("urgent"),
      },
      metadata: {
        retrievedDocsCount: retrievedDocs.length,
        promptLength: prompt.length,
        model: llmResponse.model,
      },
    };

    logger.info("✅ RAG pipeline completed successfully");
    return response;
  } catch (error) {
    logger.error("Error in RAG pipeline:", error.message);
    throw error;
  }
}

export default {
  answer,
  initializeVectorStore,
};
