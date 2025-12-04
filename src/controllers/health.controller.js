import { getStoredNews, hasEnoughNews } from "../services/news/newsCrawler.js";
import {
  checkLocalLLMAvailability,
  checkRemoteLLMAvailability,
} from "../services/llm/llmRouter.js";
import { checkLocalLLMHealth } from "../services/llm/localLLM.js";
import logger from "../utils/logger.js";
import { config } from "../config/env.js";

/**
 * Health Controller
 * Handles health check endpoints
 */

/**
 * Get health status
 */
export function getHealth(req, res) {
  const newsData = getStoredNews();
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    services: {
      ai: true,
      urlScanner: true,
      news: true,
    },
    newsInfo: {
      articlesCount: newsData?.articles?.length || 0,
      lastUpdated: newsData?.lastUpdated,
      targetMet: newsData?.targetMet || false,
      hasEnoughNews: hasEnoughNews(),
    },
  });
}

/**
 * Get detailed health status
 */
export async function getDetailedHealth(req, res) {
  const newsData = getStoredNews();
  const llmMode = config.llm.mode || "remote";
  
  // Check LLM availability based on mode
  let llmStatus = {
    status: "operational",
    mode: llmMode,
  };

  try {
    if (llmMode === "local" || llmMode === "hybrid") {
      const localAvailable = await checkLocalLLMHealth();
      llmStatus.local = {
        available: localAvailable,
        baseUrl: config.llm.local.baseUrl,
        model: config.llm.local.model,
      };
    }

    if (llmMode === "remote" || llmMode === "hybrid") {
      const remoteAvailable = await checkRemoteLLMAvailability();
      llmStatus.remote = {
        available: remoteAvailable,
        baseUrl: config.llm.remote.baseUrl,
        model: config.llm.remote.model,
      };
    }

    // Overall status
    if (llmMode === "hybrid") {
      llmStatus.status = (llmStatus.local?.available || llmStatus.remote?.available)
        ? "operational"
        : "degraded";
    } else if (llmMode === "local") {
      llmStatus.status = llmStatus.local?.available ? "operational" : "unavailable";
    } else {
      llmStatus.status = llmStatus.remote?.available ? "operational" : "unavailable";
    }
  } catch (error) {
    logger.error("Error checking LLM health:", error.message);
    llmStatus.status = "error";
    llmStatus.error = error.message;
  }

  const health = {
    status: "healthy",
    timestamp: new Date().toISOString(),
    services: {
      ai: llmStatus,
      urlScanner: {
        status: "operational",
      },
      news: {
        status: "operational",
        articlesCount: newsData?.articles?.length || 0,
        lastUpdated: newsData?.lastUpdated,
        targetMet: newsData?.targetMet || false,
        hasEnoughNews: hasEnoughNews(),
      },
    },
  };

  res.json(health);
}

export default {
  getHealth,
  getDetailedHealth,
};

