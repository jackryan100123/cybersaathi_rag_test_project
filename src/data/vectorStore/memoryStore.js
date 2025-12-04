import { BaseVectorStore } from "./baseStore.js";
import logger from "../../utils/logger.js";

/**
 * Simple In-Memory Vector Store Implementation
 * Used as fallback when ChromaDB server is not available
 */

/**
 * Calculate cosine similarity between two vectors
 */
function cosineSimilarity(a, b) {
  if (a.length !== b.length) {
    return 0;
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dotProduct / denominator;
}

// Singleton instance to share across the application
let globalMemoryStore = null;

export class MemoryStore extends BaseVectorStore {
  constructor(storeConfig = {}) {
    super(storeConfig);
    this.collectionName = storeConfig.collectionName || "cybersaathi_knowledge";
    
    // Use singleton pattern - share documents across instances
    if (!globalMemoryStore) {
      globalMemoryStore = {
        documents: new Map(), // id -> document
        initialized: false,
      };
    }
    this.documents = globalMemoryStore.documents;
  }

  /**
   * Initialize memory store
   */
  async initialize() {
    if (!globalMemoryStore.initialized) {
      logger.info("Initializing in-memory vector store");
      globalMemoryStore.initialized = true;
      // Don't clear - preserve existing documents
    } else {
      logger.debug("Memory store already initialized, preserving documents");
    }
  }

  /**
   * Add documents to memory store
   * @param {Array} documents - Array of document objects
   */
  async addDocuments(documents) {
    const ids = [];

    for (const doc of documents) {
      const id = doc.id || `doc_${Date.now()}_${Math.random()}`;
      this.documents.set(id, {
        id: id,
        content: doc.content,
        embedding: doc.embedding,
        metadata: doc.metadata || {},
      });
      ids.push(id);
    }

    logger.info(`Added ${documents.length} documents to memory store`);
    return ids;
  }

  /**
   * Search for similar documents
   * @param {Array} queryEmbedding - Query embedding vector
   * @param {number} topK - Number of results to return
   * @param {Object} filter - Optional metadata filter
   */
  async similaritySearch(queryEmbedding, topK = 5, filter = {}) {
    const results = [];

    for (const [id, doc] of this.documents.entries()) {
      // Apply metadata filter
      if (filter.language && doc.metadata.language !== filter.language) {
        continue;
      }
      if (filter.source && doc.metadata.source !== filter.source) {
        continue;
      }

      // Calculate similarity
      const similarity = cosineSimilarity(queryEmbedding, doc.embedding);

      results.push({
        id: doc.id,
        content: doc.content,
        metadata: doc.metadata,
        distance: 1 - similarity, // Convert similarity to distance
        similarity: similarity,
      });
    }

    // Sort by similarity (descending) and return top K
    results.sort((a, b) => b.similarity - a.similarity);
    const topResults = results.slice(0, topK);

    logger.debug(`Found ${topResults.length} similar documents`);
    return topResults;
  }

  /**
   * Delete documents by IDs
   * @param {Array} ids - Array of document IDs
   */
  async deleteDocuments(ids) {
    for (const id of ids) {
      this.documents.delete(id);
    }
    logger.info(`Deleted ${ids.length} documents from memory store`);
  }

  /**
   * Get document by ID
   * @param {string} id - Document ID
   */
  async getDocument(id) {
    const doc = this.documents.get(id);
    if (doc) {
      return {
        id: doc.id,
        content: doc.content,
        metadata: doc.metadata,
      };
    }
    return null;
  }

  /**
   * Update document
   * @param {string} id - Document ID
   * @param {Object} updates - Fields to update
   */
  async updateDocument(id, updates) {
    const doc = this.documents.get(id);
    if (!doc) {
      throw new Error(`Document ${id} not found`);
    }

    this.documents.set(id, {
      ...doc,
      content: updates.content || doc.content,
      embedding: updates.embedding || doc.embedding,
      metadata: { ...doc.metadata, ...updates.metadata },
    });
  }

  /**
   * Get collection statistics
   */
  async getStats() {
    return {
      documentCount: this.documents.size,
      collectionName: this.collectionName,
    };
  }

  /**
   * Clear all documents
   */
  async clear() {
    this.documents.clear();
    logger.info("Cleared memory store");
  }
}

export default MemoryStore;

