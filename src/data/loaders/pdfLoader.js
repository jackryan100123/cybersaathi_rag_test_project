import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import logger from "../../utils/logger.js";

const __filename = fileURLToPath(import.meta.url);

/**
 * PDF Document Loader
 * Loads and extracts text from PDF files
 */

// Lazy load pdf-parse to avoid initialization issues
let pdfParseModule = null;

async function getPdfParse() {
  if (!pdfParseModule) {
    try {
      // Use createRequire for CommonJS modules in ES modules
      const { createRequire } = await import("module");
      const require = createRequire(import.meta.url);
      
      // Require the internal module directly to bypass index.js debug code
      const pdfParseLibPath = require.resolve("pdf-parse/lib/pdf-parse.js");
      pdfParseModule = require(pdfParseLibPath);
    } catch (error) {
      logger.warn("Failed to load pdf-parse lib directly, trying with module.parent workaround:", error.message);
      try {
        // Workaround: require index.js but set module.parent to prevent debug mode
        const { createRequire } = await import("module");
        const require = createRequire(import.meta.url);
        const pdfParsePath = require.resolve("pdf-parse");
        
        // Load the module
        pdfParseModule = require(pdfParsePath);
        
        // If module was cached, ensure it has a parent to prevent debug mode
        if (require.cache[pdfParsePath]) {
          const cachedModule = require.cache[pdfParsePath];
          if (!cachedModule.parent) {
            // Create a fake parent module
            cachedModule.parent = {
              filename: __filename,
              id: __filename,
            };
          }
        }
      } catch (error2) {
        logger.error("Failed to load pdf-parse:", error2.message);
        throw new Error(`Cannot load pdf-parse: ${error2.message}`);
      }
    }
  }
  return pdfParseModule;
}

/**
 * Load PDF file and extract text
 * @param {string} filePath - Path to PDF file
 * @returns {Promise<Object>} - Document object with content and metadata
 */
export async function loadPDF(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      throw new Error(`PDF file not found: ${filePath}`);
    }

    logger.debug(`Loading PDF: ${filePath}`);

    // Get pdf-parse function
    const pdfParse = await getPdfParse();
    const dataBuffer = fs.readFileSync(filePath);
    const pdfData = await pdfParse(dataBuffer);

    // Clean and normalize extracted text
    let extractedText = pdfData.text || "";
    
    // Preserve structure: normalize but keep paragraph breaks
    // Replace multiple spaces with single space (but keep newlines)
    extractedText = extractedText
      .replace(/[ \t]+/g, " ")  // Multiple spaces/tabs to single space
      .replace(/\n{3,}/g, "\n\n")  // Multiple newlines to double newline (paragraph break)
      .replace(/[ \t]+\n/g, "\n")  // Remove trailing spaces before newlines
      .replace(/\n[ \t]+/g, "\n")  // Remove leading spaces after newlines
      .trim();

    // Check if text was extracted
    if (!extractedText || extractedText.length === 0) {
      logger.warn(`PDF ${path.basename(filePath)} has no extractable text (may be image-based or encrypted)`);
    } else {
      logger.debug(`Extracted ${extractedText.length} characters from ${path.basename(filePath)}`);
    }

    // Extract metadata
    const metadata = {
      source: filePath,
      sourceType: "pdf",
      sourceName: path.basename(filePath),
      title: pdfData.info?.Title || path.basename(filePath, ".pdf"),
      author: pdfData.info?.Author || "",
      subject: pdfData.info?.Subject || "",
      pages: pdfData.numpages || 0,
      language: detectLanguageFromText(extractedText),
      lastModified: fs.statSync(filePath).mtime.toISOString(),
      hasText: extractedText.trim().length > 0,
    };

    return {
      content: extractedText,
      metadata: metadata,
    };
  } catch (error) {
    logger.error(`Error loading PDF ${filePath}:`, error.message);
    throw error;
  }
}

/**
 * Detect language from text (simple heuristic)
 * @param {string} text - Text to analyze
 * @returns {string} - Language code
 */
function detectLanguageFromText(text) {
  if (!text || text.length < 10) {
    return "en";
  }

  // Check for Devanagari script (Hindi, etc.)
  if (/[\u0900-\u097F]/.test(text)) {
    return "hi";
  }

  // Check for common Hindi words in Roman script
  const hinglishPatterns = [
    /\b(main|tum|aap|kyun|kaise|kya|hai|ho|tha|thi|the)\b/gi,
  ];
  const hinglishMatches = hinglishPatterns.reduce(
    (count, pattern) => count + (text.match(pattern) || []).length,
    0
  );

  if (hinglishMatches > 5) {
    return "hinglish";
  }

  return "en";
}

export default {
  loadPDF,
};

