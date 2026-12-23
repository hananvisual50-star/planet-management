# Planet Production — konteks proyek untuk Claude Code

Aplikasi web manajemen jadwal & nota untuk usaha rental peralatan (lighting, sound, videotron/LED, rigging, shooting, orkes, booking talent).
**100% Google Apps Script** (tanpa server lain, tanpa Node di produksi). Bahasa antarmuka & komentar kode: **Indonesia**.

## Struktur
- `Config.gs` konstanta, `SCHEMA` tab Sheets, `JENIS` jadwal, `prop_()` pembaca Script Properties
- `Data.gs` baca/tulis Sheets, `denganKunci_`, `catatLog_`, `setupAwal_`, `setupOtomatis`
- `Auth.gs` hash password, login/sesi, kelola akun, `buatAdminPertama`
- `Jadwal.gs` validasi input, izin, kalender, cek bentrok, `pindahkanSewa_`
- `Nota.gs` nomor invoice PP/YYYY/MM/0001, nomor kwitansi KW/YYYY/MM/0001, pembayaran (tab `pembayaran`), menu Kwitansi (`kwitansiList`), foto bukti (Drive)
- `Ringkasan.gs` pilihan periode (`cekPeriode_`) dan ringkasan pengingat (ikut dikirim aksi `kalender` sebagai `ringkas`)
- `Uji.gs` "Periksa sistem": uji semua alur di Google asli memakai Spreadsheet sementara (`_ssCache` dialihkan lalu dikembalikan). Tambahkan langkah di sini kalau menambah fitur
- `GajiVj.gs` VJ per acara videotron dan centang sudah dibayar (tab `gaji_vj`, daftar nama di tab `vj`, menu sendiri, hanya admin)
- `Biaya.gs` ongkos tugas dan biaya lain per acara orkes (tab `biaya`), diisi lewat Tabel orkes, hanya admin
- `Tabel.gs` tabel orkes per bulan (nama, bentrok, ongkos) dan tabel booking artis/MC/pemain (tab `artis`, `booking_artis`)
- `Pemberitahuan.gs` pengiriman ke HP lewat Web Push (kunci di Script Property `PUSH_KUNCI`, dibuat sendiri) dan daftar HP (tab `hp_notif`); izin HP diminta di `pwa/app.js`, ditampilkan `pwa/sw.js`
- `Enkripsi.gs` mengunci isi pemberitahuan (RFC 8291); `ujiEnkripsi_` mencocokkan dengan contoh resminya
- `Pengingat.gs` memutuskan apa yang diberitahukan: pemicu `pengingatJadwal` tiap 5 menit membandingkan jadwal dengan tab `notif_jadwal`
- `dokumen.html` (`window.DOK`) menggambar kwitansi/invoice di canvas lalu jadi JPG/PDF. Latar kwitansi asli: `kop_rd.html`, `kop_pv.html` (data URL, diambil lewat aksi `kopGambar`)
- `Backup.gs` salinan harian (menyala sendiri saat versi skema naik), periksa & pulihkan salinan (`SPREADSHEET_ID` diarahkan ke Spreadsheet baru, yang lama tidak ditimpa), `Main.gs` `doGet` + dispatcher `api(aksi, token, payload)`
- `index.html`, `css.html`, `js.html` frontend (di-include lewat template HtmlService)
- `logo.html` logo utama + vendor (base64 WebP, `window.LOGO`). Gambar sumber di `aset/logo/`. Logo vendor wajib di latar gelap (sebagian berwarna putih).
- `pwa/` pembungkus PWA (Android & iPhone) di GitHub Pages; memuat web Apps Script dalam iframe dan bertukar pesan `postMessage` dengan `js.html` (tanda masuk, simpan file). Alamat web diisi workflow `pwa.yml` dari variabel `DEPLOYMENT_ID`, jangan ditulis di repo. Asal yang boleh memuat web diatur `bolehDimuat()` di `js.html`.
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
   **Semua fungsi `.gs` WAJIB berakhiran `_`.** Apps Script membuka fungsi tanpa `_` kepada siapa pun yang tahu alamat web, tanpa masuk akun dan tanpa lewat `api()`. Pengecualian hanya yang ada di daftar `scripts/cek-pintu.js` (dicek di setiap Pull Request); jangan menambah daftar itu untuk fungsi yang mengembalikan atau mengubah data.
3. **Jangan kirim `hash`/`salt` ke frontend.** Crew tidak boleh melihat `harga` dan `hp` (nomor WhatsApp pemesan).
4. **Frontend anti-XSS**: sisipkan teks dari server hanya lewat `textContent`/helper `h()`, jangan `innerHTML` dengan data. Di server (nota HTML) selalu `esc_()`.
5. **Penulisan Sheets di dalam `denganKunci_()`**, jangan disarangkan (kunci tidak reentrant). Pakai `tambahBaris_`/`ubahBaris_`, jangan `appendRow` untuk data pengguna (teks `08/09` jadi tanggal, `=...` jadi rumus).
6. **Urutan muat file `.gs` tidak dijamin**: jangan memakai fungsi dari file lain di kode tingkat-atas (top-level); pakai di dalam fungsi.
7. Return dari `api()` harus JSON polos (tanpa objek `Date`).
8. Kolom/tab baru di `SCHEMA`: tambahkan kolom HANYA di AKHIR, lalu naikkan `APP.SKEMA`. `pastikanSkema_()` melengkapi Sheet produksi otomatis saat web pertama dibuka. Jangan mengganti nama, menghapus, atau memindah kolom lama.
9. Jangan ubah `APP.HASH_RONDE` atau cara hash (semua password lama jadi tidak cocok).
10. Jangan edit `appsscript.json` (scope/akses web app) tanpa alasan jelas.

