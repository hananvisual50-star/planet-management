# Panduan Setup — Planet Production (Google Apps Script)

Aplikasi jadwal & nota, 100% Google (gratis). Anda hanya butuh akun Google biasa. Ikuti urutan di bawah.

## Isi project

| File | Fungsi |
|---|---|
| `appsscript.json` | Izin & pengaturan web app |
| `Config.gs` | Konstanta, skema tab, pembaca Script Properties |
| `Data.gs` | Baca/tulis Google Sheets, log, `setupOtomatis` |
| `Auth.gs` | Hash password, login, sesi, kelola akun, `buatAdminPertama` |
| `Jadwal.gs` | Validasi, izin, kalender, cek bentrok |
| `Nota.gs` | Nomor invoice dan kwitansi, pembayaran, foto bukti |
| `Ringkasan.gs` | Pilihan bulan/tahun dan pengingat di halaman utama |
| `dokumen.html`, `kop_rd.html`, `kop_pv.html` | Gambar kwitansi dan invoice (JPG/PDF) |
| `GajiVj.gs` | VJ per acara videotron dan tanda sudah dibayar |
| `Biaya.gs` | Ongkos tugas dan biaya lain per acara orkes |
| `Tabel.gs` | Tabel orkes per bulan dan tabel booking artis |
| `Pemberitahuan.gs` | Pemberitahuan ke HP (Web Push) |
| `Enkripsi.gs` | Mengunci isi pemberitahuan |
| `Pengingat.gs` | Pengingat dan kabar perubahan jadwal |
| `Uji.gs` | Tombol "Periksa sistem" di Pengaturan |
| `Backup.gs` | Backup harian otomatis |
| `Main.gs` | Pintu masuk web app + penjaga izin (`api`) |
| `index.html`, `css.html`, `js.html` | Tampilan |

## Langkah 1 — Buat project Apps Script
1. Buka <https://script.google.com> → **Proyek baru**. Beri nama `Planet Production`.
2. Hapus isi `Code.gs`. Buat file sesuai tabel di atas: klik **+** di samping *File* → **Script** untuk `.gs` (tulis nama tanpa `.gs`), **HTML** untuk `index`, `css`, `js` (tulis nama tanpa `.html`).
3. Salin-tempel isi tiap file dari folder ini. Nama harus persis: `index`, `css`, `js`.
4. Buka **Project Settings** (ikon roda gigi) → centang **Show "appsscript.json" manifest file**. Kembali ke Editor, buka `appsscript.json`, ganti isinya dengan file `appsscript.json` dari folder ini. Simpan (Ctrl+S).

## Langkah 2 — Siapkan Sheet, folder Drive, dan rahasia (cara mudah)
1. Di editor, pilih fungsi **`setupOtomatis`** di menu atas lalu klik **Jalankan**.
2. Pertama kali akan muncul izin: **Tinjau izin** → pilih akun → *Lanjutan* → *Buka Planet Production (tidak aman)* → **Izinkan**. (Peringatan ini normal untuk skrip buatan sendiri.)
3. Fungsi ini otomatis membuat: Spreadsheet `Planet Production - Data` lengkap dengan 11 tab, folder `Planet Production - Foto Nota`, folder `Planet Production - Backup`, dan mengisi **Script Properties** (`SPREADSHEET_ID`, `NOTA_FOLDER_ID`, `BACKUP_FOLDER_ID`, `PEPPER`).
4. Cek di **Project Settings → Script Properties**: keempat nilai harus ada. **Jangan pernah mengubah/menghapus `PEPPER`** — semua password akan tidak cocok.

### Cara manual (jika tidak memakai `setupOtomatis`)
1. Buat Google Sheet kosong → salin ID dari URL (bagian antara `/d/` dan `/edit`).
2. Buat dua folder di Drive (foto nota & backup) → salin ID dari URL folder (bagian setelah `/folders/`).
3. **Project Settings → Script Properties → Add script property**, isi:
   - `SPREADSHEET_ID` = ID Sheet
   - `NOTA_FOLDER_ID` = ID folder foto nota
   - `BACKUP_FOLDER_ID` = ID folder backup
   - `PEPPER` = teks acak panjang (≥ 40 karakter), catat di tempat aman
4. Jalankan fungsi **`setupOtomatis`** untuk membuat semua tab.

## Langkah 3 — Buat admin pertama
1. Jalankan fungsi **`buatAdminPertama`**.
2. Buka **Eksekusi / Execution log** (bagian bawah editor). Akan tertulis username `admin` dan **password sementara acak**. Catat.
3. Fungsi menolak jalan lagi jika admin sudah ada.

## Langkah 4 — Pasang backup harian
Menyala sendiri saat web pertama dibuka; statusnya ada di menu Pengaturan. Kalau mati, tekan **Nyalakan salinan harian** di menu itu. Backup berjalan tiap hari sekitar jam 02.00 WIB, menyimpan 30 salinan terakhir di folder backup. Di menu **Pemicu (Triggers)** di kiri, Anda bisa mengatur notifikasi email jika backup gagal.

## Langkah 5 — Deploy web app
1. Klik **Deploy → New deployment** → ikon roda gigi → **Web app**.
2. *Execute as*: **Me**. *Who has access*: **Anyone**.
3. **Deploy** → salin **Web app URL** → bagikan ke tim. Buka di HP lalu *Tambahkan ke layar utama*.
4. Setiap kali kode diubah: **Deploy → Manage deployments → ikon pensil → Version: New version → Deploy** (URL tetap sama).

