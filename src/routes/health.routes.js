import express from "express";
import { getHealth, getDetailedHealth } from "../controllers/health.controller.js";

const router = express.Router();

/**
 * Health Routes
 */

// GET /health - Basic health check
router.get("/health", getHealth);

// GET /health/detailed - Detailed health check
router.get("/health/detailed", getDetailedHealth);

export default router;

