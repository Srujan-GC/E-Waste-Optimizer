$ErrorActionPreference = "Stop"
Write-Host "[verify-migration] Verifying PostgreSQL tables, counts, and foreign keys..." -ForegroundColor Cyan
node scripts/verify-migration.mjs
