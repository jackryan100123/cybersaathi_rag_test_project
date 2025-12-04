/**
 * Input Validation Middleware
 * Validates request inputs
 */

/**
 * Validate chat request
 */
export function validateChatRequest(req, res, next) {
  const { messages } = req.body;

  // Check if messages exists
  if (!messages) {
    return res.status(400).json({
      success: false,
      error: "Missing 'messages' field in request body",
    });
  }

  // Check if messages is an array
  if (!Array.isArray(messages)) {
    return res.status(400).json({
      success: false,
      error: "'messages' must be an array",
    });
  }

  // Check if messages array is not empty
  if (messages.length === 0) {
    return res.status(400).json({
      success: false,
      error: "Messages array cannot be empty",
    });
  }

  // Validate each message
  for (let i = 0; i < messages.length; i++) {
    const message = messages[i];

    // Check required fields
    if (!message.role) {
      return res.status(400).json({
        success: false,
        error: `Message at index ${i} is missing 'role' field`,
      });
    }

    if (!message.content) {
      return res.status(400).json({
        success: false,
        error: `Message at index ${i} is missing 'content' field`,
      });
    }

    // Validate role
    if (!["system", "user", "assistant"].includes(message.role)) {
      return res.status(400).json({
        success: false,
        error: `Invalid role '${message.role}' at index ${i}. Must be 'system', 'user', or 'assistant'`,
      });
    }

    // Validate content type
    if (typeof message.content !== "string") {
      return res.status(400).json({
        success: false,
        error: `Message content at index ${i} must be a string`,
      });
    }

    // Validate content length
    if (message.content.length > 10000) {
      return res.status(400).json({
        success: false,
        error: `Message content at index ${i} exceeds maximum length of 10000 characters`,
      });
    }
  }

  // All validations passed
  next();
}

/**
 * Validate URL scan request
 */
export function validateUrlScanRequest(req, res, next) {
  const { url } = req.body;

  if (!url) {
    return res.status(400).json({
      success: false,
      error: "Missing 'url' field in request body",
    });
  }

  if (typeof url !== "string") {
    return res.status(400).json({
      success: false,
      error: "'url' must be a string",
    });
  }

  // Basic URL validation
  try {
    new URL(url);
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: "Invalid URL format",
    });
  }

  next();
}

export default {
  validateChatRequest,
  validateUrlScanRequest,
};

