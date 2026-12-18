# Push kode lokal ke project Apps Script TES milik Anda sendiri (bukan produksi).
# Persiapan sekali: salin .clasp.test.json.contoh menjadi .clasp.test.json lalu isi scriptId project tes.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (-not (Test-Path .clasp.test.json)) {
  Write-Error 'File .clasp.test.json belum ada. Salin dari .clasp.test.json.contoh lalu isi scriptId project tes.'
}
npx @google/clasp -P .clasp.test.json push --force
