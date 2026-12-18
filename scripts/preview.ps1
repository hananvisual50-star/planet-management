# Jalankan preview lokal (tanpa deploy). Buka http://127.0.0.1:5173
Set-Location (Split-Path $PSScriptRoot -Parent)
node preview/server.js
