import logger from "../../utils/logger.js";

/**
 * Language Detection Service
 * Detects user language from conversation messages
 * Supports: English, Hindi, Punjabi, Hinglish
 */

/**
 * Detect explicit language requests from user
 * @param {Array} messages - Array of conversation messages
 * @returns {string|null} - Language code or null if no explicit request
 */
export function detectExplicitLanguageRequest(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return null;

  // Get all user messages
  const allUserMessages = messages
    .filter((msg) => msg.role === "user")
    .map((msg) => msg.content?.toLowerCase() || "")
    .join(" ");

  // English request patterns - comprehensive coverage
  const englishRequests = [
    /\b(speak|reply|respond|answer|talk|write|type|tell|explain|say)\s+(in\s+)?english\b/i,
    /\b(english\s+me|english\s+mein|english\s+language|english\s+only)\b/i,
    /\b(use\s+english|in\s+english|english\s+me\s+(batao|bataiye|bolo|likho|samjhao))\b/i,
    /\b(english\s+(me|mein)\s+(batao|bataiye|bolo|likho|samjhao))\b/i,
  ];

  // Hindi request patterns - comprehensive coverage including "hindi me bataiye"
  const hindiRequests = [
    // Standard patterns
    /\b(speak|reply|respond|answer|talk|write|type|tell|explain|say)\s+(in\s+)?hindi\b/i,
    /\b(hindi\s+me|hindi\s+mein|hindi\s+language)\b/i,
    /\b(use\s+hindi|in\s+hindi|hindi\s+only)\b/i,
    // Hindi me + verb patterns (most important for "hindi me bataiye")
    /\bhindi\s+me\s+(batao|bataiye|bata|bolo|boliye|likho|likhiye|samjhao|samjhaiye|kaho|kahiye|bataye|batayen)\b/i,
    /\bhindi\s+mein\s+(batao|bataiye|bata|bolo|boliye|likho|likhiye|samjhao|samjhaiye|kaho|kahiye|bataye|batayen)\b/i,
    // Verb + hindi me patterns
    /\b(batao|bataiye|bata|bolo|boliye|likho|likhiye|samjhao|samjhaiye|kaho|kahiye|bataye|batayen)\s+(hindi\s+me|hindi\s+mein)\b/i,
    // Hindi in Devanagari script
    /\b(\u0939\u093f\u0928\u094d\u0926\u0940\s+|\u0939\u093f\u0928\u094d\u0926\u0940\s+\u092e\u0947\u0902|\u0939\u093f\u0928\u094d\u0926\u0940\s+\u092e\u0947)\b/i,
    // More flexible patterns
    /\b(hindi\s+me|hindi\s+mein)\s+(bata|bataye|batayen|bol|likh|samjha|kaha)\b/i,
  ];

  // Hinglish request patterns
  const hinglishRequests = [
    /\b(speak|reply|respond|answer|talk|write|type|tell|explain|say)\s+(in\s+)?hinglish\b/i,
    /\b(hinglish\s+me|hinglish\s+mein|hinglish\s+language|hinglish\s+only)\b/i,
    /\b(use\s+hinglish|in\s+hinglish|roman\s+hindi)\b/i,
    // Hinglish me + verb patterns
    /\bhinglish\s+me\s+(batao|bataiye|bata|bolo|boliye|likho|likhiye|samjhao|samjhaiye|kaho|kahiye)\b/i,
    /\bhinglish\s+mein\s+(batao|bataiye|bata|bolo|boliye|likho|likhiye|samjhao|samjhaiye|kaho|kahiye)\b/i,
  ];

  // Check for explicit requests (most recent messages have priority)
  // Check the MOST RECENT message first (highest priority)
  const userMessages = messages.filter((msg) => msg.role === "user");
  if (userMessages.length > 0) {
    // Check last 3 messages, most recent first
    const recentMessages = userMessages
      .slice(-3)
      .map((msg) => msg.content?.toLowerCase() || "")
      .reverse(); // Most recent first

    for (const msg of recentMessages) {
      // Check English first
      if (englishRequests.some((pattern) => pattern.test(msg))) {
        return "en";
      }
      // Check Hindi
      if (hindiRequests.some((pattern) => pattern.test(msg))) {
        return "hi";
      }
      // Check Hinglish
      if (hinglishRequests.some((pattern) => pattern.test(msg))) {
        return "hinglish";
      }
    }
  }

  return null; // No explicit request found
}

