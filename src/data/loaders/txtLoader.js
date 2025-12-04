import fs from "fs";
import path from "path";
import logger from "../../utils/logger.js";

/**
 * Text Document Loader
 * Loads text files
 */

/**
 * Load text file
 * @param {string} filePath - Path to text file
 * @returns {Promise<Object>} - Document object with content and metadata
 */
export async function loadTXT(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Text file not found: ${filePath}`);
    }

    logger.debug(`Loading text file: ${filePath}`);

    const content = fs.readFileSync(filePath, "utf8");
    const stats = fs.statSync(filePath);

    // Extract metadata
    const metadata = {
      source: filePath,
      sourceType: "txt",
      sourceName: path.basename(filePath),
      title: path.basename(filePath, ".txt"),
      language: detectLanguageFromText(content),
      lastModified: stats.mtime.toISOString(),
    };

    return {
      content: content,
      metadata: metadata,
    };
  } catch (error) {
    logger.error(`Error loading text file ${filePath}:`, error.message);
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
  loadTXT,
};

