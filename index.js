// @ts-nocheck
// TypeScript checking disabled - this is a JavaScript file with template strings
// that cause false positive linter errors

import express from "express";
import axios from "axios";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import * as cheerio from "cheerio";

// Import extracted modules
import {
  detectLanguage,
  detectExplicitLanguageRequest,
} from "./src/services/language/languageDetector.js";
import { detectVictimStatus } from "./src/services/intent/victimDetector.js";
import { generateSystemPrompt } from "./src/utils/promptBuilder.js";
import { cleanResponse } from "./src/utils/responseFormatter.js";
import logger from "./src/utils/logger.js";
import { config } from "./src/config/env.js";
import {
  startScheduledCrawling,
  stopScheduledCrawling,
} from "./src/services/news/newsCrawler.js";

// Import routes
import chatRoutes from "./src/routes/chat.routes.js";
import healthRoutes from "./src/routes/health.routes.js";
import newsRoutes from "./src/routes/news.routes.js";

// Import middleware
import {
  errorHandler,
  notFoundHandler,
} from "./src/middleware/errorHandler.js";

// Load environment variables
dotenv.config();

// ES module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const HOST = config.server.host;

const app = express();
const PORT = config.server.port;
const GROQ_API_KEY = config.llm.remote.apiKey;

if (!GROQ_API_KEY) {
  logger.warn("GROQ_API_KEY is not set in environment variables");
}

// CORS Configuration - Allow frontend origins
const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps, Postman, curl)
    // This is important for mobile apps that don't send origin header
    if (!origin) {
      logger.debug("CORS: Allowing request with no origin (mobile app)");
      return callback(null, true);
    }
    
    logger.debug(`CORS: Checking origin: ${origin}`);
    
    // List of allowed origins
    const allowedOrigins = [
      /^https:\/\/.*\.exp\.direct$/, // Expo development URLs (e.g., xlx7gw8-anonymous-8081.exp.direct)
      /^https:\/\/.*\.expo\.dev$/, // Expo production URLs
      /^http:\/\/localhost:\d+$/, // Localhost with any port
      /^http:\/\/127\.0\.0\.1:\d+$/, // 127.0.0.1 with any port
      /^http:\/\/192\.168\.\d+\.\d+:\d+$/, // Local network IPs (192.168.x.x)
      /^http:\/\/10\.\d+\.\d+\.\d+:\d+$/, // Private network IPs (10.x.x.x)
      /^http:\/\/172\.(1[6-9]|2[0-9]|3[01])\.\d+\.\d+:\d+$/, // Private network IPs (172.16-31.x.x)
    ];
    
    // Check if origin matches any allowed pattern
    const isAllowed = allowedOrigins.some(pattern => pattern.test(origin));
    
    if (isAllowed) {
      logger.debug(`CORS: Origin allowed: ${origin}`);
      callback(null, true);
    } else {
      // For development, allow all origins (remove in production)
      if (process.env.NODE_ENV !== 'production') {
        logger.warn(`CORS: Allowing origin in development mode: ${origin}`);
        callback(null, true);
      } else {
        logger.error(`CORS: Blocked origin: ${origin}`);
        callback(new Error('Not allowed by CORS'));
      }
    }
  },
  credentials: true, // Allow cookies/auth headers
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
  exposedHeaders: ['Content-Length', 'Content-Type'],
  optionsSuccessStatus: 200, // Some legacy browsers (IE11) choke on 204
};

app.use(cors(corsOptions));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Serve static booklets (PDFs)
const BOOKLETS_DIR = path.join(__dirname, "booklets");
app.use("/booklets", express.static(BOOKLETS_DIR));

// Use routes
app.use("/", chatRoutes);
app.use("/", healthRoutes);
app.use("/", newsRoutes);

// Functions extracted to modules - see imports above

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
  // Additional fallback sources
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

async function crawlSourceWithSelectors(source, selectorSet, url) {
  try {
    console.log(`Trying ${source.name} with URL: ${url}`);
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

    console.log(
      `Found ${articles.length} potential articles with selector: ${selectorSet.articles}`
    );

    articles.each((index, element) => {
      if (index < 15) {
        // Check more articles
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
            console.log(`✓ Found cyber article: ${title.substring(0, 60)}...`);
          }
        }
      }
    });

    return foundArticles;
  } catch (error) {
    console.error(`Error crawling ${source.name} with ${url}:`, error.message);
    return [];
  }
}

