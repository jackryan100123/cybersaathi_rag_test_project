import { ChromaClient } from "chromadb";
import { BaseVectorStore } from "./baseStore.js";
import logger from "../../utils/logger.js";
import { config } from "../../config/env.js";

/**
 * ChromaDB Vector Store Implementation
 */
export class ChromaStore extends BaseVectorStore {
  constructor(storeConfig = {}) {
    super(storeConfig);
    this.client = null;
    this.collection = null;
    this.collectionName = storeConfig.collectionName || "cybersaathi_knowledge";
  }

  /**
   * Initialize ChromaDB client and collection
   */
  async initialize() {
    try {
      const chromaUrl =
        config.vectorStore.chroma.url ||
        process.env.CHROMA_URL ||
        process.env.CHROMA_SERVER_URL ||
        "http://localhost:8000";

      // Connect to ChromaDB server
      logger.info(`Connecting to ChromaDB server: ${chromaUrl}`);

      try {
        this.client = new ChromaClient({
          path: chromaUrl,
        });

        // Test connection
        await this.client.heartbeat();
        logger.info("✅ ChromaDB server connection successful");
      } catch (connectionError) {
        throw new Error(
          `Cannot connect to ChromaDB server at ${chromaUrl}. ` +
            `Please ensure ChromaDB is running. ` +
            `Start with: docker run -d -p 8000:8000 chromadb/chroma ` +
            `or set VECTOR_STORE_TYPE=memory for in-memory fallback. ` +
            `Error: ${connectionError.message}`
        );
      }

      // Get or create collection
      try {
        this.collection = await this.client.getOrCreateCollection({
          name: this.collectionName,
          metadata: {
            description: "Cyber Saathi knowledge base",
          },
        });
        logger.info(`ChromaDB collection '${this.collectionName}' ready`);
      } catch (error) {
        logger.error("Error creating ChromaDB collection:", error.message);
        throw error;
      }
    } catch (error) {
      logger.error("Error initializing ChromaDB:", error.message);
      throw error;
    }
  }

  /**
   * Add documents to ChromaDB
   * @param {Array} documents - Array of document objects
   */
  async addDocuments(documents) {
    if (!this.collection) {
      await this.initialize();
    }

    try {
      const ids = [];
      const embeddings = [];
      const metadatas = [];
      const contents = [];

      for (const doc of documents) {
        ids.push(doc.id || `doc_${Date.now()}_${Math.random()}`);
        embeddings.push(doc.embedding);
        metadatas.push({
          source: doc.metadata?.source || "unknown",
          title: doc.metadata?.title || "",
          language: doc.metadata?.language || "en",
          chunkIndex: doc.metadata?.chunkIndex || 0,
          ...doc.metadata,
        });
        contents.push(doc.content);
      }

      await this.collection.add({
        ids: ids,
        embeddings: embeddings,
        metadatas: metadatas,
        documents: contents,
      });

      logger.info(`Added ${documents.length} documents to ChromaDB`);
      return ids;
    } catch (error) {
      logger.error("Error adding documents to ChromaDB:", error.message);
      throw error;
    }
  }

  /**
   * Search for similar documents
   * @param {Array} queryEmbedding - Query embedding vector
   * @param {number} topK - Number of results to return
   * @param {Object} filter - Optional metadata filter
   */
  async similaritySearch(queryEmbedding, topK = 5, filter = {}) {
    if (!this.collection) {
      await this.initialize();
    }

    try {
      const where = {};

      // Build filter from metadata
      if (filter.language) {
        where.language = filter.language;
      }
      if (filter.source) {
        where.source = filter.source;
      }

      const results = await this.collection.query({
        queryEmbeddings: [queryEmbedding],
        nResults: topK,
        where: Object.keys(where).length > 0 ? where : undefined,
      });

      // Format results
      const documents = [];
      if (results.ids && results.ids[0]) {
        for (let i = 0; i < results.ids[0].length; i++) {
          documents.push({
            id: results.ids[0][i],
            content: results.documents[0][i],
            metadata: results.metadatas[0][i],
            distance: results.distances?.[0]?.[i] || 0,
            similarity: 1 - (results.distances?.[0]?.[i] || 0), // Convert distance to similarity
          });
        }
      }

      logger.debug(`Found ${documents.length} similar documents`);
      return documents;
    } catch (error) {
      logger.error("Error searching ChromaDB:", error.message);
      throw error;
    }
  }

  /**
   * Delete documents by IDs
   * @param {Array} ids - Array of document IDs
   */
  async deleteDocuments(ids) {
    if (!this.collection) {
      await this.initialize();
    }

    try {
      await this.collection.delete({ ids: ids });
      logger.info(`Deleted ${ids.length} documents from ChromaDB`);
    } catch (error) {
      logger.error("Error deleting documents from ChromaDB:", error.message);
      throw error;
    }
  }

  /**
   * Get document by ID
   * @param {string} id - Document ID
   */
  async getDocument(id) {
    if (!this.collection) {
      await this.initialize();
    }

    try {
      const results = await this.collection.get({ ids: [id] });
      if (results.ids && results.ids.length > 0) {
        return {
          id: results.ids[0],
          content: results.documents[0],
          metadata: results.metadatas[0],
        };
      }
      return null;
    } catch (error) {
      logger.error("Error getting document from ChromaDB:", error.message);
      throw error;
    }
  }

  /**
   * Update document
   * @param {string} id - Document ID
   * @param {Object} updates - Fields to update
   */
  async updateDocument(id, updates) {
    // ChromaDB doesn't support direct updates, so we delete and re-add
    const doc = await this.getDocument(id);
    if (!doc) {
      throw new Error(`Document ${id} not found`);
    }

    await this.deleteDocuments([id]);
    await this.addDocuments([
      {
        id: id,
        content: updates.content || doc.content,
        embedding: updates.embedding || doc.embedding,
        metadata: { ...doc.metadata, ...updates.metadata },
      },
    ]);
  }

  /**
   * Get collection statistics
   */
  async getStats() {
    if (!this.collection) {
      await this.initialize();
    }

    try {
      const count = await this.collection.count();
      return {
        documentCount: count,
        collectionName: this.collectionName,
      };
    } catch (error) {
      logger.error("Error getting ChromaDB stats:", error.message);
      throw error;
    }
  }

  /**
   * Clear all documents
   */
  async clear() {
    if (!this.collection) {
      await this.initialize();
    }

    try {
      // Delete collection and recreate
      await this.client.deleteCollection({ name: this.collectionName });
      await this.initialize();
      logger.info("Cleared ChromaDB collection");
    } catch (error) {
      logger.error("Error clearing ChromaDB:", error.message);
      throw error;
    }
  }
}

export default ChromaStore;
