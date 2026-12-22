# Planet Production — konteks proyek untuk Claude Code

Aplikasi web manajemen jadwal & nota untuk usaha rental peralatan (lighting, sound, videotron/LED, rigging, shooting, orkes, booking talent).
**100% Google Apps Script** (tanpa server lain, tanpa Node di produksi). Bahasa antarmuka & komentar kode: **Indonesia**.

## Struktur
- `Config.gs` konstanta, `SCHEMA` tab Sheets, `JENIS` jadwal, `prop_()` pembaca Script Properties
- `Data.gs` baca/tulis Sheets, `denganKunci`, `catatLog`, `setupAwal`, `setupOtomatis`
- `Auth.gs` hash password, login/sesi, kelola akun, `buatAdminPertama`
- `Jadwal.gs` validasi input, izin, kalender, cek bentrok, daftar alat
- `Nota.gs` nomor nota PP/YYYY/MM/0001, nota HTML/PDF, foto nota (Drive)
- `Backup.gs` backup harian, `Main.gs` `doGet` + dispatcher `api(aksi, token, payload)`
- `index.html`, `css.html`, `js.html` frontend (di-include lewat template HtmlService)
- `logo.html` logo utama + vendor (base64 WebP, `window.LOGO`), `Logo.gs` logo PNG untuk nota. Gambar sumber di `aset/logo/`. Logo vendor wajib di latar gelap (sebagian berwarna putih).
- `preview/` server preview lokal (BUKAN bagian aplikasi; tidak ikut di-push ke Apps Script)

## Cara menjalankan preview (tanpa deploy)
```
node preview/server.js        # lalu buka http://127.0.0.1:5173
```
Login tes (password `tes12345`): `admin`, `orkes`, `vl`, `crew`. Menjalankan kode `.gs` ASLI dengan Sheets/Drive tiruan di memori.
Edit `.html` -> refresh browser. Edit `.gs` -> dimuat ulang otomatis (data contoh & sesi di-reset).
Batas preview: "PDF" hanya salinan HTML; tidak menguji kuota/kecepatan/izin Google asli. Untuk uji akhir pakai project Apps Script TES (`scripts/kirim-tes.ps1`).

## Aturan keras (jangan dilanggar)
1. **Rahasia tidak boleh masuk repo** (repo PUBLIK): `SPREADSHEET_ID`, `NOTA_FOLDER_ID`, `BACKUP_FOLDER_ID`, `PEPPER`, URL web app, password, `.clasprc.json`. Semua lewat Script Properties.
2. **Satu pintu `api()`**: aksi baru wajib didaftarkan di `rute_()` (`Main.gs`) dengan `roles` yang benar. Cek sesi + peran + **validasi input di server** (`teks_`, `tanggal_`, `jam_`, `angka_`, dst.). Jangan percaya frontend.
3. **Jangan kirim `hash`/`salt` ke frontend.** Crew tidak boleh melihat `harga`.
4. **Frontend anti-XSS**: sisipkan teks dari server hanya lewat `textContent`/helper `h()`, jangan `innerHTML` dengan data. Di server (nota HTML) selalu `esc_()`.
5. **Penulisan Sheets di dalam `denganKunci()`**, jangan disarangkan (kunci tidak reentrant).
6. **Urutan muat file `.gs` tidak dijamin**: jangan memakai fungsi dari file lain di kode tingkat-atas (top-level); pakai di dalam fungsi.
7. Return dari `api()` harus JSON polos (tanpa objek `Date`).
8. Mengubah `SCHEMA` (kolom) tidak mengubah tab yang sudah ada di Sheet produksi: tambahkan kolom di AKHIR dan catat langkah migrasi manual di PR.
9. Jangan ubah `APP.HASH_RONDE` atau cara hash (semua password lama jadi tidak cocok).
10. Jangan edit `appsscript.json` (scope/akses web app) tanpa alasan jelas.

## Alur kerja git
- `main` dilindungi: **jangan push ke `main`**. Satu fitur = satu branch -> Pull Request -> merge.
- Merge ke `main` otomatis deploy ke Apps Script PRODUKSI (GitHub Actions). Jadi uji dulu di preview lokal dan/atau project TES.
- PR otomatis dicek sintaks (workflow "Cek kode"). Cek lokal: `node --check` pada salinan `.gs` -> `.js`.
- Commit pesan Indonesia/Inggris singkat, gaya `feat:`, `fix:`, `docs:`.
- Jangan commit `.clasp.test.json` dan `.clasprc.json`.

## Hak peran
`admin` semua | `editor_orkes` Orkes+Talent | `editor_vl` VL+Sewa Alat+kelola alat | `crew` hanya melihat (tanpa harga).
