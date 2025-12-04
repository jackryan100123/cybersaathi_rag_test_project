/**
 * Base Vector Store Interface
 * Abstract class defining the interface for vector store implementations
 */

/**
 * Base Vector Store Class
 * All vector store implementations should extend this class
 */
export class BaseVectorStore {
  constructor(config = {}) {
    this.config = config;
  }

  /**
   * Initialize the vector store
   * @abstract
   */
  async initialize() {
    throw new Error("initialize() must be implemented by subclass");
  }

  /**
   * Add documents to the vector store
   * @param {Array} documents - Array of document objects with embeddings
   * @abstract
   */
  async addDocuments(documents) {
    throw new Error("addDocuments() must be implemented by subclass");
  }

  /**
   * Search for similar documents
   * @param {Array} queryEmbedding - Query embedding vector
   * @param {number} topK - Number of results to return
   * @param {Object} filter - Optional metadata filter
   * @abstract
   */
  async similaritySearch(queryEmbedding, topK = 5, filter = {}) {
    throw new Error("similaritySearch() must be implemented by subclass");
  }

  /**
   * Delete documents by IDs
   * @param {Array} ids - Array of document IDs to delete
   * @abstract
   */
  async deleteDocuments(ids) {
    throw new Error("deleteDocuments() must be implemented by subclass");
  }

  /**
   * Get document by ID
   * @param {string} id - Document ID
   * @abstract
   */
  async getDocument(id) {
    throw new Error("getDocument() must be implemented by subclass");
  }

  /**
   * Update document
   * @param {string} id - Document ID
   * @param {Object} updates - Fields to update
   * @abstract
   */
  async updateDocument(id, updates) {
    throw new Error("updateDocument() must be implemented by subclass");
  }

  /**
   * Get collection statistics
   * @abstract
   */
  async getStats() {
    throw new Error("getStats() must be implemented by subclass");
  }

  /**
   * Clear all documents
   * @abstract
   */
  async clear() {
    throw new Error("clear() must be implemented by subclass");
  }
}

export default BaseVectorStore;

