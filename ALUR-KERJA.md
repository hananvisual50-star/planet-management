# Alur Kerja Tim (GitHub + clasp)

Prinsip: **GitHub = sumber kebenaran.** Apps Script hanya hasil deploy. Jangan edit kode di editor web Apps Script.

```
branch kamu  ->  Pull Request  ->  (cek sintaks otomatis)  ->  merge ke main  ->  (deploy otomatis ke produksi)
```

## Setup sekali (pemilik project)

1. Buat repo **privat** di GitHub, lalu:
   `git remote add origin <url-repo>` dan `git push -u origin main`.
2. Undang teman: repo **Settings -> Collaborators**.
3. Aktifkan deploy otomatis:
   1. Pastikan Apps Script API aktif: https://script.google.com/home/usersettings
   2. `npx @google/clasp login` (akun pemilik project), lalu buka isi file `C:\Users\<nama>\.clasprc.json`.
   3. GitHub repo -> **Settings -> Secrets and variables -> Actions -> New repository secret**.
      Nama: `CLASPRC_JSON`, isi: seluruh isi file tadi.
   4. (Agar web dan PWA ikut terbarui otomatis; PWA juga butuh Settings -> Pages -> Source: GitHub Actions) tab **Variables** -> `DEPLOYMENT_ID` = ID deployment
      (Apps Script -> Deploy -> Kelola deployment -> ID deployment).
4. Proteksi `main`: **Settings -> Branches -> Add rule** untuk `main`: wajib Pull Request, wajib status "Cek kode" lolos.

> PERINGATAN: `CLASPRC_JSON` memberi akses ke akun Google itu (termasuk Drive) bagi siapa pun yang bisa mengubah workflow. Hanya beri akses tulis ke orang tepercaya, dan ideal pakai akun Google khusus untuk deploy. Jika bocor: cabut di https://myaccount.google.com/permissions lalu login ulang dan ganti secret.

## Setup sekali (tiap anggota tim)

1. Terima undangan **Editor** pada project Apps Script (jika ingin push ke project tes bersama) atau buat project Apps Script tes sendiri.
2. Aktifkan Apps Script API di akun sendiri (link di atas), lalu `npx @google/clasp login`.
3. `git clone <url-repo>`.
4. Salin `.clasp.test.json.contoh` menjadi `.clasp.test.json`, isi `scriptId` project **tes** milik sendiri. File ini tidak masuk git.
5. Di project tes, jalankan `setupOtomatis` lalu `buatAdminPertama` (data tes terpisah dari produksi).

## Preview lokal (tanpa deploy)

```powershell
./scripts/preview.ps1        # atau: node preview/server.js
```
Buka http://127.0.0.1:5173, login `admin` / `tes12345` (juga `orkes`, `vl`, `crew`).
Hanya butuh Node.js. Kode `.gs` asli dijalankan dengan Sheets/Drive tiruan; edit `.html` cukup refresh, edit `.gs` dimuat ulang otomatis (data contoh di-reset).
Batas: PDF di preview hanyalah salinan HTML, dan kuota/kecepatan Google tidak ikut teruji. Uji akhir lewat project TES (`./scripts/kirim-tes.ps1`).

## Kerja harian

```powershell
git checkout main
git pull
git checkout -b fitur-nama-singkat
# ... edit kode ...
./scripts/preview.ps1            # coba di preview lokal (tanpa deploy)
./scripts/kirim-tes.ps1          # (opsional) kirim ke project TES, coba di Google asli
git add -A
git commit -m "feat: deskripsi singkat"
git push -u origin fitur-nama-singkat
```

Lalu buka Pull Request di GitHub. Setelah "Cek kode" hijau dan ditinjau, **merge**. Workflow `Deploy ke Apps Script` otomatis mendorong `main` ke produksi.

## Aturan

- Satu fitur = satu branch. Jangan push langsung ke `main`.
- Jangan commit `.clasprc.json` atau `.clasp.test.json` (sudah di `.gitignore`).
- Jangan jalankan `clasp push` ke project produksi dari laptop; biarkan GitHub yang melakukannya.
- Tidak sengaja edit di editor web? Jalankan `./scripts/ambil-tes.ps1` (atau `clasp pull`), lalu commit.
- Perubahan skema Sheet (kolom baru di `SCHEMA`): tab lama tidak otomatis berubah. Tambahkan kolom di akhir tab produksi secara manual, atau tulis migrasi, sebelum merge.
- Deploy web app mengubah kode, bukan data. Data di Sheet produksi tidak tersentuh push.

## Pemecahan masalah

- `The caller does not have permission` -> akun clasp bukan Editor project, atau Apps Script API belum aktif di akun itu.
- Workflow gagal "Secret CLASPRC_JSON belum diisi" -> ulangi langkah setup nomor 3.
- Workflow gagal login/invalid_grant -> token kedaluwarsa atau dicabut; `clasp login` ulang dan perbarui secret.
- URL web app tidak berubah setelah merge -> isi variabel `DEPLOYMENT_ID`, atau buat versi baru manual di Deploy -> Kelola deployment.
