#!/usr/bin/env node

/**
 * Test script to verify chat endpoints and RAG functionality
 */

import axios from "axios";

const BASE_URL = process.env.BASE_URL || "http://localhost:5000";

const colors = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

function log(message, color = "reset") {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function testHealth() {
  log("\n📊 Testing Health Endpoint...", "cyan");
  try {
    // Try /api/health first, then /health
    let response;
    try {
      response = await axios.get(`${BASE_URL}/api/health`);
    } catch (e) {
      response = await axios.get(`${BASE_URL}/health`);
    }
    log("✅ Health check passed", "green");
    console.log("Response:", JSON.stringify(response.data, null, 2));
    return true;
  } catch (error) {
    log(`❌ Health check failed: ${error.message}`, "red");
    if (error.code === 'ECONNREFUSED') {
      log("   Server is not running. Start with: npm start", "yellow");
    }
    return false;
  }
}

async function testDetailedHealth() {
  log("\n📊 Testing Detailed Health Endpoint...", "cyan");
  try {
    // Try /api/health/detailed first, then /health/detailed
    let response;
    try {
      response = await axios.get(`${BASE_URL}/api/health/detailed`);
    } catch (e) {
      response = await axios.get(`${BASE_URL}/health/detailed`);
    }
    log("✅ Detailed health check passed", "green");
    console.log("Services:", JSON.stringify(response.data.services, null, 2));
    return true;
  } catch (error) {
    log(`❌ Detailed health check failed: ${error.message}`, "red");
    return false;
  }
}

async function testChat(message = "What is cyber fraud?") {
  log("\n💬 Testing Regular Chat Endpoint...", "cyan");
  try {
    // Try /api/chat first, then /chat
    let response;
    try {
      response = await axios.post(
        `${BASE_URL}/api/chat`,
        {
          messages: [
            { role: "user", content: message },
          ],
        },
        {
          headers: { "Content-Type": "application/json" },
          timeout: 30000,
        }
      );
    } catch (e) {
      response = await axios.post(
        `${BASE_URL}/chat`,
        {
          messages: [
            { role: "user", content: message },
          ],
        },
        {
          headers: { "Content-Type": "application/json" },
          timeout: 30000,
        }
      );
    }

    if (response.data.success) {
      log("✅ Chat endpoint working", "green");
      log(`Response: ${response.data.response.substring(0, 200)}...`, "blue");
      return true;
    } else {
      log("❌ Chat endpoint returned error", "red");
      console.log(response.data);
      return false;
    }
  } catch (error) {
    log(`❌ Chat endpoint failed: ${error.message}`, "red");
    if (error.response) {
      console.log("Error response:", error.response.data);
    }
    return false;
  }
}

async function testChatV2(message = "What is cyber fraud?") {
  log("\n🔍 Testing RAG-Powered Chat Endpoint...", "cyan");
  try {
    // Try /api/chat_v2 first, then /chat_v2
    let response;
    try {
      response = await axios.post(
        `${BASE_URL}/api/chat_v2`,
        {
          messages: [
            { role: "user", content: message },
          ],
        },
        {
          headers: { "Content-Type": "application/json" },
          timeout: 30000,
        }
      );
    } catch (e) {
      response = await axios.post(
        `${BASE_URL}/chat_v2`,
        {
          messages: [
            { role: "user", content: message },
          ],
        },
        {
          headers: { "Content-Type": "application/json" },
          timeout: 30000,
        }
      );
    }

    if (response.data.success) {
      log("✅ RAG chat endpoint working", "green");
      log(`Response: ${response.data.response.substring(0, 200)}...`, "blue");
      
      if (response.data.sources) {
        log(`\n📚 Sources found: ${response.data.sources.length}`, "yellow");
        response.data.sources.forEach((source, i) => {
          log(`  ${i + 1}. ${source.source} (similarity: ${source.similarity?.toFixed(2) || "N/A"})`, "yellow");
        });
      }
      
      if (response.data.language) {
        log(`\n🌐 Detected language: ${response.data.language}`, "yellow");
      }
      
      if (response.data.usedLlmMode) {
        log(`🤖 LLM Mode: ${response.data.usedLlmMode}`, "yellow");
      }
      
      return true;
    } else {
      log("❌ RAG chat endpoint returned error", "red");
      console.log(response.data);
      return false;
    }
  } catch (error) {
    log(`❌ RAG chat endpoint failed: ${error.message}`, "red");
    if (error.response) {
      console.log("Error response:", error.response.data);
    }
    return false;
  }
}

async function testKnowledgeBaseQuery() {
  log("\n📖 Testing Knowledge Base Query (RAG)...", "cyan");
  const queries = [
    "What is digital arrest?",
    "How to report cybercrime?",
    "What are the contact details for Chandigarh Police?",
  ];

  for (const query of queries) {
    log(`\n  Query: "${query}"`, "blue");
    try {
      // Try /api/chat_v2 first, then /chat_v2
      let response;
      try {
        response = await axios.post(
          `${BASE_URL}/api/chat_v2`,
          {
            messages: [{ role: "user", content: query }],
          },
          {
            headers: { "Content-Type": "application/json" },
            timeout: 30000,
          }
        );
      } catch (e) {
        response = await axios.post(
          `${BASE_URL}/chat_v2`,
          {
            messages: [{ role: "user", content: query }],
          },
          {
            headers: { "Content-Type": "application/json" },
            timeout: 30000,
          }
        );
      }

      if (response.data.success && response.data.sources) {
        log(`  ✅ Found ${response.data.sources.length} relevant sources`, "green");
      } else {
        log(`  ⚠️  No sources found (RAG may not be enabled)`, "yellow");
      }
    } catch (error) {
      log(`  ❌ Query failed: ${error.message}`, "red");
    }
  }
}

async function main() {
  log("🧪 Cyber Saathi Backend - Endpoint Testing", "cyan");
  log("=".repeat(50), "cyan");

  // Test health
  const healthOk = await testHealth();
  if (!healthOk) {
    log("\n❌ Server is not running. Please start the server first:", "red");
    log("   npm start", "yellow");
    process.exit(1);
  }

  // Test detailed health
  await testDetailedHealth();

  // Test regular chat
  await testChat();

  // Test RAG chat
  await testChatV2();

  // Test knowledge base queries
  await testKnowledgeBaseQuery();

  log("\n" + "=".repeat(50), "cyan");
  log("✅ Testing Complete!", "green");
  log("\nNote: If RAG is not working, check:", "yellow");
  log("  1. USE_RAG=true in .env file", "yellow");
  log("  2. Knowledge base ingested: npm run ingest-knowledge", "yellow");
  log("  3. Vector store has documents", "yellow");
}

main().catch((error) => {
  log(`\n❌ Test script error: ${error.message}`, "red");
  process.exit(1);
});
