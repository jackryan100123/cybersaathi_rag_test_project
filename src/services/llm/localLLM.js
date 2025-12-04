import axios from "axios";
import logger from "../../utils/logger.js";
import { config } from "../../config/env.js";
import { DEFAULTS } from "../../config/constants.js";

/**
 * Local LLM Service (Ollama)
 * Handles calls to local LLM providers
 */

/**
 * Call local LLM (Ollama)
 * @param {Array} messages - Array of messages for LLM
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} - LLM response
 */
export async function callLocalLLM(messages, options = {}) {
  const baseUrl = config.llm.local.baseUrl || "http://localhost:11434";
  const model = options.model || config.llm.local.model || "llama3";

  try {
    logger.debug(`Attempting local LLM call with model: ${model} at ${baseUrl}`);

    // Convert messages format for Ollama
    // Ollama expects a simple prompt string or messages array
    const ollamaMessages = messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

    const response = await axios.post(
      `${baseUrl}/api/chat`,
      {
        model: model,
        messages: ollamaMessages,
        stream: false,
        options: {
          temperature: options.temperature || DEFAULTS.TEMPERATURE,
          top_p: options.top_p || DEFAULTS.TOP_P,
          num_predict: options.max_tokens || DEFAULTS.MAX_TOKENS,
        },
      },
      {
        headers: {
          "Content-Type": "application/json",
        },
        timeout: options.timeout || 60000, // Longer timeout for local LLM
      }
    );

    const content = response.data.message?.content || "";
    
    logger.debug(`Local LLM call succeeded with model: ${model}`);
    
    return {
      content,
      model,
      usage: response.data.eval_count
        ? {
            prompt_tokens: response.data.prompt_eval_count,
            completion_tokens: response.data.eval_count,
            total_tokens: response.data.prompt_eval_count + response.data.eval_count,
          }
        : null,
      finishReason: response.data.done ? "stop" : "length",
    };
  } catch (error) {
    logger.error(`Local LLM error:`, error.message);
    
    if (error.code === "ECONNREFUSED") {
      throw new Error(
        `Local LLM server not reachable at ${baseUrl}. Make sure Ollama is running.`
      );
    }
    
    if (error.response?.status === 404) {
      throw new Error(
        `Model '${model}' not found in local LLM. Available models can be listed with: ollama list`
      );
    }
    
    throw new Error(`Local LLM call failed: ${error.message}`);
  }
}

/**
 * Check if local LLM server is available
 * @returns {Promise<boolean>} - True if server is reachable
 */
export async function checkLocalLLMHealth() {
  try {
    const baseUrl = config.llm.local.baseUrl || "http://localhost:11434";
    const response = await axios.get(`${baseUrl}/api/tags`, {
      timeout: 5000,
    });
    return response.status === 200;
  } catch (error) {
    return false;
  }
}

/**
 * List available models in local LLM
 * @returns {Promise<Array>} - Array of available models
 */
export async function listLocalModels() {
  try {
    const baseUrl = config.llm.local.baseUrl || "http://localhost:11434";
    const response = await axios.get(`${baseUrl}/api/tags`, {
      timeout: 5000,
    });
    return response.data.models?.map((m) => m.name) || [];
  } catch (error) {
    logger.error("Error listing local models:", error.message);
    return [];
  }
}

export default {
  callLocalLLM,
  checkLocalLLMHealth,
  listLocalModels,
};

