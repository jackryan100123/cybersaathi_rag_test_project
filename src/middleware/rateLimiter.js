import rateLimit from "express-rate-limit";
import { config } from "../config/env.js";
import logger from "../utils/logger.js";

/**
 * Rate Limiting Middleware
 * Protects endpoints from abuse
 */

// Create rate limiter for chat endpoint
export const chatRateLimiter = rateLimit({
  windowMs: config.features.rateLimit.windowMs, // 15 minutes default
  max: config.features.rateLimit.maxRequests, // 100 requests per window
  message: {
    success: false,
    error: "Too many requests from this IP, please try again later.",
  },
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  handler: (req, res) => {
    logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
    res.status(429).json({
      success: false,
      error: "Too many requests from this IP, please try again later.",
    });
  },
});

// Create rate limiter for news endpoint
export const newsRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50, // 50 requests per window
  message: {
    success: false,
    error: "Too many news requests, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export default {
  chatRateLimiter,
  newsRateLimiter,
};

