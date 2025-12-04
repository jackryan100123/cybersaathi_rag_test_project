# PowerShell script to clear Expo cache and restart
Write-Host "🧹 Clearing Expo cache..." -ForegroundColor Cyan

# Clear Expo cache
npx expo start --clear

Write-Host "`n✅ Cache cleared! The Expo server should restart automatically." -ForegroundColor Green
Write-Host "`n📱 Next steps:" -ForegroundColor Yellow
Write-Host "1. Press 'r' in the Expo terminal to reload the app" -ForegroundColor White
Write-Host "2. Or shake your device and select 'Reload'" -ForegroundColor White
Write-Host "3. Check the console for: '🔧 API Configuration:' to verify the correct API URL" -ForegroundColor White

