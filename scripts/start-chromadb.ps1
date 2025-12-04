# Start ChromaDB as a service using Docker (PowerShell)
# This script starts ChromaDB in a Docker container with persistent storage

Write-Host "🚀 Starting ChromaDB service..." -ForegroundColor Cyan

# Create data directory if it doesn't exist
$dataDir = Join-Path $PSScriptRoot "..\chroma_db_data"
if (-not (Test-Path $dataDir)) {
    New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
}

# Check if ChromaDB container already exists
$existing = docker ps -a --filter "name=chromadb" --format "{{.Names}}"
if ($existing -eq "chromadb") {
    Write-Host "⚠️  ChromaDB container already exists" -ForegroundColor Yellow
    $running = docker ps --filter "name=chromadb" --format "{{.Names}}"
    if ($running -eq "chromadb") {
        Write-Host "✅ ChromaDB is already running" -ForegroundColor Green
    } else {
        Write-Host "Starting existing container..." -ForegroundColor Yellow
        docker start chromadb
    }
} else {
    # Start ChromaDB container
    Write-Host "Creating and starting ChromaDB container..." -ForegroundColor Yellow
    docker run -d `
        --name chromadb `
        -p 8000:8000 `
        -v "${dataDir}:/chroma/chroma" `
        chromadb/chroma
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ ChromaDB started successfully!" -ForegroundColor Green
    } else {
        Write-Host "❌ Failed to start ChromaDB. Make sure Docker is running." -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "📊 ChromaDB Status:" -ForegroundColor Cyan
docker ps --filter "name=chromadb" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

Write-Host ""
Write-Host "🌐 ChromaDB API: http://localhost:8000" -ForegroundColor Green
Write-Host "📁 Data persisted in: $dataDir" -ForegroundColor Green
Write-Host ""
Write-Host "To stop: docker stop chromadb" -ForegroundColor Yellow
Write-Host "To remove: docker rm chromadb" -ForegroundColor Yellow

