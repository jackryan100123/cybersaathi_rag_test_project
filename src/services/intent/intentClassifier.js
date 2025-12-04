import logger from "../../utils/logger.js";
import { INTENT_TYPES } from "../../config/constants.js";

/**
 * Intent Classifier
 * Classifies user queries into intent categories
 */

/**
 * Classify user intent from message
 * @param {string} message - User message
 * @param {Array} conversationHistory - Conversation history
 * @returns {Object} - Intent classification result
 */
export function classifyIntent(message, conversationHistory = []) {
  if (!message || typeof message !== "string") {
    return {
      intent: INTENT_TYPES.INFORMATION,
      confidence: 0.5,
      isUrgent: false,
    };
  }

  const lowerMessage = message.toLowerCase();
  const allText = [
    ...conversationHistory.map((m) => m.content || ""),
    message,
  ]
    .join(" ")
    .toLowerCase();

  // Urgent/Report indicators
  const urgentKeywords = [
    "urgent",
    "emergency",
    "immediately",
    "right now",
    "happening now",
    "asap",
    "help me",
    "victim",
    "scammed",
    "fraud",
    "hacked",
    "stolen",
    "lost money",
    "mujhe",
    "mere saath",
    "scam ho gaya",
    "fraud ho gaya",
  ];

  const hasUrgentKeywords = urgentKeywords.some((keyword) =>
    allText.includes(keyword)
  );

  // Report indicators
  const reportKeywords = [
    "report",
    "file complaint",
    "lodge complaint",
    "register",
    "complaint karna",
    "report karna",
    "file karna",
  ];

  const hasReportKeywords = reportKeywords.some((keyword) =>
    lowerMessage.includes(keyword)
  );

  // Educational/Awareness indicators
  const educationalKeywords = [
    "what is",
    "how to",
    "tell me about",
    "explain",
    "information",
    "awareness",
    "prevent",
    "kya hai",
    "kaise",
    "bataye",
    "samjhaiye",
  ];

  const hasEducationalKeywords = educationalKeywords.some((keyword) =>
    lowerMessage.includes(keyword)
  );

  // FAQ indicators
  const faqKeywords = [
    "helpline",
    "contact",
    "number",
    "address",
    "where",
    "when",
    "who",
    "kahan",
    "kab",
    "kaun",
  ];

  const hasFaqKeywords = faqKeywords.some((keyword) =>
    lowerMessage.includes(keyword)
  );

  // Classify intent
  let intent = INTENT_TYPES.INFORMATION;
  let confidence = 0.7;
  let isUrgent = false;

  if (hasUrgentKeywords || hasReportKeywords) {
    intent = INTENT_TYPES.REPORT;
    confidence = 0.9;
    isUrgent = hasUrgentKeywords;
  } else if (hasEducationalKeywords) {
    intent = INTENT_TYPES.EDUCATIONAL;
    confidence = 0.8;
  } else if (hasFaqKeywords) {
    intent = INTENT_TYPES.FAQ;
    confidence = 0.75;
  }

  logger.debug(`Intent classified: ${intent} (confidence: ${confidence}, urgent: ${isUrgent})`);

  return {
    intent,
    confidence,
    isUrgent,
    keywords: {
      urgent: hasUrgentKeywords,
      report: hasReportKeywords,
      educational: hasEducationalKeywords,
      faq: hasFaqKeywords,
    },
  };
}

export default {
  classifyIntent,
};

