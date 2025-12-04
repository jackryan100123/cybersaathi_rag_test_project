import axios from "axios";
import * as cheerio from "cheerio";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import logger from "../../utils/logger.js";
import dotenv from "dotenv";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const NEWS_FILE_PATH = path.join(__dirname, "../../../news_data.json");

dotenv.config();

// Enhanced news sources with multiple selectors and fallbacks
const NEWS_SOURCES = [
  {
    name: "The Economic Times",
    urls: [
      "https://economictimes.indiatimes.com/topic/cyber-crime",
      "https://economictimes.indiatimes.com/topic/cybersecurity",
      "https://economictimes.indiatimes.com/topic/data-breach",
      "https://economictimes.indiatimes.com/tech/technology",
    ],
    selectors: [
      {
        articles: ".story-box, .eachStory, article",
        title: "h3 a, h2 a, h4 a, .story-title a",
        description: "p, .story-summary",
        link: "h3 a, h2 a, h4 a, .story-title a",
        date: "time, .story-date, .publish-date",
      },
      {
        articles: ".storylist, .news-item",
        title: "a[title], .title a",
        description: ".summary, .desc",
        link: "a[title], .title a",
        date: ".date, .time",
      },
    ],
  },
  {
    name: "The Hindu",
    urls: [
      "https://www.thehindu.com/topic/Cyber-crime/",
      "https://www.thehindu.com/sci-tech/",
      "https://www.thehindu.com/news/national/",
    ],
    selectors: [
      {
        articles: ".story-card, .element, article",
        title: "h3 a, h2 a, .title a",
        description: "p, .intro",
        link: "h3 a, h2 a, .title a",
        date: "time, .date, .publish-time",
      },
    ],
  },
  {
    name: "Times of India",
    urls: [
      "https://timesofindia.indiatimes.com/topic/cyber-crime",
      "https://timesofindia.indiatimes.com/topic/cybersecurity",
      "https://timesofindia.indiatimes.com/tech",
    ],
    selectors: [
      {
        articles: ".news-item, .list5, .content",
        title: "h3 a, h2 a, .w_tle a",
        description: "p, .w_seg",
        link: "h3 a, h2 a, .w_tle a",
        date: "time, .w_dt",
      },
    ],
  },
  {
    name: "Hindustan Times",
    urls: [
      "https://www.hindustantimes.com/topic/cyber-crime",
      "https://www.hindustantimes.com/tech",
      "https://www.hindustantimes.com/india-news",
    ],
    selectors: [
      {
        articles: ".cartHolder, .story-card, .listingPage",
        title: "h3 a, h2 a, .hdg3 a",
        description: "p, .anc",
        link: "h3 a, h2 a, .hdg3 a",
        date: "time, .dateTime",
      },
    ],
  },
  {
    name: "NDTV",
    urls: [
      "https://www.ndtv.com/topic/cyber-crime",
      "https://www.ndtv.com/topic/cybersecurity",
      "https://www.ndtv.com/business/tech",
    ],
    selectors: [
      {
        articles: ".news_Itm, .storylist__item",
        title: "h3 a, h2 a, .storylist__article-title",
        description: "p, .storylist__article-content",
        link: "h3 a, h2 a, .storylist__article-title",
        date: "time, .storylist__article-publish",
      },
    ],
  },
  {
    name: "India Today",
    urls: [
      "https://www.indiatoday.in/topic/cyber-crime",
      "https://www.indiatoday.in/technology",
    ],
    selectors: [
      {
        articles: ".storylist-card, .story-card",
        title: "h3 a, h2 a",
        description: "p",
        link: "h3 a, h2 a",
        date: "time, .date",
      },
    ],
  },
];

