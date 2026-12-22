# Rencana: memindahkan cara kerja web lama ke aplikasi baru

Dibuat 22 Desember 2026. Tahap 1 sampai 6 sudah dikerjakan di branch `fitur-logo-ui`.

Cara kerja mengikuti web lama. Login, nota bernomor, stok alat, dan tampilan baru tetap dipakai.

**Tidak dipindahkan:** data lama dan "Bagi Hasil Crew" (bonus).

## Keputusan

1. **Waktu acara:** Pagi, Siang, Malam. Jam boleh diisi kalau perlu.
2. **Jadwal bentrok:** muncul pemberitahuan, jadwal tetap bisa disimpan. Berlaku untuk orkes, pemain, artis, alat, dan kru.
3. **Sewa Alat dan stok alat:** tetap ada.
4. **Google Calendar:** tidak dipakai.

## Urutan pengerjaan

Setiap tahap diuji di preview, lalu Anda cek sebelum dipasang.

### Tahap 0. Pasang tampilan baru
Pasang dulu tampilan berlogo yang sudah jadi, supaya tahap berikutnya dibangun di atasnya.

### Tahap 1. Bahasa yang mudah dipahami
| Sekarang | Jadi |
|---|---|
| Username | Nama akun |
| Password | Kata sandi |
| Log | Riwayat |
| Crew | Kru |
| Backup | Salinan data |
| VL / Videotron | Videotron & Lighting |
| Booking Talent | Pesan Artis / MC |

Pesan kesalahan ditulis ulang agar menjelaskan apa yang harus dilakukan.

**Selesai jika:** tidak ada istilah teknis di layar.

### Tahap 2. Isian jadwal seperti web lama
- Waktu: Pagi, Siang, Malam.
- Link Google Maps dan tombol "Ambil lokasi saya".
- Isian Videotron & Lighting: ukuran layar, genset, rigging, lighting, keterangan.
- Jadwal yang sudah lewat masuk "Arsip".

**Selesai jika:** semua isian web lama bisa diisi di web baru.

### Tahap 3. Pembagian tugas orkes
- Menu "Pembagian": pemain, panggung, sound, lighting, pagar, drum, shooting, LED.
- Jika LED atau lighting diisi, jadwal Videotron & Lighting dibuat otomatis.
- Ubah atau hapus orkes, jadwal terkait ikut berubah.
- Perbaikan dari web lama: genset, rigging, dan keterangan yang sudah diisi tidak boleh terhapus saat pembagian disimpan.

**Selesai jika:** satu orkes bisa diisi, diubah, dan dihapus, dan jadwal videotronnya selalu cocok.

### Tahap 4. Artis dan MC
- Tempel artis dan MC ke jadwal orkes.
- "Kunci tanggal": pesan tanggal artis sebelum ada jadwal orkes.
- Daftar jadwal per artis.

**Selesai jika:** muncul pemberitahuan kalau artis yang sama sudah dipesan pada tanggal dan waktu itu.

### Tahap 5. Kirim ke WhatsApp
- Per jadwal, per artis, dan sekaligus satu bulan atau satu tanggal.
- Kru tetap tidak melihat harga.

**Selesai jika:** pesan WhatsApp berisi data yang benar tanpa harga.

### Tahap 6. Kwitansi dan invoice
- **Invoice** (tagihan): rincian layanan, total, uang muka (DP), sisa yang harus dibayar.
- **Kwitansi** (bukti terima uang): dibuat setiap ada pembayaran, baik DP maupun pelunasan.
- Bentuk kwitansi mengikuti dua contoh asli: RD Lighting (dengan daftar fasilitas) dan Planet Videotron.
- Bentuk dipilih otomatis: lighting memakai RD Lighting, videotron memakai Planet Videotron, keduanya memakai RD Lighting. Pilihan ini bisa diganti sebelum dicetak.
- Orkes dan usaha lain sementara memakai kop Planet Production. Bentuk aslinya menyusul kalau contohnya sudah ada.
- Invoice belum punya contoh, jadi dirancang baru dengan kop yang sama seperti kwitansinya. Rancangannya ditunjukkan dulu sebelum dipasang.
- Nomor, tanggal, dan terbilang terisi otomatis.
- Status tiap jadwal: Belum bayar, Sudah DP, Lunas.

**Selesai jika:** dari satu jadwal bisa dibuat invoice, kwitansi DP, dan kwitansi pelunasan, lalu dicetak atau diunduh.

## Catatan teknis

- Kolom baru ditambahkan di akhir tab. Tab yang sudah ada dilengkapi otomatis saat web pertama dibuka setelah pemasangan.
- Peran tidak berubah: `editor_orkes` mengurus orkes, pembagian, dan artis; `editor_vl` mengurus videotron, lighting, nota, dan alat.