## Alur kerja git
- `main` dilindungi: **jangan push ke `main`**. Satu fitur = satu branch -> Pull Request -> merge.
- Merge ke `main` otomatis deploy ke Apps Script PRODUKSI (GitHub Actions). Jadi uji dulu di preview lokal dan/atau project TES.
- PR otomatis dicek sintaks (workflow "Cek kode"). Cek lokal: `node --check` pada salinan `.gs` -> `.js`, dan `node scripts/cek-pintu.js`.
- Commit pesan Indonesia/Inggris singkat, gaya `feat:`, `fix:`, `docs:`.
- Jangan commit `.clasp.test.json` dan `.clasprc.json`.

## Aturan usaha
- Jadwal Videotron & Lighting dan Artis bisa menempel ke orkes (`sumber` = id orkes): tanggal, waktu, alamat selalu ikut orkesnya. Isi LED/lighting di Pembagian -> jadwal vl dibuat otomatis.
- Kalender hanya untuk jasa sendiri: tombol Videotron, Lighting, Sound, Orkes. Tiga yang pertama satu jenis jadwal (`vl`) dengan satu formulir; layanannya dicentang (`teknis`, minimal satu; rigging saja juga boleh, tanpa tombol sehingga selalu tampil di kalender, tanpa VJ, kwitansi Planet Production) dan acara gabungan terhitung di setiap tombolnya. Artis & MC tidak tampil sendiri di kalender.
- Sewa Alat dan menu Alat sudah dihapus dari web. Tab `alat` dan `rental_jadwal` tetap ada di Sheet (jangan dihapus); isi `rental_jadwal` disalin ke `jadwal_vl` oleh `pindahkanSewa_`.
- Bentrok hanya pemberitahuan, jadwal tetap boleh disimpan.
- Jadwal yang punya pembayaran tidak bisa dihapus.
- Menu Keuangan (belum lunas, rekap, untung bersih) sudah dihapus atas permintaan pemilik; jangan dimunculkan lagi. Data pembayaran, biaya, dan gaji lama tetap di Sheet.
- Menu Kwitansi: satu kartu per acara menurut tanggal acara, berisi kwitansi, invoice, dan status bayar. Bayaran artis, sound saja, videotron yang menempel ke orkes, dan acara batal tidak tampil (kecuali sudah punya invoice/kwitansi).
- Harga di jadwal Artis & MC adalah uang KELUAR (bayaran ke artis, `JENIS.talent.biaya`): tidak ditagih, tidak dihitung uang masuk, tanpa invoice/kwitansi.
- Harga videotron yang menempel sudah termasuk di harga orkes (harga jadwal vl yang menempel selalu 0).
- Jadwal yang punya catatan biaya tidak bisa dihapus.
- Ongkos tugas orkes (pemain, shooting, rigging, ...) disimpan di tab `biaya` dengan kolom `tugas`, satu baris per tugas, hanya admin. Ongkos 0 = memang tidak bayar; kosong = belum diisi.
- Isian pembagian: `X` atau `-` = tidak dipakai, kosong atau `?` = belum diisi. Bentrok nama dicek untuk pemain, sound, shooting, dan artis saja; vendor lain punya beberapa set.
- Booking artis (`booking_artis`) hanya tanda di tabel: tidak masuk kalender, tidak dihitung uangnya, tidak dianggap bentrok.
- Artis & MC tampil per nama (bukan tabel). Nama hanya muncul di bulan yang ada booking atau acaranya; di "Semua" tampil semua nama. Tanggal booking diubah lewat kalender kecil di jendela nama.
- Pilihan bulan (`pilihBulan`, `cekPeriode_`): tombol Bulan / Tahun / Semua di samping kalender, bukan di dalamnya. `YYYY-MM` satu bulan, `YYYY` satu tahun, kosong = semua.
- Pemberitahuan HP: jadwal baru, pindah tanggal, batal/dihapus, pengingat 24 jam dan 6 jam sebelum acara (tanpa jam = dianggap 19.00). Perubahan lain tidak diberitahukan. Tanpa harga dan nomor WhatsApp. Penerima menurut hak peran: VJ hanya videotron, lainnya semua. Artis & videotron yang menempel ikut orkesnya; booking artis sendiri tidak diberitahukan.
- Gaji VJ: satu VJ per acara videotron, tanpa nominal; cukup dicentang sudah dibayar atau belum. Kolom `gaji` lama dibiarkan dan tidak pernah dikirim ke layar.
- Pesan WhatsApp untuk kru (`pesanAcara`) tidak pernah memuat harga; pesan untuk pemesan (`pesanTagihan`, `pesanKwitansi`) boleh.
- Bentuk kwitansi: ada lighting = RD Lighting, videotron tanpa lighting = Planet Videotron, lainnya = Planet Production. Sound saja: tanpa kwitansi dan invoice (nanti memakai kwitansi Planet Top Dangdut sendiri), tetapi uang masuknya tetap dicatat.
- Teks di layar memakai kata sehari-hari (bukan "login", "backup", "username").

## Hak peran
`admin` semua | `editor_orkes` Orkes+Talent | `editor_vl` Videotron, Lighting & Sound (`editor_orkes` tidak melihat harga jadwal vl, nomor WhatsApp tetap) | `vj` hanya jadwal videotron dan gajinya sendiri (nama akun = nama VJ, tanpa harga dan nomor WhatsApp) | `crew` hanya melihat (tanpa harga).
