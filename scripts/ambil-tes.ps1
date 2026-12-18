# Tarik kode dari project Apps Script TES ke folder ini (jika Anda sempat edit di editor web).
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
npx @google/clasp -P .clasp.test.json pull
