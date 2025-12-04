# Stop ChromaDB service

Write-Host "🛑 Stopping ChromaDB service..." -ForegroundColor Yellow

docker stop chromadb

if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ ChromaDB stopped" -ForegroundColor Green
} else {
    Write-Host "⚠️  ChromaDB container not found or already stopped" -ForegroundColor Yellow
}

