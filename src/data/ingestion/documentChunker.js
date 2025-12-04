import logger from "../../utils/logger.js";
import { config } from "../../config/env.js";
import { DEFAULTS } from "../../config/constants.js";

/**
 * Document Chunker
 * Splits documents into chunks (simple recursive character splitter implementation)
 */

/**
 * Recursive character text splitter
 * Splits text by trying separators in order of preference
 */
class RecursiveCharacterTextSplitter {
  constructor(options = {}) {
    this.chunkSize = options.chunkSize || 1000;
    this.chunkOverlap = options.chunkOverlap || 200;
    this.separators = options.separators || [
      "\n\n", // Paragraphs
      "\n",   // Lines
      ". ",   // Sentences
      " ",    // Words
      "",     // Characters
    ];
  }

  splitText(text) {
    const chunks = [];
    this._splitText(text, chunks);
    return chunks;
  }

  _splitText(text, chunks) {
    const trimmedText = text.trim();
    
    // Skip empty text
    if (trimmedText.length === 0) {
      return;
    }

    // If text fits in one chunk, return it
    if (trimmedText.length <= this.chunkSize) {
      chunks.push(trimmedText);
      return;
    }

    // Try each separator in order of preference
    let split = false;
    for (const separator of this.separators) {
      if (separator === "") {
        // Character-level splitting (last resort)
        this._splitByCharacter(trimmedText, chunks);
        return;
      }

      // Try to split by this separator
      const splits = trimmedText.split(separator);
      if (splits.length > 1) {
        // Found a good separator - build chunks
        this._buildChunksFromSplits(splits, separator, chunks);
        split = true;
        break;
      }
    }

    if (!split) {
      // Fallback: split by character
      this._splitByCharacter(trimmedText, chunks);
    }
  }

  _buildChunksFromSplits(splits, separator, chunks) {
    let currentChunk = "";
    const minChunkSize = 100; // Minimum chunk size to avoid tiny fragments

    for (let i = 0; i < splits.length; i++) {
      const part = splits[i].trim();
      if (part.length === 0) continue;

      const testChunk = currentChunk
        ? currentChunk + separator + part
        : part;

      // If adding this part would exceed chunk size and we have enough content
      if (testChunk.length > this.chunkSize && currentChunk.length >= minChunkSize) {
        // Save current chunk
        chunks.push(currentChunk);
        
        // Start new chunk with overlap from previous chunk
        const overlapText = this._getOverlapText(currentChunk, this.chunkOverlap);
        currentChunk = overlapText + separator + part;
      } else {
        currentChunk = testChunk;
      }
    }

    // Add the last chunk if it has content
    if (currentChunk.trim().length >= minChunkSize) {
      chunks.push(currentChunk.trim());
    } else if (currentChunk.trim().length > 0 && chunks.length === 0) {
      // If it's the only chunk and it's small, still add it
      chunks.push(currentChunk.trim());
    } else if (currentChunk.trim().length > 0) {
      // Merge small last chunk with previous chunk
      const lastChunk = chunks[chunks.length - 1];
      const merged = lastChunk + separator + currentChunk.trim();
      if (merged.length <= this.chunkSize * 1.5) {
        // Only merge if not too large
        chunks[chunks.length - 1] = merged;
      } else {
        chunks.push(currentChunk.trim());
      }
    }
  }

  _splitByCharacter(text, chunks) {
    let start = 0;
    while (start < text.length) {
      const end = Math.min(start + this.chunkSize, text.length);
      const chunk = text.substring(start, end).trim();
      if (chunk.length > 0) {
        chunks.push(chunk);
      }
      // Move start position with overlap
      start = end - this.chunkOverlap;
      if (start <= 0) start = end; // Prevent infinite loop
    }
  }

  _getOverlapText(text, overlapSize) {
    if (text.length <= overlapSize) {
      return text;
    }
    return text.substring(text.length - overlapSize);
  }
}

/**
 * Chunk a document into smaller pieces
 * @param {string} content - Document content
 * @param {Object} metadata - Document metadata
 * @param {Object} options - Chunking options
 * @returns {Array} - Array of chunk objects
 */
export function chunkDocument(content, metadata = {}, options = {}) {
  const chunkSize = options.chunkSize || DEFAULTS.CHUNK_SIZE;
  const chunkOverlap = options.chunkOverlap || DEFAULTS.CHUNK_OVERLAP;

  try {
    // Determine document type for optimal chunking
    const sourceType = metadata.sourceType || "unknown";
    const isStructured = sourceType === "pdf" && (
      metadata.sourceName?.toLowerCase().includes("contact") ||
      metadata.sourceName?.toLowerCase().includes("directory") ||
      metadata.sourceName?.toLowerCase().includes("list")
    );

    // Use different separators based on document type
    let separators;
    if (isStructured) {
      // For structured documents (lists, directories), prefer line breaks
      separators = [
        "\n\n", // Paragraphs
        "\n",   // Lines (important for structured data)
        ". ",   // Sentences
        " ",    // Words
        "",     // Characters
      ];
    } else {
      // For narrative documents, prefer sentence boundaries
      separators = [
        "\n\n", // Paragraphs
        ". ",   // Sentences (preserve sentence boundaries)
        "!\n",  // Exclamation + newline
        "?\n",  // Question + newline
        "\n",   // Lines
        " ",    // Words
        "",     // Characters
      ];
    }

    // Create text splitter
    const textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: chunkSize,
      chunkOverlap: chunkOverlap,
      separators: separators,
    });

    // Split text into chunks
    const chunks = textSplitter.splitText(content);

    logger.debug(`Split document into ${chunks.length} chunks`);

    // Filter out empty chunks and create chunk objects with metadata
    const chunkObjects = chunks
      .filter((chunk) => chunk && chunk.trim().length > 0)
      .map((chunk, index) => ({
        content: chunk.trim(),
        metadata: {
          ...metadata,
          chunkIndex: index,
          totalChunks: chunks.length,
          chunkSize: chunk.trim().length,
        },
      }));

    logger.debug(
      `Split document into ${chunkObjects.length} valid chunks (from ${chunks.length} raw chunks)`
    );

    return chunkObjects;
  } catch (error) {
    logger.error("Error chunking document:", error.message);
    throw error;
  }
}

/**
 * Chunk multiple documents
 * @param {Array} documents - Array of document objects
 * @param {Object} options - Chunking options
 * @returns {Array} - Array of chunk objects
 */
export function chunkDocuments(documents, options = {}) {
  const allChunks = [];

  for (const doc of documents) {
    try {
      const chunks = chunkDocument(doc.content, doc.metadata, options);
      allChunks.push(...chunks);
    } catch (error) {
      logger.error(`Error chunking document ${doc.metadata?.sourceName}:`, error.message);
      // Continue with other documents
    }
  }

  logger.info(`Chunked ${documents.length} documents into ${allChunks.length} chunks`);
  return allChunks;
}

export default {
  chunkDocument,
  chunkDocuments,
};

