import fs from "fs";
import path from "path";
import logger from "../../utils/logger.js";

/**
 * JSON Document Loader
 * Loads JSON files and converts to text
 */

/**
 * Load JSON file
 * @param {string} filePath - Path to JSON file
 * @returns {Promise<Object>} - Document object with content and metadata
 */
export async function loadJSON(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      throw new Error(`JSON file not found: ${filePath}`);
    }

    logger.debug(`Loading JSON file: ${filePath}`);

    const fileContent = fs.readFileSync(filePath, "utf8");
    const jsonData = JSON.parse(fileContent);
    const stats = fs.statSync(filePath);

    // Convert JSON to text format
    const content = jsonToText(jsonData);

    // Extract metadata
    const metadata = {
      source: filePath,
      sourceType: "json",
      sourceName: path.basename(filePath),
      title: jsonData.title || path.basename(filePath, ".json"),
      language: jsonData.language || detectLanguageFromText(content),
      lastModified: stats.mtime.toISOString(),
    };

    return {
      content: content,
      metadata: metadata,
    };
  } catch (error) {
    logger.error(`Error loading JSON file ${filePath}:`, error.message);
    throw error;
  }
}

/**
 * Convert JSON object to readable text
 * @param {Object} json - JSON object
 * @returns {string} - Text representation
 */
function jsonToText(json) {
  if (typeof json === "string") {
    return json;
  }

  if (typeof json === "object" && json !== null) {
    if (Array.isArray(json)) {
      return json.map((item) => jsonToText(item)).join("\n");
    }

    // Handle object
    const textParts = [];
    for (const [key, value] of Object.entries(json)) {
      if (typeof value === "object" && value !== null) {
        textParts.push(`${key}:\n${jsonToText(value)}`);
      } else {
        textParts.push(`${key}: ${value}`);
      }
    }
    return textParts.join("\n\n");
  }

  return String(json);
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
  loadJSON,
};

