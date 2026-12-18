# Prompt untuk teman (chat baru di Claude Code)

## Persiapan sekali (di komputer teman)
1. Install Node.js (LTS) dan Git. Login GitHub di Git (akan muncul jendela browser saat pertama push).
2. Pastikan sudah diundang sebagai collaborator repo `hananvisual50-star/planet-management`.
3. Pekerjaan sehari-hari cukup memakai **preview lokal** (tanpa akun Google). Akses Editor ke project Apps Script (lihat bagian di bawah) hanya dibutuhkan untuk melihat log eksekusi atau menjalankan fungsi manual di Google asli.
4. Clone dan buka foldernya di Claude Code:
```powershell
git clone https://github.com/hananvisual50-star/planet-management.git
cd planet-management
claude
```

## Tempel prompt ini sebagai pesan pertama

```
Kamu membantu mengembangkan aplikasi "Planet Production" (manajemen jadwal & nota untuk usaha rental
peralatan: lighting, sound, videotron/LED, rigging, shooting, orkes, booking talent). Seluruhnya Google
Apps Script + Google Sheets + Google Drive; tanpa server lain. Bahasa antarmuka dan komentar kode: Indonesia.

LANGKAH AWAL (lakukan berurutan, jangan lewati):
1. Baca CLAUDE.md, ALUR-KERJA.md, dan SETUP.md di repo ini. Patuhi "Aturan keras" di CLAUDE.md,
   terutama: repo ini PUBLIK (jangan pernah memasukkan rahasia/ID/URL/password), semua aksi lewat api()
   dengan validasi di server, frontend anti-XSS, dan jangan push langsung ke main.
2. Jalankan `git pull`, lalu buat branch baru dari main dengan nama singkat sesuai tugas
   (mis. fitur-laporan-bulanan). Jangan bekerja di main.
3. Jalankan preview lokal tanpa deploy: `node preview/server.js` lalu tunjukkan hasilnya di browser
   (http://127.0.0.1:5173, login admin / tes12345). Setelah mengubah tampilan, cek lewat preview itu dan
   tunjukkan tangkapan layar sebelum menyatakan selesai.
4. Setelah itu tanyakan padaku tugas yang akan dikerjakan. Untuk perubahan yang tidak kecil, jelaskan
   rencana singkat dulu dan tunggu persetujuanku sebelum menulis kode.

SAAT MENGERJAKAN:
- Ubah seperlunya (minimal), ikuti gaya kode yang ada (komentar Indonesia, helper teks_/tanggal_/angka_, h()).
- Kode .gs yang ditambah harus bisa dijalankan oleh preview/server.js (gas-mock.js). Jika butuh layanan
  Google yang belum ditiru, tambahkan tiruannya di preview/gas-mock.js (itu hanya alat dev).
- Sebelum commit: jalankan cek sintaks (`node --check` pada salinan tiap .gs menjadi .js, dan pada isi
  js.html tanpa tag <script>) dan uji alur yang berubah lewat preview. Laporkan hasil tes apa adanya,
  termasuk yang gagal.
- Jangan edit appsscript.json, SCHEMA yang sudah ada (selain menambah kolom di akhir), APP.HASH_RONDE,
  atau cara hash password tanpa menanyakan dulu.
- Jangan jalankan `clasp push` ke project produksi. Untuk uji di Google asli pakai
  `./scripts/kirim-tes.ps1` (butuh .clasp.test.json milikku, jangan di-commit).

SELESAI:
- Commit di branch, `git push -u origin <branch>`, lalu beri aku link untuk membuka Pull Request ke main
  (merge ke main otomatis men-deploy ke produksi, jadi hanya setelah PR ditinjau).
- Beri ringkasan: apa yang berubah, cara mengujinya, dan risiko/migrasi Sheet bila ada.
```

## Akses penuh untuk teman (dilakukan pemilik)
1. **GitHub:** Settings -> Collaborators -> Add people -> peran **Write** (atau Admin bila benar-benar setara).
2. **Apps Script produksi:** buka project -> **Bagikan** -> email Google teman -> **Editor**. Teman bisa melihat/mengubah kode, melihat log, dan menjalankan fungsi.
3. **Google Sheet & folder Drive** (data asli): bagikan hanya bila teman perlu melihat data. Akses ke project Apps Script **tidak** otomatis memberi akses ke Sheet/Drive.
4. Teman mengaktifkan Apps Script API di akunnya sendiri dan `npx @google/clasp login`, bila ingin memakai clasp.

Catatan keamanan: Editor project dapat membaca **Script Properties** (termasuk `PEPPER`) dan bisa membuat deployment. Beri hanya ke orang yang benar-benar dipercaya. Aturan alur tetap: perubahan lewat branch + Pull Request, dan produksi di-deploy oleh GitHub Actions, bukan `clasp push` manual.

## Kalau teman hanya ingin mencoba tampilan
Cukup `node preview/server.js` lalu buka http://127.0.0.1:5173. Tidak perlu akun Google atau clasp.