// Enhanced cyber keywords for better filtering
const CYBER_KEYWORDS = [
  "cyber",
  "hack",
  "fraud",
  "scam",
  "phishing",
  "malware",
  "security",
  "digital",
  "online",
  "crime",
  "attack",
  "breach",
  "vulnerability",
  "password",
  "encryption",
  "firewall",
  "virus",
  "trojan",
  "ransomware",
  "social media",
  "whatsapp",
  "telegram",
  "upi",
  "payment",
  "banking",
  "identity theft",
  "data theft",
  "privacy",
  "surveillance",
  "spyware",
  "cyber police",
  "digital arrest",
  "sextortion",
  "cyberbullying",
  "fake news",
  "misinformation",
  "deepfake",
  "ai fraud",
  "bitcoin",
  "cryptocurrency",
  "blockchain",
  "wallet",
  "trading",
  "investment scam",
  "loan app",
  "instant loan",
  "recovery agent",
  "harassment",
];

/**
 * Crawl a single source with specific selectors
 */
async function crawlSourceWithSelectors(source, selectorSet, url) {
  try {
    logger.info(`Trying ${source.name} with URL: ${url}`);
    const response = await axios.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Accept-Encoding": "gzip, deflate, br",
        Connection: "keep-alive",
        "Upgrade-Insecure-Requests": "1",
      },
      timeout: 20000,
    });

    const $ = cheerio.load(response.data);
    const articles = $(selectorSet.articles);
    const foundArticles = [];

    logger.debug(
      `Found ${articles.length} potential articles with selector: ${selectorSet.articles}`
    );

    articles.each((index, element) => {
      if (index < 15) {
        const titleElement = $(element).find(selectorSet.title).first();
        let title = titleElement.text().trim();
        let link = titleElement.attr("href");
        const description = $(element)
          .find(selectorSet.description)
          .first()
          .text()
          .trim();
        const date = $(element).find(selectorSet.date).first().text().trim();

        // Fallback title extraction
        if (!title) {
          title = $(element).find("a").first().text().trim();
          link = $(element).find("a").first().attr("href");
        }

        if (title && link && title.length > 10) {
          // Fix relative URLs
          if (link.startsWith("/")) {
            const baseUrl = new URL(url).origin;
            link = baseUrl + link;
          } else if (!link.startsWith("http")) {
            link = url + "/" + link;
          }

          // Enhanced filtering - more lenient for cyber content
          const contentText = (title + " " + description).toLowerCase();
          const hasCyberContent =
            CYBER_KEYWORDS.some((keyword) => contentText.includes(keyword)) ||
            contentText.includes("police") ||
            contentText.includes("arrest") ||
            contentText.includes("stolen") ||
            contentText.includes("cheat");

          if (hasCyberContent) {
            foundArticles.push({
              title: title,
              description:
                description ||
                "Cybersecurity and crime related news from India",
              url: link,
              publishedAt: new Date().toISOString(),
              source: source.name,
              category: "Cybersecurity",
              crawledAt: new Date().toISOString(),
            });
            logger.debug(`✓ Found cyber article: ${title.substring(0, 60)}...`);
          }
        }
      }
    });

    return foundArticles;
  } catch (error) {
    logger.error(`Error crawling ${source.name} with ${url}:`, error.message);
    return [];
  }
}

/**
 * Fetch cyber news until minimum articles are found
 */