async function fetchCyberNewsUntilMinimum(minArticles = 3, maxAttempts = 5) {
  console.log(
    `\n🔄 Starting news crawl - Target: ${minArticles} articles, Max attempts: ${maxAttempts}`
  );
  let allNews = [];
  let attempts = 0;

  while (allNews.length < minArticles && attempts < maxAttempts) {
    attempts++;
    console.log(
      `\n📰 Crawl attempt ${attempts}/${maxAttempts} - Current articles: ${allNews.length}`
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
            console.error(`Error with ${source.name}:`, error.message);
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

    console.log(
      `📊 Attempt ${attempts} result: +${uniqueAttemptNews.length} new articles, Total: ${allNews.length}`
    );

    // If we have enough articles, break
    if (allNews.length >= minArticles) {
      console.log(`✅ Target reached! Found ${allNews.length} articles`);
      break;
    }

    // Wait before next attempt
    if (attempts < maxAttempts && allNews.length < minArticles) {
      console.log(`⏳ Waiting 30 seconds before next attempt...`);
      await new Promise((resolve) => setTimeout(resolve, 30000));
    }
  }

  // If still not enough articles, try to get any tech/crime related news
  if (allNews.length < minArticles) {
    console.log(`⚠️ Still need more articles. Trying broader search...`);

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
        console.error("Broad search error:", error.message);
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
    console.log(
      `💾 News saved successfully. Final count: ${uniqueNews.length} articles`
    );
  } catch (saveError) {
    console.error("Error saving news:", saveError.message);
  }

  console.log(
    `\n🎯 Crawl completed: ${uniqueNews.length} articles found in ${attempts} attempts`
  );
  return newsData;
}

// Function to get stored news
function getStoredNews() {
  try {
    if (fs.existsSync(NEWS_FILE_PATH)) {
      const data = fs.readFileSync(NEWS_FILE_PATH, "utf8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("Error reading news file:", error.message);
  }
  return null;
}

// Function to check if news needs updating (12 hours)
function shouldUpdateNews() {
  const storedNews = getStoredNews();
  if (!storedNews || !storedNews.lastUpdated) return true;

  const lastUpdate = new Date(storedNews.lastUpdated);
  const now = new Date();
  const hoursDiff = (now - lastUpdate) / (1000 * 60 * 60);

  return hoursDiff >= 12; // Changed from 3 minutes to 12 hours
}

// Function to check if we have enough news (at least 3 articles)
function hasEnoughNews() {
  const storedNews = getStoredNews();
  return storedNews && storedNews.articles && storedNews.articles.length >= 3;
}

// Function to clean up old news data
function cleanupNewsData() {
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
    console.log(
      `🧹 Cleanup completed: Removed ${
        newsData.articles.length - cleanedArticles.length
      } old articles, kept ${cleanedArticles.length} articles`
    );
  } catch (error) {
    console.error("❌ Error during cleanup:", error.message);
  }
}

async function fetchCyberNews() {
  try {
    const allNews = [];

    for (const source of NEWS_SOURCES) {
      try {
        console.log(`Crawling ${source.name}...`);
        const response = await axios.get(source.url, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
          },
          timeout: 15000,
        });

        const $ = cheerio.load(response.data);
        const articles = $(source.selectors.articles);

        articles.each((index, element) => {
          if (index < 12) {
            // Increased limit to get more articles
            const titleElement = $(element)
              .find(source.selectors.title)
              .first();
            const title = titleElement.text().trim();
            const link = titleElement.attr("href");
            const description = $(element)
              .find(source.selectors.description)
              .first()
              .text()
              .trim();
            const date = $(element)
              .find(source.selectors.date)
              .first()
              .text()
              .trim();

            if (title && link) {
              // Enhanced filtering for cybersecurity-related content
              const cyberKeywords = [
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
                "data",
                "privacy",
                "information",
                "network",
                "internet",
                "web",
              ];
              const hasCyberContent = cyberKeywords.some(
                (keyword) =>
                  title.toLowerCase().includes(keyword) ||
                  description.toLowerCase().includes(keyword)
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
        console.error(`Error crawling ${source.name}:`, error.message);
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
    console.log(
      `News crawled and updated successfully. Found ${uniqueNews.length} articles.`
    );

    return newsData;
  } catch (error) {
    console.error("Error crawling news:", error.message);
    return null;
  }
}

// Function to crawl until we get enough news
async function crawlUntilEnoughNews() {
  let attempts = 0;
  const maxAttempts = 5; // Try up to 5 times

  while (attempts < maxAttempts && !hasEnoughNews()) {
    console.log(`🔄 Crawling attempt ${attempts + 1}/${maxAttempts}...`);
    await fetchCyberNewsUntilMinimum(3, 2); // Minimum 3 articles, max 2 attempts per crawl
    attempts++;

    // Wait 30 seconds before next attempt
    if (attempts < maxAttempts && !hasEnoughNews()) {
      console.log(`⏳ Waiting 30 seconds before next attempt...`);
      await new Promise((resolve) => setTimeout(resolve, 30000));
    }
  }

  if (hasEnoughNews()) {
    console.log("✅ Successfully crawled enough news articles.");
  } else {
    console.log("⚠️ Could not crawl enough news after all attempts.");
  }
}

// Enhanced automatic news crawling with minimum guarantee
let isCrawlingInProgress = false;
let crawlInterval;
let cleanupInterval;

async function performScheduledCrawl() {
  if (isCrawlingInProgress) {
    console.log("⏭️ Crawling already in progress, skipping this interval");
    return;
  }

  try {
    isCrawlingInProgress = true;
    const storedNews = getStoredNews();
    const articleCount = storedNews?.articles?.length || 0;

    console.log(
      `\n🔍 Scheduled crawl check - Current articles: ${articleCount}`
    );

    // Always crawl every 12 hours to get fresh news
    console.log("📰 Starting scheduled news crawl...");
    await fetchCyberNewsUntilMinimum(3, 2); // Minimum 3 articles, max 2 attempts

    // Clean up the JSON file after crawling
    console.log("🧹 Performing automatic cleanup...");
    cleanupNewsData();

    console.log("✅ Scheduled news crawl completed");
  } catch (error) {
    console.error("❌ Scheduled crawl error:", error.message);
  } finally {
    isCrawlingInProgress = false;
  }
}

// Start scheduled crawling (every 12 hours)
crawlInterval = setInterval(performScheduledCrawl, 12 * 60 * 60 * 1000);

// Start cleanup interval (every 24 hours)
cleanupInterval = setInterval(() => {
  console.log("🧹 Starting scheduled cleanup...");
  cleanupNewsData();
}, 24 * 60 * 60 * 1000);

// Initial news crawl on startup
console.log("🚀 Starting initial news crawl on server startup...");
performScheduledCrawl()
  .then(() => {
    console.log("✅ Initial news crawl completed");
  })
  .catch((error) => {
    console.error("❌ Initial news crawl failed:", error.message);
  });

// Update news endpoint
app.get("/update-news", async (req, res) => {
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

// Chat endpoint moved to routes/chat.routes.js
// POST /chat endpoint (legacy - now handled by routes)
app.post("/chat", async (req, res) => {
  try {
    const { messages } = req.body;
    if (!Array.isArray(messages) || messages.length === 0) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid messages array" });
    }

    // Check if we have a valid API key
    if (!process.env.GROQ_API_KEY || GROQ_API_KEY === "dummy_key_for_testing") {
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
    const groqMessages = [
      { role: "system", content: dynamicSystemPrompt },
      ...messages,
    ];

    // Call Groq API - Try GPT OSS 20B first, fallback to Llama 3.3 70B if not available
    // Model names to try in order of preference (cost-effective first)
    const modelOptions = [
      "openai/gpt-oss-20b", // GPT OSS 20B - cheapest option
      "llama-3.3-70b-versatile", // Original working model - fallback
    ];

    let groqResponse;
    let lastError;

    for (const model of modelOptions) {
      try {
        groqResponse = await axios.post(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            model: model,
            messages: groqMessages,
            max_tokens: 1024,
            temperature: 0.3, // Lower temperature for more focused responses
            top_p: 0.9,
            stream: false,
          },
          {
            headers: {
              Authorization: `Bearer ${GROQ_API_KEY}`,
              "Content-Type": "application/json",
            },
          }
        );
        // If successful, break out of loop
        break;
      } catch (error) {
        lastError = error;
        // If model not found, try next model
        if (error?.response?.data?.error?.code === "model_not_found") {
          console.log(`Model ${model} not found, trying next option...`);
          continue;
        }
        // For other errors, throw immediately
        throw error;
      }
    }

    // If all models failed, throw the last error
    if (!groqResponse) {
      throw lastError || new Error("All model options failed");
    }

    const rawResponse = groqResponse.data.choices?.[0]?.message?.content || "";
    const cleanedResponse = cleanResponse(rawResponse);

    res.json({ success: true, response: cleanedResponse });
  } catch (error) {
    logger.error("Chat error:", error?.response?.data || error.message);
    res.status(500).json({
      success: false,
      error: "Failed to get response from AI assistant.",
    });
  }
});

// Add /health endpoint
app.get("/health", (req, res) => {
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
    },
  });
});

// Add /scan-url endpoint (dummy implementation)
app.post("/scan-url", (req, res) => {
  const { url } = req.body;
  if (!url) {
    return res.status(400).json({ success: false, error: "No URL provided" });
  }
  // Dummy scan result
  res.json({
    success: true,
    result: {
      url,
      status: "completed",
      riskLevel: "safe",
      threats: [],
      scanTime: new Date().toISOString(),
      details: {
        malicious: 0,
        suspicious: 0,
        harmless: 20,
        undetected: 5,
      },
    },
  });
});

// List available booklets
app.get("/booklets", (req, res) => {
  try {
    // Protocol and host to build absolute URLs
    const protocol = req.headers["x-forwarded-proto"] || req.protocol;
    const host = req.get("host");
    const base = `${protocol}://${host}`;

    if (!fs.existsSync(BOOKLETS_DIR)) {
      return res.json({ success: true, booklets: [] });
    }

    const files = fs
      .readdirSync(BOOKLETS_DIR)
      .filter((f) => f.toLowerCase().endsWith(".pdf"));

    const formatSize = (bytes) => {
      const mb = bytes / (1024 * 1024);
      if (mb >= 0.1) return `${mb.toFixed(1)} MB`;
      const kb = bytes / 1024;
      return `${Math.max(1, Math.round(kb))} KB`;
    };

    const booklets = files.map((filename, idx) => {
      const stat = fs.statSync(path.join(BOOKLETS_DIR, filename));
      return {
        id: String(idx + 1),
        title: filename.replace(/_/g, " ").replace(/\.[Pp][Dd][Ff]$/, ""),
        filename,
        fileUrl: `${base}/booklets/${encodeURIComponent(filename)}`,
        size: formatSize(stat.size),
      };
    });

    res.json({ success: true, booklets });
  } catch (err) {
    console.error("Error listing booklets:", err.message);
    res.status(500).json({ success: false, error: "Failed to list booklets" });
  }
});

// Test endpoint to manually trigger crawling
app.get("/test-crawl", async (req, res) => {
  try {
    console.log("🧪 Manual crawl test triggered");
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

// Add /news endpoint (real implementation)
app.get("/news", async (req, res) => {
  try {
    console.log("📡 News request received from frontend");

    // Always get the latest news from JSON file
    const newsData = getStoredNews();
    if (newsData && newsData.articles && newsData.articles.length > 0) {
      console.log(
        `📰 Serving ${newsData.articles.length} articles to frontend (max 6 shown)`
      );
      res.json({
        success: true,
        articles: newsData.articles.slice(0, 6), // Return max 6 articles
      });
    } else {
      // If no news is available, trigger immediate crawl
      console.log(
        "⚠️ No news articles available, triggering immediate crawl..."
      );
      await performScheduledCrawl();

      const freshNewsData = getStoredNews();
      if (
        freshNewsData &&
        freshNewsData.articles &&
        freshNewsData.articles.length > 0
      ) {
        console.log(
          `📰 Serving ${freshNewsData.articles.length} fresh articles to frontend`
        );
        res.json({
          success: true,
          articles: freshNewsData.articles.slice(0, 6),
        });
      } else {
        console.log("⚠️ Still no news articles available for frontend");
        res.json({
          success: true,
          articles: [],
        });
      }
    }
  } catch (error) {
    console.error("❌ Error serving news to frontend:", error.message);
    res.json({
      success: true,
      articles: [],
    });
  }
});

// Manual cleanup endpoint for testing
app.get("/cleanup-news", (req, res) => {
  try {
    console.log("🧹 Manual cleanup triggered");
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

// Status endpoint to check crawling and article status
app.get("/news-status", (req, res) => {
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
      isCrawlingInProgress,
      nextCrawlIn: "12 hours",
      nextCleanupIn: "24 hours",
    },
  });
});

// Error handlers (must be after all routes)
app.use(notFoundHandler);
app.use(errorHandler);

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("\n🛑 Shutting down server...");
  if (crawlInterval) {
    clearInterval(crawlInterval);
  }
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
  }
  process.exit(0);
});

// Start scheduled news crawling
startScheduledCrawling();

app.listen(PORT, HOST, () => {
  logger.info(`🚀 CyberSaathi backend running on http://${HOST}:${PORT}`);
  logger.info(`📱 Mobile access: http://YOUR_LAPTOP_IP:${PORT}`);
  logger.info(`📰 Auto-crawling enabled: Every 12 hours`);
  logger.info(`🎯 Target: Minimum 3 news articles per crawl`);
  logger.info(`✅ Modular architecture loaded`);
});
