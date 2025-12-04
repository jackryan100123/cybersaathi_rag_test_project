#!/usr/bin/env node

/**
 * Knowledge Base Ingestion Script
 * Run with: npm run ingest-knowledge
 * Options: --force (force reprocessing of all files)
 */

import { ingestKnowledgeBase, getIngestionStatus } from "../src/data/ingestion/knowledgeIngester.js";
import logger from "../src/utils/logger.js";

// Parse command line arguments
const args = process.argv.slice(2);
const force = args.includes("--force");

async function main() {
  try {
    console.log("📚 Cyber Saathi Knowledge Base Ingestion");
    console.log("========================================\n");

    // Show current status
    const status = getIngestionStatus();
    console.log("Current Status:");
    console.log(`  Total files: ${status.totalFiles}`);
    console.log(`  Processed files: ${status.processedFiles}`);
    if (status.lastIngestion) {
      console.log(`  Last ingestion: ${status.lastIngestion}`);
    }
    console.log("");

    // Run ingestion
    const results = await ingestKnowledgeBase({ force });

    // Display results
    console.log("\n📊 Ingestion Results:");
    console.log("====================");
    console.log(`✅ Processed: ${results.processed} files`);
    console.log(`⏭️  Skipped: ${results.skipped} files`);
    if (results.errors > 0) {
      console.log(`❌ Errors: ${results.errors} files`);
    }
    console.log(`📦 Total documents in vector store: ${results.vectorStoreStats?.documentCount || 0}`);

    if (results.errors > 0) {
      console.log("\n⚠️  Files with errors:");
      results.files
        .filter((f) => f.status === "error")
        .forEach((f) => {
          console.log(`   - ${f.file}: ${f.error}`);
        });
    }

    console.log("\n✅ Ingestion complete!");
    process.exit(0);
  } catch (error) {
    logger.error("Fatal error during ingestion:", error);
    console.error("\n❌ Ingestion failed:", error.message);
    process.exit(1);
  }
}

main();

