$ErrorActionPreference = "Stop"
Write-Host "[import-database] Importing verified Bengaluru GIS datasets into PostgreSQL..." -ForegroundColor Cyan
npx prisma generate
node scripts/import-database.mjs
