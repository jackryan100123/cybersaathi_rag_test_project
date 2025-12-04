#!/usr/bin/env node

/**
 * Test script specifically for /api/chat_v2 endpoint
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
  magenta: "\x1b[35m",
};

function log(message, color = "reset") {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function testChatV2(message = "What is cyber fraud?") {
  log("\n🔍 Testing /api/chat_v2 Endpoint", "cyan");
  log("=".repeat(60), "cyan");

  const endpoints = ["/chat_v2", "/api/chat_v2"];

  for (const endpoint of endpoints) {
    log(`\n📡 Trying endpoint: ${endpoint}`, "magenta");
    try {
      const startTime = Date.now();
      const response = await axios.post(
        `${BASE_URL}${endpoint}`,
        {
          messages: [{ role: "user", content: message }],
        },
        {
          headers: { "Content-Type": "application/json" },
          timeout: 60000, // 60 seconds timeout for RAG
        }
      );
      const duration = Date.now() - startTime;

      log(`\n✅ Request successful (${duration}ms)`, "green");
      log("\n📋 Response Structure:", "blue");
      console.log(JSON.stringify(response.data, null, 2));

      // Detailed analysis
      if (response.data.success) {
        log("\n✅ Response Status: SUCCESS", "green");

        if (response.data.response) {
          log(
            `\n💬 Response Length: ${response.data.response.length} characters`,
            "yellow"
          );
          log(
            `Response Preview: ${response.data.response.substring(0, 300)}...`,
            "blue"
          );
        } else {
          log("\n⚠️  No response content found", "yellow");
        }

        if (response.data.sources && Array.isArray(response.data.sources)) {
          log(`\n📚 Sources Found: ${response.data.sources.length}`, "yellow");
          response.data.sources.forEach((source, i) => {
            log(`  ${i + 1}. ${source.source || "Unknown"}`, "yellow");
            if (source.similarity !== undefined) {
              log(`     Similarity: ${source.similarity.toFixed(3)}`, "yellow");
            }
            if (source.title) {
              log(`     Title: ${source.title}`, "yellow");
            }
          });
        } else {
          log(
            "\n⚠️  No sources returned (RAG may not be enabled or no matches found)",
            "yellow"
          );
        }

        if (response.data.language) {
          log(`\n🌐 Detected Language: ${response.data.language}`, "yellow");
        }

        if (response.data.usedLlmMode) {
          log(`\n🤖 LLM Mode Used: ${response.data.usedLlmMode}`, "yellow");
        }

        if (response.data.metadata) {
          log(`\n📊 Metadata:`, "yellow");
          console.log(JSON.stringify(response.data.metadata, null, 2));
        }

        return { success: true, endpoint, response: response.data };
      } else {
        log("\n❌ Response Status: FAILED", "red");
        console.log("Error:", response.data);
        return { success: false, endpoint, error: response.data };
      }
    } catch (error) {
      log(`\n❌ Request failed: ${error.message}`, "red");

      if (error.code === "ECONNREFUSED") {
        log("   Server is not running. Start with: npm start", "yellow");
      } else if (error.response) {
        log(`   Status: ${error.response.status}`, "red");
        log(`   Error: ${JSON.stringify(error.response.data, null, 2)}`, "red");
      } else if (error.request) {
        log("   No response received from server", "red");
      }

      return { success: false, endpoint, error: error.message };
    }
  }

  return null;
}

async function testMultipleQueries() {
  log("\n\n🧪 Testing Multiple Queries", "cyan");
  log("=".repeat(60), "cyan");

  const queries = [
    "What is phishing?",
    "How to report cybercrime?",
    "What is digital arrest?",
  ];

  for (const query of queries) {
    log(`\n\n📝 Query: "${query}"`, "magenta");
    await testChatV2(query);
    // Wait a bit between queries
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

async function checkConfiguration() {
  log("\n\n⚙️  Configuration Check", "cyan");
  log("=".repeat(60), "cyan");

  try {
    const healthResponse = await axios.get(`${BASE_URL}/health`);
    log("✅ Server is running", "green");

    if (healthResponse.data.services) {
      log("\n📊 Services Status:", "blue");
      console.log(JSON.stringify(healthResponse.data.services, null, 2));
    }
  } catch (error) {
    log("❌ Cannot connect to server", "red");
    log("   Make sure the server is running: npm start", "yellow");
    return false;
  }

  return true;
}

async function main() {
  log("\n🧪 Cyber Saathi - chat_v2 Endpoint Test", "cyan");
  log("=".repeat(60), "cyan");

  // Check if server is running
  const serverOk = await checkConfiguration();
  if (!serverOk) {
    process.exit(1);
  }

  // Test single query
  await testChatV2("What is cyber fraud?");

  // Test multiple queries
  await testMultipleQueries();

  log("\n\n" + "=".repeat(60), "cyan");
  log("✅ Testing Complete!", "green");
  log("\n💡 Notes:", "yellow");
  log("  - If RAG is not working, check USE_RAG=true in .env", "yellow");
  log(
    "  - Make sure knowledge base is ingested: npm run ingest-knowledge",
    "yellow"
  );
  log("  - Check vector store configuration (ChromaDB or memory)", "yellow");
}

main().catch((error) => {
  log(`\n❌ Test script error: ${error.message}`, "red");
  console.error(error);
  process.exit(1);
});
