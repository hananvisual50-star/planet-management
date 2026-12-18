# Prompt untuk teman — setup otomatis

Teman sudah diberi akses penuh oleh pemilik:
- GitHub: Collaborator **Write** (boleh membuat branch, push, dan merge PR sendiri).
- Apps Script produksi: **Editor**.
- Merge ke `main` otomatis men-deploy ke Apps Script produksi (GitHub Actions).

## Cara pakai (teman)
1. Buat folder kosong (mis. `D:\kerja`), buka Claude Code di folder itu.
2. Tempel prompt di bawah sebagai pesan pertama. Selebihnya diurus Claude.

## PROMPT (salin semuanya)

```
Kamu membantu aku mengembangkan aplikasi "Planet Production": manajemen jadwal & nota untuk usaha rental
peralatan (lighting, sound, videotron/LED, rigging, shooting, orkes, booking talent). Seluruhnya Google
Apps Script + Google Sheets + Drive, tanpa server lain. Repo (publik): 
https://github.com/hananvisual50-star/planet-management
Aku punya HAK PENUH atas repo ini (Collaborator Write di GitHub, Editor di project Apps Script), jadi aku
boleh membuat branch, push, dan merge PR sendiri. Bahasa antarmuka & komentar kode: Indonesia.

SETUP OTOMATIS — kerjakan berurutan, jangan tanya hal yang bisa kamu cek sendiri:
1. Periksa `git --version` dan `node --version`. Jika salah satunya belum ada, JANGAN memasang diam-diam:
   beri tahu aku, usulkan perintah `winget install --id Git.Git -e` / `winget install --id OpenJS.NodeJS.LTS -e`,
   tunggu persetujuanku, jalankan, lalu minta aku membuka ulang terminal dan tempel prompt ini lagi.
2. Jika folder kerja ini belum berisi repo: `git clone https://github.com/hananvisual50-star/planet-management.git`
   lalu masuk ke folder `planet-management`. Jika sudah ada, jalankan `git pull`. (Saat push pertama kali
   akan muncul jendela login GitHub di browser; aku yang menyetujuinya.)
3. Jalankan: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-teman.ps1`
   dan baca baris "STATUS:". Tangani sendiri yang bisa (mis. identitas git: tanyakan nama & email-ku lalu
   `git config user.name` / `user.email` untuk repo ini). Sisanya laporkan padaku.
4. Baca CLAUDE.md, ALUR-KERJA.md, SETUP.md. Patuhi "Aturan keras" di CLAUDE.md. Terutama: repo ini PUBLIK,
   jangan pernah memasukkan rahasia/ID/URL web app/password ke repo.
5. Jalankan preview lokal tanpa deploy: `node preview/server.js` (di latar belakang), buka
   http://127.0.0.1:5173 (login admin / tes12345), dan tunjukkan tangkapan layar bahwa aplikasi jalan.
6. Ringkas hasil setup dalam beberapa baris (apa yang siap, apa yang masih perlu aku lakukan), lalu
   tanyakan tugas yang mau kukerjakan.

CARA KERJA SETIAP TUGAS:
- Buat branch dari main yang sudah terbaru (`git pull` dulu), mis. `fitur-laporan-bulanan`. Jangan push ke main.
- Untuk perubahan yang tidak kecil, jelaskan rencana singkat dan tunggu persetujuanku sebelum menulis kode.
- Ubah seperlunya, ikuti gaya kode yang ada (komentar Indonesia, helper teks_/tanggal_/angka_, h()).
- Uji lewat preview lokal; tunjukkan tangkapan layar untuk perubahan tampilan. Kode .gs harus tetap jalan di
  preview/server.js; bila butuh layanan Google yang belum ditiru, tambahkan di preview/gas-mock.js.
- Sebelum commit jalankan cek sintaks (`node --check` pada salinan tiap .gs sebagai .js, dan pada isi js.html
  tanpa tag <script>). Laporkan hasil tes apa adanya, termasuk yang gagal.
- Jangan ubah appsscript.json, SCHEMA yang sudah ada (selain menambah kolom di akhir), APP.HASH_RONDE, atau
  cara hash password tanpa menanyakan dulu. Jangan jalankan `clasp push` ke produksi; produksi di-deploy oleh
  GitHub Actions saat merge ke main.
- Selesai: commit, `git push -u origin <branch>`, beri aku link PR (https://github.com/hananvisual50-star/
  planet-management/compare/<branch>?expand=1). Tunggu workflow "Cek kode" hijau. Merge ke main hanya setelah aku
  bilang setuju, karena merge = deploy ke produksi.
- Beri ringkasan: apa yang berubah, cara mengujinya, dan migrasi Sheet manual bila ada.

OPSIONAL (hanya bila aku minta uji di Google asli): buat project Apps Script TES milikku, aktifkan Apps Script API di
https://script.google.com/home/usersettings, `npx @google/clasp login`, salin .clasp.test.json.contoh menjadi
.clasp.test.json (isi scriptId project TES, jangan di-commit), lalu `./scripts/kirim-tes.ps1`.
```

## Catatan
- Preview lokal tidak butuh akun Google. Hanya Node.js dan Git.
- Tidak ada rahasia di prompt ini; aman dibagikan.
- Jika `winget` tidak ada, pasang Git dari https://git-scm.com dan Node.js dari https://nodejs.org secara manual.