export async function fetchCyberNewsUntilMinimum(
  minArticles = 3,
  maxAttempts = 5
) {
  logger.info(
    `🔄 Starting news crawl - Target: ${minArticles} articles, Max attempts: ${maxAttempts}`
  );
  let allNews = [];
  let attempts = 0;

  while (allNews.length < minArticles && attempts < maxAttempts) {
    attempts++;
    logger.info(
      `📰 Crawl attempt ${attempts}/${maxAttempts} - Current articles: ${allNews.length}`
    );

    const attemptNews = [];

    for (const source of NEWS_SOURCES) {
      // Try each URL for this source
      for (const url of source.urls) {
        // Try each selector set for this URL
        for (const selectorSet of source.selectors) {
          try {
            const articles = await crawlSourceWithSelectors(
              source,
              selectorSet,
              url
            );
            attemptNews.push(...articles);

            // Add delay between requests
            await new Promise((resolve) => setTimeout(resolve, 1500));

            // Break if we have enough articles from this source
            if (articles.length > 0) break;
          } catch (error) {
            logger.error(`Error with ${source.name}:`, error.message);
          }
        }

        // Break if we found articles from this source
        if (attemptNews.some((article) => article.source === source.name))
          break;
      }
    }

    // Remove duplicates and add to main collection
    const uniqueAttemptNews = attemptNews.filter(
      (article, index, self) =>
        index ===
        self.findIndex(
          (a) => a.url === article.url || a.title === article.title
        )
    );

    allNews.push(...uniqueAttemptNews);

    // Remove duplicates from total collection
    allNews = allNews.filter(
      (article, index, self) =>
        index === self.findIndex((a) => a.url === article.url)
    );

    logger.info(
      `📊 Attempt ${attempts} result: +${uniqueAttemptNews.length} new articles, Total: ${allNews.length}`
    );

    // If we have enough articles, break
    if (allNews.length >= minArticles) {
      logger.info(`✅ Target reached! Found ${allNews.length} articles`);
      break;
    }

    // Wait before next attempt
    if (attempts < maxAttempts && allNews.length < minArticles) {
      logger.info(`⏳ Waiting 30 seconds before next attempt...`);
      await new Promise((resolve) => setTimeout(resolve, 30000));
    }
  }

  // If still not enough articles, try to get any tech/crime related news
  if (allNews.length < minArticles) {
    logger.warn(`⚠️ Still need more articles. Trying broader search...`);

    const broadSources = [
      "https://www.business-standard.com/topic/technology",
      "https://www.livemint.com/technology",
      "https://economictimes.indiatimes.com/tech",
    ];

    for (const url of broadSources) {
      try {
        const response = await axios.get(url, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          },
          timeout: 15000,
        });

        const $ = cheerio.load(response.data);
        const articles = $("article, .story-card, .news-item").slice(0, 10);

        articles.each((index, element) => {
          const title = $(element)
            .find("h1, h2, h3, h4, a")
            .first()
            .text()
            .trim();
          const link = $(element).find("a").first().attr("href");

          if (title && link && title.length > 10) {
            const fullLink = link.startsWith("/")
              ? new URL(url).origin + link
              : link;

            // More lenient filtering for fallback
            const contentText = title.toLowerCase();
            if (
              contentText.includes("tech") ||
              contentText.includes("digital") ||
              contentText.includes("online") ||
              contentText.includes("security") ||
              contentText.includes("crime") ||
              contentText.includes("fraud")
            ) {
              allNews.push({
                title: title,
                description: "Technology and security related news",
                url: fullLink,
                publishedAt: new Date().toISOString(),
                source: "Fallback Source",
                category: "Technology",
                crawledAt: new Date().toISOString(),
                isFallback: true,
              });
            }
          }
        });

        await new Promise((resolve) => setTimeout(resolve, 2000));

        if (allNews.length >= minArticles) break;
      } catch (error) {
        logger.error("Broad search error:", error.message);
      }
    }
  }

  // Final deduplication and sorting
  const uniqueNews = allNews
    .filter(
      (article, index, self) =>
        index === self.findIndex((a) => a.url === article.url)
    )
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

  const newsData = {
    lastUpdated: new Date().toISOString(),
    articles: uniqueNews.slice(0, 20), // Keep top 20 articles
    crawlAttempts: attempts,
    targetMet: uniqueNews.length >= minArticles,
  };

  // Save to file
  try {
    fs.writeFileSync(NEWS_FILE_PATH, JSON.stringify(newsData, null, 2));
    logger.info(
      `💾 News saved successfully. Final count: ${uniqueNews.length} articles`
    );
  } catch (saveError) {
    logger.error("Error saving news:", saveError.message);
  }

  logger.info(
    `🎯 Crawl completed: ${uniqueNews.length} articles found in ${attempts} attempts`
  );
  return newsData;
}