/**
 * Language detection function - analyzes entire conversation
 * @param {Array} messages - Array of conversation messages
 * @returns {string} - Detected language code (en, hi, hinglish, pa)
 */
export function detectLanguage(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return "en";

  // First, check for explicit language requests (highest priority)
  // This MUST be checked first and take precedence over everything else
  const explicitLanguage = detectExplicitLanguageRequest(messages);
  if (explicitLanguage) {
    logger.info(
      `[Language Detection] Explicit language request detected: ${explicitLanguage}`
    );
    return explicitLanguage;
  }

  // Get the most recent user message for priority checking
  const userMessages = messages.filter((msg) => msg.role === "user");
  const lastUserMessage =
    userMessages.length > 0
      ? userMessages[userMessages.length - 1]?.content || ""
      : "";

  // Get all user messages from conversation
  const allUserMessages = messages
    .filter((msg) => msg.role === "user")
    .map((msg) => msg.content || "")
    .join(" ");

  if (!allUserMessages.trim()) return "en";

  // Check most recent message first for language indicators
  if (lastUserMessage) {
    // Check for Devanagari script in recent message (strong indicator)
    const devanagariRegex = /[\u0900-\u097F]/;
    if (devanagariRegex.test(lastUserMessage)) {
      return "hi"; // Hindi in Devanagari
    }

    // Check for Hinglish patterns in recent message
    const recentHinglishPatterns = [
      /\b(main|tum|aap|kyun|kaise|kya|hai|ho|tha|thi|the|hoga|hogi|honge)\b/gi,
      /\b(mujhe|tujhe|usko|unko|isko|inko|yahan|wahan|idhar|udhar)\b/gi,
      /\b(acha|theek|bilkul|zaroor|sahi|galat|nahi|haan|hain|kab|kaun|kisne)\b/gi,
      /\b(mera|mere|meri|tera|tumhara|apka|unka|iska)\b/gi,
    ];

    const recentHinglishMatches = recentHinglishPatterns.reduce(
      (count, pattern) => count + (lastUserMessage.match(pattern) || []).length,
      0
    );

    // If recent message has significant Hinglish, prioritize it
    if (recentHinglishMatches >= 2) {
      return "hinglish";
    }
  }

  // Check for Devanagari script in entire conversation (Hindi, Marathi, etc.)
  const devanagariRegex = /[\u0900-\u097F]/;
  if (devanagariRegex.test(allUserMessages)) {
    return "hi"; // Hindi in Devanagari
  }

  // Check for Hinglish/Roman Hindi patterns in entire conversation
  const hinglishPatterns = [
    /\b(main|tum|aap|kyun|kaise|kya|hai|ho|tha|thi|the|hoga|hogi|honge)\b/gi,
    /\b(mujhe|tujhe|usko|unko|isko|inko|yahan|wahan|idhar|udhar)\b/gi,
    /\b(acha|theek|bilkul|zaroor|sahi|galat|nahi|haan|hain|kab|kaun|kisne)\b/gi,
    /\b(mera|mere|meri|tera|tumhara|apka|unka|iska)\b/gi,
  ];

  const hinglishMatches = hinglishPatterns.reduce(
    (count, pattern) => count + (allUserMessages.match(pattern) || []).length,
    0
  );

  // Calculate ratio of Hinglish words to total words
  const totalWords = allUserMessages.split(/\s+/).length;
  const hinglishRatio = hinglishMatches / Math.max(totalWords, 1);

  // If significant Hinglish detected (3+ matches or >10% ratio), treat as Hinglish
  if (hinglishMatches >= 3 || hinglishRatio > 0.1) {
    return "hinglish";
  }

  // Default to English
  return "en";
}

export default {
  detectLanguage,
  detectExplicitLanguageRequest,
};

