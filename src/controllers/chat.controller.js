import { detectLanguage, detectExplicitLanguageRequest } from "../services/language/languageDetector.js";
import { detectVictimStatus } from "../services/intent/victimDetector.js";
import { generateSystemPrompt } from "../utils/promptBuilder.js";
import { cleanResponse } from "../utils/responseFormatter.js";
import { routeLLM } from "../services/llm/llmRouter.js";
import logger from "../utils/logger.js";
import { config } from "../config/env.js";

/**
 * Chat Controller
 * Handles chat endpoint logic
 */

/**
 * Handle chat request
 */
export async function handleChat(req, res, next) {
  try {
    const { messages, conversationHistory } = req.body;

    // Check if RAG is enabled via feature flag
    if (config.llm.useRag) {
      logger.info("RAG enabled via USE_RAG flag, using RAG pipeline");
      // Use RAG pipeline
      const { answer } = await import("../services/rag/ragPipeline.js");
      const userMessages = messages.filter((msg) => msg.role === "user");
      const lastUserMessage = userMessages[userMessages.length - 1]?.content || "";

      if (lastUserMessage) {
        const ragResponse = await answer({
          message: lastUserMessage,
          conversationHistory: conversationHistory || messages.slice(0, -1),
          metadata: {},
        });

        return res.json({
          success: true,
          response: ragResponse.answer,
          sources: ragResponse.sources,
          language: ragResponse.language,
          usedLlmMode: ragResponse.usedLlmMode,
        });
      }
    }

    // Check if we have a valid LLM configuration
    // For remote mode, check API key; for local/hybrid, check if local is available
    if (config.llm.mode === "remote" && (!config.llm.remote.apiKey || config.llm.remote.apiKey === "dummy_key_for_testing")) {
      return res.json({
        success: true,
        response:
          "I'm CyberSaathi, your cyber safety assistant. I'm currently in maintenance mode. Please contact the administrator to set up the AI service properly. For immediate cybercrime assistance, call Chandigarh Cyber Helpline 1930 or 0172-2749900.",
      });
    }

    // Detect language from entire conversation (includes explicit requests)
    const explicitLanguageRequest = detectExplicitLanguageRequest(messages);
    const detectedLanguage = detectLanguage(messages);
    const lastUserMessage =
      messages.filter((msg) => msg.role === "user").pop()?.content || "";

    // Detect if user is a victim
    const isVictim = detectVictimStatus(messages);

    // Generate dynamic system prompt based on language and victim status
    const dynamicSystemPrompt = generateSystemPrompt(
      detectedLanguage,
      isVictim,
      explicitLanguageRequest !== null // True if explicit request was made
    );

    // Log detection results for debugging with more detail
    if (explicitLanguageRequest) {
      logger.info(
        `🌐 [LANGUAGE] EXPLICIT REQUEST DETECTED: "${explicitLanguageRequest}" | Last message: "${lastUserMessage.substring(
          0,
          100
        )}" | Final language: ${detectedLanguage}`
      );
    } else {
      logger.info(
        `🌐 [LANGUAGE] Auto-detected: ${detectedLanguage} | Last message: "${lastUserMessage.substring(
          0,
          100
        )}"`
      );
    }
    logger.info(
      `👤 [STATUS] Victim: ${isVictim} | Language: ${detectedLanguage} | Explicit: ${
        explicitLanguageRequest || "none"
      }`
    );

    // Prepend the dynamic system prompt
    const llmMessages = [
      { role: "system", content: dynamicSystemPrompt },
      ...messages,
    ];

    // Call LLM via router (handles local/remote/hybrid modes)
    const llmOptions = {
      max_tokens: 1024,
      temperature: 0.3, // Lower temperature for more focused responses
      top_p: 0.9,
    };

    const llmResponse = await routeLLM(llmMessages, llmOptions);
    const rawResponse = llmResponse.content || "";
    const cleanedResponse = cleanResponse(rawResponse);
    
    // Log which LLM mode was used
    logger.info(`✅ LLM response generated - Mode: ${llmResponse.usedMode || config.llm.mode}, Model: ${llmResponse.model}`);

    res.json({ success: true, response: cleanedResponse });
  } catch (error) {
    logger.error("Chat error:", error?.response?.data || error.message);
    next(error); // Pass to error handler
  }
}

/**
 * Handle chat request with RAG (v2 endpoint)
 */
export async function handleChatV2(req, res, next) {
  try {
    const { messages, conversationHistory } = req.body;

    // Check if RAG is enabled
    if (!config.llm.useRag) {
      // Fallback to regular chat if RAG is disabled
      logger.warn("RAG is disabled, falling back to regular chat");
      return handleChat(req, res, next);
    }

    // Get last user message
    const userMessages = messages.filter((msg) => msg.role === "user");
    const lastUserMessage = userMessages[userMessages.length - 1]?.content || "";

    if (!lastUserMessage) {
      return res.status(400).json({
        success: false,
        error: "No user message found",
      });
    }

    // Use RAG pipeline
    const { answer } = await import("../services/rag/ragPipeline.js");
    const ragResponse = await answer({
      message: lastUserMessage,
      conversationHistory: conversationHistory || messages.slice(0, -1),
      metadata: {},
    });

    // Format response (backward compatible format)
    res.json({
      success: true,
      response: ragResponse.answer,
      // Additional RAG metadata (optional fields for backward compat)
      sources: ragResponse.sources,
      language: ragResponse.language,
      usedLlmMode: ragResponse.usedLlmMode,
    });
  } catch (error) {
    logger.error("Chat V2 error:", error.message);
    next(error);
  }
}

export default {
  handleChat,
  handleChatV2,
};

