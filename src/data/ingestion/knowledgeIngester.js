import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import logger from "../../utils/logger.js";
import { config } from "../../config/env.js";
import { loadPDF } from "../loaders/pdfLoader.js";
import { loadTXT } from "../loaders/txtLoader.js";
import { loadJSON } from "../loaders/jsonLoader.js";
import { chunkDocuments } from "./documentChunker.js";
import { generateEmbeddings } from "../../services/rag/embeddingService.js";
import { ChromaStore } from "../vectorStore/chromaStore.js";
import { MemoryStore } from "../vectorStore/memoryStore.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Knowledge Base Ingester
 * Ingests documents from Knowledge_data/ directory into vector store
 */

let vectorStore = null;

/**
 * Initialize vector store
 */
async function initializeVectorStore() {
  if (!vectorStore) {
    const storeType = config.vectorStore.type || "chroma";

    if (storeType === "memory") {
      logger.info("Using in-memory vector store");
      vectorStore = new MemoryStore({
        collectionName: "cybersaathi_knowledge",
      });
      await vectorStore.initialize();
    } else {
      // Use ChromaDB service (default)
      try {
        logger.info("Connecting to ChromaDB service...");
        vectorStore = new ChromaStore({
          collectionName: "cybersaathi_knowledge",
        });
        await vectorStore.initialize();
        logger.info("✅ ChromaDB service connected successfully");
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
 * Get file modification time tracking file path
 */
function getTrackingFilePath() {
  return path.join(__dirname, "../../../.ingestion_tracking.json");
}

/**
 * Load ingestion tracking data
 */
function loadTrackingData() {
  const trackingPath = getTrackingFilePath();
  try {
    if (fs.existsSync(trackingPath)) {
      const data = fs.readFileSync(trackingPath, "utf8");
      return JSON.parse(data);
    }
  } catch (error) {
    logger.warn("Error loading tracking data:", error.message);
  }
  return {};
}

/**
 * Save ingestion tracking data
 */
function saveTrackingData(trackingData) {
  const trackingPath = getTrackingFilePath();
  try {
    fs.writeFileSync(trackingPath, JSON.stringify(trackingData, null, 2));
  } catch (error) {
    logger.error("Error saving tracking data:", error.message);
  }
}

/**
 * Check if file needs processing
 * @param {string} filePath - File path
 * @param {Object} trackingData - Tracking data
 * @returns {boolean} - True if file needs processing
 */
function needsProcessing(filePath, trackingData) {
  try {
    const stats = fs.statSync(filePath);
    const fileKey = path.relative(config.knowledgeBase.directory, filePath);
    const lastProcessed = trackingData[fileKey]?.lastProcessed;

    if (!lastProcessed) {
      return true; // Never processed
    }

    const lastModified = stats.mtime.getTime();
    const lastProcessedTime = new Date(lastProcessed).getTime();

    return lastModified > lastProcessedTime;
  } catch (error) {
    return true; // If we can't check, process it
  }
}

/**
 * Load a single document based on file extension
 * @param {string} filePath - Path to file
 * @returns {Promise<Object>} - Document object
 */
async function loadDocument(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  switch (ext) {
    case ".pdf":
      return await loadPDF(filePath);
    case ".txt":
      return await loadTXT(filePath);
    case ".json":
      return await loadJSON(filePath);
    default:
      throw new Error(`Unsupported file type: ${ext}`);
  }
}

/**
 * Process a single file
 * @param {string} filePath - Path to file
 * @param {boolean} force - Force reprocessing even if up-to-date
 * @returns {Promise<Object>} - Processing result
 */
async function processFile(filePath, force = false) {
  const fileKey = path.relative(config.knowledgeBase.directory, filePath);
  const trackingData = loadTrackingData();

  // Check if file needs processing
  if (!force && !needsProcessing(filePath, trackingData)) {
    logger.debug(`Skipping ${fileKey} - already up-to-date`);
    return {
      file: fileKey,
      status: "skipped",
      reason: "up-to-date",
    };
  }

  try {
    logger.info(`Processing ${fileKey}...`);

    // Load document
    const document = await loadDocument(filePath);

    // Validate document has content
    if (!document.content || document.content.trim().length === 0) {
      logger.warn(
        `Skipping ${fileKey} - document has no extractable text content`
      );
      return {
        file: fileKey,
        status: "skipped",
        reason: "empty-content",
      };
    }

    // Chunk document
    const chunks = chunkDocuments([document]);

    // Filter out empty chunks
    const validChunks = chunks.filter(
      (chunk) => chunk.content && chunk.content.trim().length > 0
    );

    if (validChunks.length === 0) {
      logger.warn(`Skipping ${fileKey} - no valid chunks after processing`);
      return {
        file: fileKey,
        status: "skipped",
        reason: "no-valid-chunks",
      };
    }

    // Generate embeddings for chunks
    logger.info(`Generating embeddings for ${validChunks.length} chunks...`);
    const chunkContents = validChunks.map((chunk) => chunk.content);
    const embeddings = await generateEmbeddings(chunkContents);

    // Prepare documents for vector store
    const documentsWithEmbeddings = validChunks.map((chunk, index) => ({
      id: `${fileKey}_chunk_${index}`,
      content: chunk.content,
      embedding: embeddings[index],
      metadata: chunk.metadata,
    }));

    // Initialize vector store
    const store = await initializeVectorStore();

    // Delete old chunks for this file (if reprocessing)
    if (trackingData[fileKey]?.chunkIds) {
      try {
        await store.deleteDocuments(trackingData[fileKey].chunkIds);
        logger.debug(
          `Deleted ${trackingData[fileKey].chunkIds.length} old chunks for ${fileKey}`
        );
      } catch (error) {
        logger.warn(`Error deleting old chunks: ${error.message}`);
      }
    }

    // Add new chunks to vector store
    const chunkIds = await store.addDocuments(documentsWithEmbeddings);

    // Update tracking data
    trackingData[fileKey] = {
      lastProcessed: new Date().toISOString(),
      chunkIds: chunkIds,
      chunkCount: validChunks.length,
    };
    saveTrackingData(trackingData);

    logger.info(`✅ Processed ${fileKey}: ${validChunks.length} chunks added`);

    return {
      file: fileKey,
      status: "success",
      chunks: validChunks.length,
      chunkIds: chunkIds,
    };
  } catch (error) {
    logger.error(`Error processing ${fileKey}:`, error.message);
    return {
      file: fileKey,
      status: "error",
      error: error.message,
    };
  }
}

/**
 * Scan knowledge base directory for files
 * @param {string} directory - Directory to scan
 * @returns {Array} - Array of file paths
 */
function scanKnowledgeBase(directory) {
  const files = [];
  const supportedExtensions = [".pdf", ".txt", ".json"];

  try {
    if (!fs.existsSync(directory)) {
      logger.warn(`Knowledge base directory not found: ${directory}`);
      return files;
    }

    const entries = fs.readdirSync(directory, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        // Recursively scan subdirectories
        files.push(...scanKnowledgeBase(fullPath));
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (supportedExtensions.includes(ext)) {
          files.push(fullPath);
        }
      }
    }
  } catch (error) {
    logger.error(`Error scanning directory ${directory}:`, error.message);
  }

  return files;
}

/**
 * Ingest knowledge base
 * @param {Object} options - Ingestion options
 * @returns {Promise<Object>} - Ingestion results
 */
export async function ingestKnowledgeBase(options = {}) {
  const { force = false, directory = config.knowledgeBase.directory } = options;

  logger.info(`🚀 Starting knowledge base ingestion from: ${directory}`);
  logger.info(`Force mode: ${force ? "enabled" : "disabled"}`);

  // Scan for files
  const files = scanKnowledgeBase(directory);
  logger.info(`Found ${files.length} files to process`);

  if (files.length === 0) {
    logger.warn("No files found in knowledge base directory");
    return {
      success: false,
      message: "No files found in knowledge base directory",
      processed: 0,
      skipped: 0,
      errors: 0,
    };
  }

  // Initialize vector store
  await initializeVectorStore();

  // Process files
  const results = {
    success: true,
    processed: 0,
    skipped: 0,
    errors: 0,
    files: [],
  };

  for (const filePath of files) {
    const result = await processFile(filePath, force);
    results.files.push(result);

    if (result.status === "success") {
      results.processed++;
    } else if (result.status === "skipped") {
      results.skipped++;
    } else {
      results.errors++;
      results.success = false;
    }
  }

  // Get vector store stats
  const stats = await vectorStore.getStats();

  logger.info(`✅ Ingestion complete:`);
  logger.info(`   - Processed: ${results.processed}`);
  logger.info(`   - Skipped: ${results.skipped}`);
  logger.info(`   - Errors: ${results.errors}`);
  logger.info(`   - Total documents in vector store: ${stats.documentCount}`);

  return {
    ...results,
    vectorStoreStats: stats,
  };
}

/**
 * Get ingestion status
 * @returns {Object} - Status information
 */
export function getIngestionStatus() {
  const trackingData = loadTrackingData();
  const directory = config.knowledgeBase.directory;
  const files = scanKnowledgeBase(directory);

  const status = {
    totalFiles: files.length,
    processedFiles: Object.keys(trackingData).length,
    lastIngestion: null,
    files: [],
  };

  for (const filePath of files) {
    const fileKey = path.relative(directory, filePath);
    const fileInfo = trackingData[fileKey];

    status.files.push({
      file: fileKey,
      processed: !!fileInfo,
      lastProcessed: fileInfo?.lastProcessed || null,
      chunkCount: fileInfo?.chunkCount || 0,
    });

    if (fileInfo?.lastProcessed) {
      const fileTime = new Date(fileInfo.lastProcessed);
      if (!status.lastIngestion || fileTime > new Date(status.lastIngestion)) {
        status.lastIngestion = fileInfo.lastProcessed;
      }
    }
  }

  return status;
}

export default {
  ingestKnowledgeBase,
  getIngestionStatus,
  initializeVectorStore,
};
