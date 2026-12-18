# Setup otomatis untuk anggota tim baru. Aman dijalankan berulang kali.
# Memeriksa git, Node.js, clasp, login clasp, identitas git; lalu menarik kode terbaru.
# Keluaran berisi baris "STATUS: ..." yang dibaca Claude untuk tahu apa yang masih perlu dilakukan.
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path $PSScriptRoot -Parent)
$perlu = @()
function Ada($n) { [bool](Get-Command $n -ErrorAction SilentlyContinue) }
function Pasang($nama, $idWinget, $url) {
  if (Ada $nama) { Write-Host "STATUS: $nama OK"; return }
  Write-Host "STATUS: $nama BELUM ADA. Pasang dari $url (atau: winget install $idWinget). Lalu buka ulang terminal dan jalankan skrip ini lagi."
  $script:perlu += "pasang $nama"
}
Pasang 'git' 'Git.Git' 'https://git-scm.com/download/win'
Pasang 'node' 'OpenJS.NodeJS.LTS' 'https://nodejs.org'

if ((Ada git) -and (Ada node)) {
  # Identitas git (dipakai untuk commit)
  $nama = git config user.name; $surel = git config user.email
  if (-not $nama -or -not $surel) { Write-Host 'STATUS: identitas git KOSONG (perlu git config user.name / user.email)'; $perlu += 'atur identitas git' }
  else { Write-Host "STATUS: identitas git OK ($nama)" }

  # Kode terbaru
  $cabang = git rev-parse --abbrev-ref HEAD
  $kotor = git status --porcelain
  if ($cabang -eq 'main' -and -not $kotor) { git pull --ff-only 2>&1 | Out-Null; Write-Host 'STATUS: kode main sudah terbaru' }
  else { Write-Host "STATUS: di branch '$cabang', pull dilewati (ada perubahan lokal atau bukan main)" }

  # clasp (hanya perlu untuk uji di Google asli; preview lokal tidak butuh)
  $v = npx --yes @google/clasp --version 2>$null
  if ($v) { Write-Host "STATUS: clasp OK ($v)" } else { Write-Host 'STATUS: clasp tidak bisa dijalankan'; $perlu += 'periksa koneksi internet/npm' }
  $user = npx --yes @google/clasp show-authorized-user 2>$null | Out-String
  if ($user -match '@') { Write-Host ('STATUS: clasp login OK: ' + $user.Trim().Split("`n")[0]) }
  else { Write-Host 'STATUS: clasp BELUM login (opsional; jalankan: npx @google/clasp login)' }

  # Cek sintaks cepat
  $bagus = $true
  Get-ChildItem *.gs | ForEach-Object {
    $t = Join-Path $env:TEMP ('cek-' + $_.BaseName + '.js'); Copy-Item $_.FullName $t -Force
    node --check $t 2>$null; if ($LASTEXITCODE -ne 0) { $bagus = $false; Write-Host ('STATUS: sintaks GAGAL di ' + $_.Name) }
  }
  if ($bagus) { Write-Host 'STATUS: sintaks semua .gs OK' }
}

if ($perlu.Count -eq 0) { Write-Host 'STATUS: SIAP. Jalankan preview: node preview/server.js' }
else { Write-Host ('STATUS: BUTUH TINDAKAN -> ' + ($perlu -join '; ')) }
