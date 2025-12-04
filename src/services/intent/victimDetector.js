/**
 * Victim Detection Service
 * Detects if user is a victim of cybercrime from conversation messages
 */

/**
 * Victim detection function - checks entire conversation
 * @param {Array} messages - Array of conversation messages
 * @returns {boolean} - True if user appears to be a victim
 */
export function detectVictimStatus(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return false;

  // Get all user messages from conversation
  const allUserMessages = messages
    .filter((msg) => msg.role === "user")
    .map((msg) => msg.content?.toLowerCase() || "")
    .join(" ");

  // Victim indicators (English and Hindi/Hinglish)
  const victimKeywords = [
    // English
    "victim",
    "scammed",
    "fraud",
    "hacked",
    "stolen",
    "lost money",
    "money gone",
    "account hacked",
    "upi fraud",
    "phishing",
    "sextortion",
    "blackmail",
    "threatened",
    "extorted",
    "duped",
    "cheated",
    "robbed",
    "happened to me",
    "i was",
    "someone took",
    "unauthorized",
    "without permission",
    "stole from",
    // Hindi/Hinglish
    "mujhe",
    "mere saath",
    "mere paise",
    "mera account",
    "mera paisa",
    "scam ho gaya",
    "fraud ho gaya",
    "paisa gaya",
    "chori ho gaya",
    "hack ho gaya",
    "account hack",
    "paisa chala gaya",
    "mujhe scam",
    "mujhe fraud",
    "mere paise chale gaye",
  ];

  // Check if any message contains victim indicators
  const hasVictimKeywords = victimKeywords.some((keyword) =>
    allUserMessages.includes(keyword)
  );

  // Check for past tense verbs indicating something happened
  const pastTensePatterns = [
    /\b(was|were|got|received|happened|occurred|took place)\b.*\b(fraud|scam|hack|theft|attack)\b/i,
    /\b(money|amount|rupees|rs)\b.*\b(transferred|deducted|gone|lost|stolen|taken)\b/i,
    /\b(someone|anyone|they|he|she)\b.*\b(took|stole|hacked|scammed|fraud)\b/i,
    /\b(without|without my)\b.*\b(permission|consent|knowledge)\b/i,
  ];

  const hasPastTenseIncident = pastTensePatterns.some((pattern) =>
    pattern.test(allUserMessages)
  );

  // Check for explicit victim statements
  const explicitVictimPatterns = [
    /\b(i am|i'm|main hoon|mujhe hua)\b.*\b(victim|scam|fraud)\b/i,
    /\b(something|kuch)\b.*\b(happened|hua)\b.*\b(to me|mujhe)\b/i,
  ];

  const hasExplicitVictimStatement = explicitVictimPatterns.some((pattern) =>
    pattern.test(allUserMessages)
  );

  return (
    hasVictimKeywords || hasPastTenseIncident || hasExplicitVictimStatement
  );
}

export default {
  detectVictimStatus,
};

