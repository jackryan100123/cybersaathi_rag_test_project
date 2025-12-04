#!/bin/bash

# Start ChromaDB as a service using Docker
# This script starts ChromaDB in a Docker container with persistent storage

echo "🚀 Starting ChromaDB service..."

# Create data directory if it doesn't exist
mkdir -p ./chroma_db_data

# Start ChromaDB container
docker run -d \
  --name chromadb \
  -p 8000:8000 \
  -v "$(pwd)/chroma_db_data:/chroma/chroma" \
  chromadb/chroma

echo "✅ ChromaDB started on http://localhost:8000"
echo "📁 Data persisted in ./chroma_db_data"
echo ""
echo "To stop: docker stop chromadb"
echo "To remove: docker rm chromadb"