/**
 * Get stored news from file
 */
export function getStoredNews() {
  try {
    if (fs.existsSync(NEWS_FILE_PATH)) {
      const data = fs.readFileSync(NEWS_FILE_PATH, "utf8");
      return JSON.parse(data);
    }
  } catch (error) {
    logger.error("Error reading news file:", error.message);
  }
  return null;
}

/**
 * Check if news needs updating (12 hours)
 */
export function shouldUpdateNews() {
  const storedNews = getStoredNews();
  if (!storedNews || !storedNews.lastUpdated) return true;

  const lastUpdate = new Date(storedNews.lastUpdated);
  const now = new Date();
  const hoursDiff = (now - lastUpdate) / (1000 * 60 * 60);

  return hoursDiff >= 12; // Changed from 3 minutes to 12 hours
}

/**
 * Check if we have enough news (at least 3 articles)
 */
export function hasEnoughNews() {
  const storedNews = getStoredNews();
  return storedNews && storedNews.articles && storedNews.articles.length >= 3;
}

/**
 * Clean up old news data
 */
export function cleanupNewsData() {
  try {
    const newsData = getStoredNews();
    if (!newsData) return;

    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000); // 7 days ago

    // Remove articles older than 7 days
    const filteredArticles = newsData.articles.filter((article) => {
      const articleDate = new Date(article.publishedAt);
      return articleDate > oneWeekAgo;
    });

    // Keep only 6 articles maximum
    const cleanedArticles = filteredArticles.slice(0, 6);

    // Update the JSON file with cleaned data
    const cleanedNewsData = {
      lastUpdated: new Date().toISOString(),
      articles: cleanedArticles,
      crawlAttempts: newsData.crawlAttempts || 0,
      targetMet: cleanedArticles.length >= 3,
      lastCleanup: new Date().toISOString(),
    };

    fs.writeFileSync(NEWS_FILE_PATH, JSON.stringify(cleanedNewsData, null, 2));
    logger.info(
      `🧹 Cleanup completed: Removed ${
        newsData.articles.length - cleanedArticles.length
      } old articles, kept ${cleanedArticles.length} articles`
    );
  } catch (error) {
    logger.error("❌ Error during cleanup:", error.message);
  }
}

/**
 * Legacy fetch function (kept for backward compatibility)
 */
export async function fetchCyberNews() {
  try {
    const allNews = [];

    for (const source of NEWS_SOURCES) {
      try {
        logger.info(`Crawling ${source.name}...`);
        const response = await axios.get(source.urls[0], {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
          },
          timeout: 15000,
        });

        const $ = cheerio.load(response.data);
        const articles = $(source.selectors[0].articles);

        articles.each((index, element) => {
          if (index < 12) {
            const titleElement = $(element)
              .find(source.selectors[0].title)
              .first();
            const title = titleElement.text().trim();
            const link = titleElement.attr("href");
            const description = $(element)
              .find(source.selectors[0].description)
              .first()
              .text()
              .trim();
            const date = $(element)
              .find(source.selectors[0].date)
              .first()
              .text()
              .trim();

            if (title && link) {
              const contentText = (title + " " + description).toLowerCase();
              const hasCyberContent = CYBER_KEYWORDS.some((keyword) =>
                contentText.includes(keyword)
              );

              if (hasCyberContent) {
                allNews.push({
                  title: title,
                  description: description || "Cybersecurity news from India",
                  url: link.startsWith("http")
                    ? link
                    : `https://${source.name
                        .toLowerCase()
                        .replace(/\s+/g, "")}.com${link}`,
                  publishedAt: new Date().toISOString(),
                  source: source.name,
                  category: "Cybersecurity",
                });
              }
            }
          }
        });

        // Add delay between requests to be respectful
        await new Promise((resolve) => setTimeout(resolve, 2000));
      } catch (error) {
        logger.error(`Error crawling ${source.name}:`, error.message);
      }
    }

    // Remove duplicates and sort by date
    const uniqueNews = allNews
      .filter(
        (article, index, self) =>
          index === self.findIndex((a) => a.url === article.url)
      )
      .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

    // Save to file
    const newsData = {
      lastUpdated: new Date().toISOString(),
      articles: uniqueNews.slice(0, 15), // Keep top 15 articles
    };

    fs.writeFileSync(NEWS_FILE_PATH, JSON.stringify(newsData, null, 2));
    logger.info(
      `News crawled and updated successfully. Found ${uniqueNews.length} articles.`
    );

    return newsData;
  } catch (error) {
    logger.error("Error crawling news:", error.message);
    return null;
  }
}

