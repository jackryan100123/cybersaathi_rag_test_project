import express from "express";
import { handleChat, handleChatV2 } from "../controllers/chat.controller.js";
import { validateChatRequest } from "../middleware/validator.js";
import { chatRateLimiter } from "../middleware/rateLimiter.js";
import { config } from "../config/env.js";

const router = express.Router();

/**
 * Chat Routes
 */

// Apply rate limiting if enabled
const rateLimitMiddleware = config.features.enableRateLimiting
  ? chatRateLimiter
  : (req, res, next) => next();

// POST /chat - Main chat endpoint (backward compatible)
router.post("/chat", rateLimitMiddleware, validateChatRequest, handleChat);

// POST /chat_v2 - RAG-powered chat endpoint
router.post("/chat_v2", rateLimitMiddleware, validateChatRequest, handleChatV2);

export default router;

