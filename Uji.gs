/**
 * Uji.gs — "Periksa sistem" (hanya admin): mencoba semua alur penting di Google yang asli
 * memakai Spreadsheet sementara. Data usaha tidak disentuh; berkas sementaranya dibuang di akhir.
 */

function aksiPeriksaSistem(user) {
  var hasil = [], asli = ss_(), sementara = null, d = {};
  function langkah(nama, fn) {
    var t = Date.now(), r = { nama: nama, ok: true, pesan: '' };
    try { r.pesan = fn() || ''; } catch (e) {
      r.ok = false;
      r.pesan = String(e && e.message || e).slice(0, 200);
      console.error('periksa sistem, ' + nama + ': ' + (e && e.stack || r.pesan));
    }
    r.ms = Date.now() - t;
    hasil.push(r);
  }
  function harus(syarat, pesan) { if (!syarat) throw new AppError(pesan); }
  function jadwal(jenis, id) { return aksiTagihan(user, { jenis: jenis, id: id }); }

  try {
    langkah('Menyiapkan tempat uji', function () {
      sementara = SpreadsheetApp.create('Planet Production - uji sementara (boleh dihapus)');
      _ssCache = sementara;
      setupAwal();
    });
    if (hasil[0].ok) {
      langkah('Menyimpan jadwal', function () {
        var tgl = hariIni_();
        d.orkes = aksiJadwalSimpan(user, { jenis: 'orkes', paksa: true, data: { judul: '=UJI+1', tanggal_mulai: tgl, waktu: 'MALAM', jam_mulai: '19:00', jam_selesai: '23:00', lokasi: '08/09', klien: 'Uji', hp: '0857 1234 5678', harga: 1000000 } }).id;
        var e = jadwal('orkes', d.orkes).event;
        harus(e.judul === '=UJI+1' && e.lokasi === '08/09' && e.tanggal_mulai === tgl && e.jam_mulai === '19:00' && e.hp === '6285712345678' && e.harga === 1000000, 'Isi jadwal berubah setelah disimpan.');
      });
      langkah('Pembagian tugas dan jadwal videotron', function () {
        aksiPembagianSimpan(user, { id: d.orkes, paksa: true, data: { pemain: 'Uji', led: 'Uji' } });
        var v = bacaTabel(JENIS.vl.sheet)[0];
        harus(v && v.sumber === d.orkes, 'Jadwal videotron tidak terbuat.');
        d.vl = v.id;
      });
      langkah('Invoice, uang masuk, dan kwitansi', function () {
        harus(/^PP\/\d{4}\/\d{2}\/0001$/.test(aksiInvoiceBuat(user, { jenis: 'orkes', id: d.orkes }).event.nota_no), 'Nomor invoice salah.');
        var b = { tanggal: hariIni_(), terima_dari: 'Uji', kop: 'pp' };
        aksiBayarSimpan(user, { jenis: 'orkes', id: d.orkes, data: { tanggal: b.tanggal, terima_dari: 'Uji', kop: 'pp', untuk: 'dp', jumlah: 400000 } });
        var r = aksiBayarSimpan(user, { jenis: 'orkes', id: d.orkes, data: { tanggal: b.tanggal, terima_dari: 'Uji', kop: 'pp', untuk: 'pelunasan', jumlah: 600000 } });
        harus(r.event.dibayar === 1000000 && /0002$/.test(r.pembayaran[1].kwitansi_no), 'Hitungan pembayaran salah.');
      });
      langkah('Tagihan dan rekap bulanan', function () {
        harus(!aksiTagihanList(user).events.length, 'Acara lunas masih ditagih.');
        harus(aksiRekap(user, { bulan: hariIni_().slice(0, 7) }).pembayaran.length === 2, 'Rekap bulanan salah.');
      });
      langkah('Gaji VJ', function () {
        aksiGajiSimpan(user, { id: d.vl, vj: 'Uji', gaji: 250000 });
        aksiGajiBayar(user, { ids: [d.vl], tanggal: hariIni_(), total: 250000 });
        aksiGajiBatal(user, { id: d.vl });
      });
      langkah('Foto bukti di Google Drive', function () {
        // JPG 1x1 piksel
        var foto = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
        aksiNotaUpload(user, { jenis: 'orkes', id: d.orkes, data: foto });
        harus(aksiNotaFotoGet(user, { jenis: 'orkes', id: d.orkes, indeks: 0 }).data.length > 100, 'Foto tidak bisa dibaca lagi.');
        aksiNotaFotoHapus(user, { jenis: 'orkes', id: d.orkes, indeks: 0 });
      });
      langkah('Memasukkan catatan lama', function () {
        var teks = '2027-01-08 ; 2027-01-09 ; malam ; orkes ; Uji impor ; video ; ; ; uji';
        harus(aksiImporSimpan(user, { teks: teks }).jumlah === 1, 'Jadwal tidak masuk.');
        harus(bacaTabel(JENIS.vl.sheet).some(function (r) { return r.judul.indexOf('Uji impor') >= 0 && r.tanggal_selesai === '2027-01-09'; }), 'Jadwal videotron orkes tidak terbuat.');
        aksiImporBatal(user);
        harus(semuaJadwal_().length === 2, 'Jadwal impor tidak bisa dibatalkan.');
      });
      langkah('Menghapus jadwal', function () {
        aksiGajiSimpan(user, { id: d.vl, vj: '', gaji: 0 });
        bacaTabel('pembayaran').map(function (b) { return b.id; }).forEach(function (id) { aksiBayarHapus(user, { id: id }); });
        aksiJadwalHapus(user, { jenis: 'orkes', id: d.orkes });
        harus(!semuaJadwal_().length, 'Jadwal tidak terhapus semua.');
      });
    }
  } finally {
    _ssCache = asli; // kembali ke data usaha apa pun yang terjadi
    if (sementara) try { DriveApp.getFileById(sementara.getId()).setTrashed(true); } catch (e) { console.error('Berkas uji tidak bisa dibuang: ' + e); }
  }

  langkah('Membaca data usaha', function () {
    var n = semuaJadwal_().length;
    aksiKalender(user, { bulan: hariIni_().slice(0, 7) });
    return n + ' jadwal';
  });
  langkah('Salinan data harian', function () {
    var s = aksiSalinanList(user);
    harus(s.menyala, 'Salinan harian belum menyala. Tekan "Nyalakan salinan harian" di atas.');
    harus(s.daftar.length, 'Belum ada salinan. Tekan "Salin data sekarang".');
    return periksaSalinan_(s.daftar[0].id).pesan;
  });
  catatLog(user.username, 'periksa_sistem', '', '', hasil.filter(function (r) { return r.ok; }).length + ' dari ' + hasil.length + ' bagian baik');
  return { hasil: hasil };
}
