$ErrorActionPreference = "Stop"
Write-Host "[export-database] Creating PostgreSQL + Bengaluru GIS backup..." -ForegroundColor Cyan
node scripts/export-database.mjs