## Langkah 6 — Login pertama
Buka URL → login `admin` dengan password sementara → aplikasi memaksa ganti password. Lalu buat akun tim di menu **Akun** (password sementara tiap akun ditampilkan sekali; pemilik wajib menggantinya).

## Peran

| Peran | Hak |
|---|---|
| `admin` | Semua, kelola akun, log, pengaturan, backup |
| `editor_orkes` | Jadwal **Orkes** & **Booking Talent** + nota-nya |
| `editor_vl` | Jadwal **Videotron, Lighting & Sound** + nota-nya |
| `crew` | Hanya melihat kalender & daftar jadwal. Harga disembunyikan dari crew |

Admin memakai tab **Pengaturan** untuk nama usaha, alamat, dan catatan kaki nota.

## Cara pakai singkat
- **Kalender**: klik hari → lihat acara / tambah jadwal. Klik acara → detail, edit, hapus, nota.
- **Bentrok**: saat simpan, sistem memeriksa crew yang sama dan talent yang sama pada tanggal/jam beririsan. Anda diberi peringatan dan boleh memilih tetap simpan. Jadwal berstatus `batal` tidak dihitung.
- **Pembayaran**: menu *Kwitansi*, atau tombol *Pembayaran* di detail jadwal. *Catat uang masuk* membuat kwitansi bernomor `KW/YYYY/MM/0001`; *Buat invoice* memberi nomor `PP/YYYY/MM/0001`. Keduanya bisa dicetak, disimpan sebagai gambar, atau PDF. Foto bukti maksimal 5.

## Keamanan yang diterapkan
- Password: SHA-256 + salt unik + pepper (rahasia di Script Properties), diputar 200 kali. Hash tidak pernah dikirim ke browser.
- Sesi 30 hari; token acak, hanya hash-nya disimpan. Ganti/reset password atau menonaktifkan akun langsung mencabut semua sesi lama.
- Salah password 5 kali → akun terkunci 15 menit.
- Setiap aksi lewat `api()`: cek sesi → cek peran → validasi input di server. Frontend tidak dipercaya.
- Foto di Drive tetap privat; hanya dilihat lewat aplikasi oleh editor.
- Teks dari server selalu ditampilkan sebagai teks (bukan HTML) di browser.

Catatan kejujuran: aplikasi ini "publik dengan login" — siapa pun yang tahu URL bisa melihat halaman login. Karena rahasia ada di server dan semua aksi dijaga sesi, ini cukup untuk usaha kecil, tetapi bukan setara sistem enterprise. Jangan bagikan URL sembarangan.

## Batas Apps Script & cara menyiasatinya
Angka berikut perkiraan untuk akun Google gratis dan bisa berubah; cek halaman resmi *Apps Script Quotas*. Akun Google Workspace berbayar umumnya limitnya lebih tinggi.

| Batas | Perkiraan | Dampak & siasat |
|---|---|---|
| Waktu 1 eksekusi | 6 menit | Aplikasi ini cepat. Backup salin 1 file, jauh di bawah batas. |
| Total waktu trigger per hari | ± 90 menit | Hanya 1 trigger harian. Jangan menambah banyak trigger. |
| Eksekusi bersamaan | ± 30 per pengguna | Tim kecil aman. Penulisan diserialkan dengan `LockService` (antre maks 20 detik, lalu "server sibuk"; coba lagi). |
| Kecepatan | Panggilan pertama setelah lama diam bisa 2–5 detik (*cold start*); panggilan biasa 0,3–2 detik | Sheet hanya dibaca per bulan, sesi & akun di-cache (`CacheService`). Jangan buka banyak tab sekaligus. |
| Cache | 100 KB per nilai, maks 6 jam | Dipakai hanya untuk sesi dan daftar akun. |
| Script Properties | 9 KB per nilai, 500 KB total | Hanya 4 nilai kecil. |
| Ukuran kirim `google.script.run` | beberapa MB aman | Foto dikecilkan di browser ≤ 2 MB, dan 1 foto per panggilan. |
| Spreadsheet | 10 juta sel | Cukup bertahun-tahun. Bila tab jadwal > ± 10.000 baris dan mulai lambat, pindahkan jadwal tahun lama ke Sheet arsip (salin lalu hapus barisnya). Log otomatis dipangkas ke 5.000 baris saat backup. |
| Penyimpanan Drive | 15 GB gratis (dibagi Gmail/Foto) | 5 foto × ≤ 2 MB per nota; pantau ruang. Backup 30 salinan Sheet kecil. |
| Kuota baca/tulis Sheets | Ada batas per menit, jarang tercapai | Tulis per baris (bukan per sel); hindari klik tombol simpan berkali-kali. |

Tips umum: biarkan satu admin yang mengelola deploy; backup manual bisa dipicu dari tab *Pengaturan*; jika muncul "Server sedang sibuk", tunggu beberapa detik dan ulangi.

## Pemecahan masalah
- **"Konfigurasi server belum lengkap"** → Script Properties belum terisi; ulangi Langkah 2.
- **"Database belum disiapkan"** → jalankan `setupOtomatis`.
- **Layar putih setelah deploy** → pastikan file bernama `index`, `css`, `js` persis dan sudah deploy *New version*.
- **Lupa kata sandi admin**: di halaman masuk tekan *Lupa kata sandi?*, lalu *Buat kode*. Kode muncul sebagai file teks di Google Drive akun pemilik web (berlaku 30 menit). Cara lama tetap bisa: hapus baris admin di tab `users`, jalankan `buatAdminPertama`.
- **Tombol Cetak tidak jalan** → pakai *Unduh PDF*, lalu cetak dari PDF.
