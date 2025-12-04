import axios from "axios";
import logger from "../../utils/logger.js";
import { config } from "../../config/env.js";
import { LLM_MODES } from "../../config/constants.js";
import { callRemoteLLM } from "./remoteLLM.js";
import { callLocalLLM } from "./localLLM.js";

/**
 * LLM Router
 * Routes LLM requests to appropriate provider (local, remote, or hybrid)
 */

/**
 * Call LLM based on configured mode
 * @param {Array} messages - Array of messages for LLM
 * @param {Object} options - Additional options (temperature, max_tokens, etc.)
 * @returns {Promise<Object>} - LLM response
 */
export async function routeLLM(messages, options = {}) {
  const mode = config.llm.mode || LLM_MODES.REMOTE;

  logger.debug(`Routing LLM request - Mode: ${mode}`);

  switch (mode) {
    case LLM_MODES.LOCAL:
      return await callLocalLLM(messages, options);

    case LLM_MODES.REMOTE:
      return await callRemoteLLM(messages, options);

    case LLM_MODES.HYBRID:
      return await callHybridLLM(messages, options);

    default:
      logger.warn(`Unknown LLM mode: ${mode}, defaulting to remote`);
      return await callRemoteLLM(messages, options);
  }
}

/**
 * Hybrid mode: Try local first, fallback to remote
 * @param {Array} messages - Array of messages for LLM
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} - LLM response
 */
async function callHybridLLM(messages, options = {}) {
  try {
    logger.info("🔄 Hybrid mode: Attempting local LLM first...");
    const localResponse = await callLocalLLM(messages, options);
    logger.info("✅ Hybrid mode: Local LLM succeeded");
    return {
      ...localResponse,
      usedMode: LLM_MODES.LOCAL,
      fallbackUsed: false,
    };
  } catch (localError) {
    logger.warn("⚠️ Hybrid mode: Local LLM failed, falling back to remote", {
      error: localError.message,
    });
    try {
      const remoteResponse = await callRemoteLLM(messages, options);
      logger.info("✅ Hybrid mode: Remote LLM fallback succeeded");
      return {
        ...remoteResponse,
        usedMode: LLM_MODES.REMOTE,
        fallbackUsed: true,
        fallbackReason: localError.message,
      };
    } catch (remoteError) {
      logger.error("❌ Hybrid mode: Both local and remote LLM failed");
      throw new Error(
        `Hybrid LLM failed: Local error: ${localError.message}, Remote error: ${remoteError.message}`
      );
    }
  }
}

/**
 * Check if local LLM is available
 * @returns {Promise<boolean>} - True if local LLM is reachable
 */
export async function checkLocalLLMAvailability() {
  try {
    const response = await axios.get(`${config.llm.local.baseUrl}/api/tags`, {
      timeout: 5000,
    });
    return response.status === 200;
  } catch (error) {
    return false;
  }
}

/**
 * Check if remote LLM is available
 * @returns {Promise<boolean>} - True if remote LLM is reachable
 */
export async function checkRemoteLLMAvailability() {
  return !!config.llm.remote.apiKey && config.llm.remote.apiKey !== "dummy_key_for_testing";
}

export default {
  routeLLM,
  checkLocalLLMAvailability,
  checkRemoteLLMAvailability,
};