/**
 * Crawl until we get enough news
 */
export async function crawlUntilEnoughNews() {
  let attempts = 0;
  const maxAttempts = 5; // Try up to 5 times

  while (attempts < maxAttempts && !hasEnoughNews()) {
    logger.info(`🔄 Crawling attempt ${attempts + 1}/${maxAttempts}...`);
    await fetchCyberNewsUntilMinimum(3, 2); // Minimum 3 articles, max 2 attempts per crawl
    attempts++;

    // Wait 30 seconds before next attempt
    if (attempts < maxAttempts && !hasEnoughNews()) {
      logger.info(`⏳ Waiting 30 seconds before next attempt...`);
      await new Promise((resolve) => setTimeout(resolve, 30000));
    }
  }

  if (hasEnoughNews()) {
    logger.info("✅ Successfully crawled enough news articles.");
  } else {
    logger.warn("⚠️ Could not crawl enough news after all attempts.");
  }
}

// Scheduled crawling state
let isCrawlingInProgress = false;
let crawlInterval;
let cleanupInterval;

/**
 * Perform scheduled crawl
 */
export async function performScheduledCrawl() {
  if (isCrawlingInProgress) {
    logger.info("⏭️ Crawling already in progress, skipping this interval");
    return;
  }

  try {
    isCrawlingInProgress = true;
    const storedNews = getStoredNews();
    const articleCount = storedNews?.articles?.length || 0;

    logger.info(`🔍 Scheduled crawl check - Current articles: ${articleCount}`);

    // Always crawl every 12 hours to get fresh news
    logger.info("📰 Starting scheduled news crawl...");
    await fetchCyberNewsUntilMinimum(3, 2); // Minimum 3 articles, max 2 attempts

    // Clean up the JSON file after crawling
    logger.info("🧹 Performing automatic cleanup...");
    cleanupNewsData();

    logger.info("✅ Scheduled news crawl completed");
  } catch (error) {
    logger.error("❌ Scheduled crawl error:", error.message);
  } finally {
    isCrawlingInProgress = false;
  }
}

/**
 * Start scheduled crawling (every 12 hours)
 */
export function startScheduledCrawling() {
  // Start scheduled crawling (every 12 hours)
  crawlInterval = setInterval(performScheduledCrawl, 12 * 60 * 60 * 1000);

  // Start cleanup interval (every 24 hours)
  cleanupInterval = setInterval(() => {
    logger.info("🧹 Starting scheduled cleanup...");
    cleanupNewsData();
  }, 24 * 60 * 60 * 1000);

  // Initial news crawl on startup
  logger.info("🚀 Starting initial news crawl on server startup...");
  performScheduledCrawl()
    .then(() => {
      logger.info("✅ Initial news crawl completed");
    })
    .catch((error) => {
      logger.error("❌ Initial news crawl failed:", error.message);
    });
}

/**
 * Stop scheduled crawling
 */
export function stopScheduledCrawling() {
  if (crawlInterval) {
    clearInterval(crawlInterval);
  }
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
  }
}

export default {
  fetchCyberNewsUntilMinimum,
  getStoredNews,
  shouldUpdateNews,
  hasEnoughNews,
  cleanupNewsData,
  fetchCyberNews,
  crawlUntilEnoughNews,
  performScheduledCrawl,
  startScheduledCrawling,
  stopScheduledCrawling,
};
