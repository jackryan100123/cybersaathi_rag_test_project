import express from "express";
import {
  fetchCyberNewsUntilMinimum,
  getStoredNews,
  hasEnoughNews,
  crawlUntilEnoughNews,
  performScheduledCrawl,
  cleanupNewsData,
} from "../services/news/newsCrawler.js";
import { newsRateLimiter } from "../middleware/rateLimiter.js";
import logger from "../utils/logger.js";

const router = express.Router();

/**
 * News Routes
 */

// GET /news - Get stored news
router.get("/news", newsRateLimiter, async (req, res) => {
  try {
    logger.info("📡 News request received from frontend");

    // Always get the latest news from JSON file
    const newsData = getStoredNews();
    if (newsData && newsData.articles && newsData.articles.length > 0) {
      logger.info(
        `📰 Serving ${newsData.articles.length} articles to frontend (max 6 shown)`
      );
      res.json({
        success: true,
        articles: newsData.articles.slice(0, 6), // Return max 6 articles
      });
    } else {
      // If no news is available, trigger immediate crawl
      logger.warn(
        "⚠️ No news articles available, triggering immediate crawl..."
      );
      await performScheduledCrawl();

      const freshNewsData = getStoredNews();
      if (
        freshNewsData &&
        freshNewsData.articles &&
        freshNewsData.articles.length > 0
      ) {
        logger.info(
          `📰 Serving ${freshNewsData.articles.length} fresh articles to frontend`
        );
        res.json({
          success: true,
          articles: freshNewsData.articles.slice(0, 6),
        });
      } else {
        logger.warn("⚠️ Still no news articles available for frontend");
        res.json({
          success: true,
          articles: [],
        });
      }
    }
  } catch (error) {
    logger.error("❌ Error serving news to frontend:", error.message);
    res.json({
      success: true,
      articles: [],
    });
  }
});

// GET /update-news - Manually trigger news update
router.get("/update-news", async (req, res) => {
  try {
    const newsData = await fetchCyberNewsUntilMinimum(3, 3);
    if (newsData && newsData.articles.length > 0) {
      res.json({
        success: true,
        message: `News updated successfully. Found ${newsData.articles.length} articles.`,
        data: newsData,
      });
    } else {
      res.status(500).json({
        success: false,
        error: "Failed to find minimum news articles",
      });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /test-crawl - Test crawl endpoint
router.get("/test-crawl", async (req, res) => {
  try {
    logger.info("🧪 Manual crawl test triggered");
    const beforeCount = getStoredNews()?.articles?.length || 0;

    await crawlUntilEnoughNews();

    const afterCount = getStoredNews()?.articles?.length || 0;

    res.json({
      success: true,
      message: `Crawl test completed. Articles: ${beforeCount} → ${afterCount}`,
      beforeCount,
      afterCount,
      hasEnough: hasEnoughNews(),
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /cleanup-news - Manual cleanup endpoint
router.get("/cleanup-news", (req, res) => {
  try {
    logger.info("🧹 Manual cleanup triggered");
    const beforeCount = getStoredNews()?.articles?.length || 0;

    cleanupNewsData();

    const afterCount = getStoredNews()?.articles?.length || 0;

    res.json({
      success: true,
      message: `Cleanup completed. Articles: ${beforeCount} → ${afterCount}`,
      beforeCount,
      afterCount,
      hasEnough: hasEnoughNews(),
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /news-status - Get news crawling status
router.get("/news-status", (req, res) => {
  const newsData = getStoredNews();
  const currentTime = new Date().toISOString();

  res.json({
    success: true,
    status: {
      currentTime,
      articlesCount: newsData?.articles?.length || 0,
      lastUpdated: newsData?.lastUpdated,
      lastCleanup: newsData?.lastCleanup,
      targetMet: newsData?.targetMet || false,
      hasEnoughNews: hasEnoughNews(),
      nextCrawlIn: "12 hours",
      nextCleanupIn: "24 hours",
    },
  });
});

export default router;

