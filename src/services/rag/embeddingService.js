import axios from "axios";
import logger from "../../utils/logger.js";
import { config } from "../../config/env.js";

/**
 * Embedding Service
 * Generates embeddings for text using local or remote embedding models
 */

/**
 * Generate embedding for text
 * @param {string} text - Text to embed
 * @returns {Promise<Array>} - Embedding vector
 */
export async function generateEmbedding(text) {
  if (!text || typeof text !== "string") {
    throw new Error("Text must be a non-empty string");
  }

  const mode = config.embedding.mode || "fallback";

  if (mode === "local") {
    try {
      return await generateLocalEmbedding(text);
    } catch (error) {
      logger.warn("Local embedding failed, using fallback");
      return generateSimpleEmbedding(text);
    }
  } else if (mode === "remote") {
    return await generateRemoteEmbedding(text);
  } else {
    // Fallback mode - use improved simple embedding
    return generateSimpleEmbedding(text);
  }
}

/**
 * Generate embeddings for multiple texts
 * @param {Array<string>} texts - Array of texts to embed
 * @returns {Promise<Array<Array>>} - Array of embedding vectors
 */
export async function generateEmbeddings(texts) {
  if (!Array.isArray(texts) || texts.length === 0) {
    throw new Error("Texts must be a non-empty array");
  }

  // For now, generate embeddings sequentially
  // TODO: Optimize with batch processing
  const embeddings = [];
  for (const text of texts) {
    const embedding = await generateEmbedding(text);
    embeddings.push(embedding);
  }

  return embeddings;
}

/**
 * Generate embedding using local embedding service (Ollama)
 * @param {string} text - Text to embed
 * @returns {Promise<Array>} - Embedding vector
 */
async function generateLocalEmbedding(text) {
  try {
    const embeddingUrl = config.embedding.local.url || "http://localhost:11434/api/embeddings";
    const model = config.embedding.model || "all-MiniLM-L6-v2";

    logger.debug(`Generating local embedding with model: ${model}`);

    const response = await axios.post(
      embeddingUrl,
      {
        model: model,
        prompt: text,
      },
      {
        headers: {
          "Content-Type": "application/json",
        },
        timeout: 30000,
      }
    );

    const embedding = response.data.embedding || response.data;
    
    if (!Array.isArray(embedding)) {
      throw new Error("Invalid embedding format from local service");
    }

    logger.debug(`Generated embedding of dimension ${embedding.length}`);
    return embedding;
  } catch (error) {
    logger.error("Error generating local embedding:", error.message);
    
    // Fallback: Use a simple hash-based embedding (not recommended for production)
    logger.warn("Falling back to simple hash-based embedding");
    return generateSimpleEmbedding(text);
  }
}

/**
 * Generate embedding using remote embedding service
 * @param {string} text - Text to embed
 * @returns {Promise<Array>} - Embedding vector
 */
async function generateRemoteEmbedding(text) {
  // TODO: Implement remote embedding service (OpenAI, HuggingFace, etc.)
  // For now, fallback to local
  logger.warn("Remote embedding not yet implemented, falling back to local");
  return await generateLocalEmbedding(text);
}

/**
 * Improved TF-IDF-like embedding (fallback)
 * Better than simple hash - captures word importance
 * @param {string} text - Text to embed
 * @returns {Array} - Embedding vector
 */
function generateSimpleEmbedding(text) {
  const dimension = config.embedding.dimensions || 384;
  const embedding = new Array(dimension).fill(0);
  
  // Normalize text
  const normalized = text.toLowerCase().trim();
  if (normalized.length === 0) {
    return embedding;
  }
  
  // Extract words (simple tokenization)
  const words = normalized
    .replace(/[^\w\s]/g, " ") // Remove punctuation
    .split(/\s+/)
    .filter((w) => w.length > 2); // Filter short words
  
  // Create word frequency map
  const wordFreq = {};
  words.forEach((word) => {
    wordFreq[word] = (wordFreq[word] || 0) + 1;
  });
  
  // Hash words to embedding dimensions
  const uniqueWords = Object.keys(wordFreq);
  uniqueWords.forEach((word) => {
    // Simple hash function
    let hash = 0;
    for (let i = 0; i < word.length; i++) {
      hash = ((hash << 5) - hash) + word.charCodeAt(i);
      hash = hash & hash; // Convert to 32-bit integer
    }
    
    // Map to dimension index
    const index = Math.abs(hash) % dimension;
    // Use TF (term frequency) as weight
    const weight = Math.log(1 + wordFreq[word]) / Math.log(2); // Log scale
    embedding[index] += weight;
  });
  
  // Add character-level features for better coverage
  for (let i = 0; i < Math.min(text.length, dimension); i++) {
    const charCode = text.charCodeAt(i);
    embedding[i % dimension] += charCode * 0.001; // Small weight
  }
  
  // Normalize to unit vector
  const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
  if (magnitude > 0) {
    return embedding.map((val) => val / magnitude);
  }
  
  return embedding;
}

/**
 * Check if embedding service is available
 * @returns {Promise<boolean>} - True if service is available
 */
export async function checkEmbeddingService() {
  try {
    if (config.embedding.mode === "local") {
      const response = await axios.get(
        config.embedding.local.url.replace("/api/embeddings", "/api/tags"),
        { timeout: 5000 }
      );
      return response.status === 200;
    }
    // For remote, we'd check API key, etc.
    return true;
  } catch (error) {
    return false;
  }
}

export default {
  generateEmbedding,
  generateEmbeddings,
  checkEmbeddingService,
};

