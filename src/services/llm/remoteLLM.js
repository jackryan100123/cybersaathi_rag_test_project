import axios from "axios";
import logger from "../../utils/logger.js";
import { config } from "../../config/env.js";
import { DEFAULTS } from "../../config/constants.js";

/**
 * Remote LLM Service (Groq API)
 * Handles calls to remote LLM providers
 */

/**
 * Call remote LLM (Groq API)
 * @param {Array} messages - Array of messages for LLM
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} - LLM response
 */
export async function callRemoteLLM(messages, options = {}) {
  if (!config.llm.remote.apiKey || config.llm.remote.apiKey === "dummy_key_for_testing") {
    throw new Error("GROQ_API_KEY is not set or is invalid");
  }

  // Model options to try in order of preference (cost-effective first)
  const modelOptions = [
    "openai/gpt-oss-20b", // GPT OSS 20B - cheapest option
    "llama-3.3-70b-versatile", // Original working model - fallback
  ];

  // Use provided model or default
  const modelsToTry = options.model ? [options.model] : modelOptions;

  let lastError;

  for (const model of modelsToTry) {
    try {
      logger.debug(`Attempting remote LLM call with model: ${model}`);
      
      const response = await axios.post(
        `${config.llm.remote.baseUrl}/chat/completions`,
        {
          model: model,
          messages: messages,
          max_tokens: options.max_tokens || DEFAULTS.MAX_TOKENS,
          temperature: options.temperature || DEFAULTS.TEMPERATURE,
          top_p: options.top_p || DEFAULTS.TOP_P,
          stream: false,
        },
        {
          headers: {
            Authorization: `Bearer ${config.llm.remote.apiKey}`,
            "Content-Type": "application/json",
          },
          timeout: options.timeout || 30000,
        }
      );

      const content = response.data.choices?.[0]?.message?.content || "";
      
      logger.debug(`Remote LLM call succeeded with model: ${model}`);
      
      return {
        content,
        model,
        usage: response.data.usage,
        finishReason: response.data.choices?.[0]?.finish_reason,
      };
    } catch (error) {
      lastError = error;
      
      // If model not found, try next model
      if (error?.response?.data?.error?.code === "model_not_found") {
        logger.warn(`Model ${model} not found, trying next option...`);
        continue;
      }
      
      // For other errors, throw immediately
      logger.error(`Remote LLM error with model ${model}:`, error.message);
      throw error;
    }
  }

  // If all models failed, throw the last error
  if (lastError) {
    throw new Error(`All remote LLM models failed. Last error: ${lastError.message}`);
  }

  throw new Error("No remote LLM models available");
}

export default {
  callRemoteLLM,
};

