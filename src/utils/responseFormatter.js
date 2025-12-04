/**
 * Response Formatter Utility
 * Cleans and formats LLM responses
 */

/**
 * Clean response content by removing unwanted formatting and tags
 * @param {string} content - Raw response content
 * @returns {string} - Cleaned response
 */
export function cleanResponse(content) {
  if (!content) return "";

  // Remove <think> tags and their content
  let cleaned = content.replace(/<think>[\s\S]*?<\/think>/gi, "");
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/redacted_reasoning>/gi, "");

  // Remove any remaining XML-like tags
  cleaned = cleaned.replace(/<[^>]*>/g, "");

  // Remove markdown formatting
  cleaned = cleaned.replace(/\*\*([^*]+)\*\*/g, "$1"); // Remove **bold**
  cleaned = cleaned.replace(/\*([^*]+)\*/g, "$1"); // Remove *italic*
  cleaned = cleaned.replace(/__([^_]+)__/g, "$1"); // Remove __bold__
  cleaned = cleaned.replace(/_([^_]+)_/g, "$1"); // Remove _italic_
  cleaned = cleaned.replace(/~~([^~]+)~~/g, "$1"); // Remove ~~strikethrough~~
  cleaned = cleaned.replace(/#{1,6}\s+/g, ""); // Remove markdown headers
  cleaned = cleaned.replace(/```[\s\S]*?```/g, ""); // Remove code blocks
  cleaned = cleaned.replace(/`([^`]+)`/g, "$1"); // Remove inline code
  cleaned = cleaned.replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1"); // Remove markdown links, keep text

  // Clean up extra whitespace and newlines
  cleaned = cleaned.replace(/\n\s*\n\s*\n/g, "\n\n"); // Max 2 consecutive newlines
  cleaned = cleaned.replace(/[ \t]+/g, " "); // Multiple spaces to single space
  cleaned = cleaned.trim();

  // If response starts with third person references, try to clean them
  cleaned = cleaned.replace(
    /^(The bot|CyberSaathi|The assistant|I as CyberSaathi)/i,
    "I"
  );

  // Ensure proper line breaks for readability
  cleaned = cleaned.replace(/([.!?])\s+([A-Z])/g, "$1\n\n$2"); // Add breaks after sentences starting new paragraphs

  return cleaned;
}

export default {
  cleanResponse,
};

