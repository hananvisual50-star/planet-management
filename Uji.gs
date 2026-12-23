/**
 * Uji.gs — "Periksa sistem" (hanya admin): mencoba semua alur penting di Google yang asli
 * memakai Spreadsheet sementara. Data usaha tidak disentuh; berkas sementaranya dibuang di akhir.
 */

function aksiPeriksaSistem_(user) {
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
  function jadwal(jenis, id) { return aksiTagihan_(user, { jenis: jenis, id: id }); }

  try {
    langkah('Menyiapkan tempat uji', function () {
      sementara = SpreadsheetApp.create('Planet Production - uji sementara (boleh dihapus)');
      _ssCache = sementara;
      setupAwal_();
    });
    if (hasil[0].ok) {
      langkah('Menyimpan jadwal', function () {
        var tgl = hariIni_();
        d.orkes = aksiJadwalSimpan_(user, { jenis: 'orkes', paksa: true, data: { judul: '=UJI+1', tanggal_mulai: tgl, waktu: 'MALAM', jam_mulai: '19:00', jam_selesai: '23:00', lokasi: '08/09', klien: 'Uji', hp: '0857 1234 5678', harga: 1000000 } }).id;
        var e = jadwal('orkes', d.orkes).event;
        var benar = { judul: '=UJI+1', lokasi: '08/09', tanggal_mulai: tgl, jam_mulai: '19:00', hp: '6285712345678', harga: 1000000 };
        var beda = Object.keys(benar).filter(function (k) { return e[k] !== benar[k]; });
        harus(!beda.length, 'Berubah setelah disimpan: ' + beda.map(function (k) { return k + ' menjadi "' + e[k] + '"'; }).join(', '));
      });
      langkah('Pembagian tugas dan jadwal videotron', function () {
        aksiPembagianSimpan_(user, { id: d.orkes, paksa: true, data: { pemain: 'Uji', led: 'Uji' } });
        var v = bacaTabel_(JENIS.vl.sheet)[0];
        harus(v && v.sumber === d.orkes, 'Jadwal videotron tidak terbuat.');
        d.vl = v.id;
      });
      langkah('Invoice, uang masuk, dan kwitansi', function () {
        harus(/^PP\/\d{4}\/\d{2}\/0001$/.test(aksiInvoiceBuat_(user, { jenis: 'orkes', id: d.orkes }).event.nota_no), 'Nomor invoice salah.');
        var b = { tanggal: hariIni_(), terima_dari: 'Uji', kop: 'pp' };
        aksiBayarSimpan_(user, { jenis: 'orkes', id: d.orkes, data: { tanggal: b.tanggal, terima_dari: 'Uji', kop: 'pp', untuk: 'dp', jumlah: 400000 } });
        var r = aksiBayarSimpan_(user, { jenis: 'orkes', id: d.orkes, data: { tanggal: b.tanggal, terima_dari: 'Uji', kop: 'pp', untuk: 'pelunasan', jumlah: 600000 } });
        harus(r.event.dibayar === 1000000 && /0002$/.test(r.pembayaran[1].kwitansi_no), 'Hitungan pembayaran salah.');
      });
      langkah('Tagihan dan rekap bulanan', function () {
        harus(!aksiTagihanList_(user).events.length, 'Acara lunas masih ditagih.');
        harus(aksiRekap_(user, { bulan: hariIni_().slice(0, 7) }).pembayaran.length === 2, 'Rekap bulanan salah.');
      });
      langkah('Gaji VJ', function () {
        aksiGajiSimpan_(user, { id: d.vl, vj: 'Uji', gaji: 250000 });
        aksiGajiBayar_(user, { ids: [d.vl], tanggal: hariIni_(), total: 250000 });
        aksiGajiBatal_(user, { id: d.vl });
        var g = aksiGajiList_({ role: 'vj', username: 'uji' }, { bulan: '' }), x = aksiGajiList_({ role: 'vj', username: 'lain' }, { bulan: '' });
        harus(g.acara.length === 1 && !x.acara.length && !x.vj.length, 'Akun VJ melihat gaji yang salah.');
        harus(aksiJadwalList_({ role: 'vj' }, { semua: true }).events.every(function (e) { return e.jenis === 'vl' && e.harga === undefined && e.hp === undefined; }), 'Akun VJ melihat terlalu banyak.');
      });
      langkah('Sound saja, dan pindahan Sewa Alat', function () {
        var tgl = hariIni_(), s = aksiJadwalSimpan_(user, { jenis: 'vl', paksa: true, data: { judul: 'Uji sound', tanggal_mulai: tgl, harga: 500000, teknis: { sound: true } } }).id;
        var b = aksiBayarSimpan_(user, { jenis: 'vl', id: s, data: { tanggal: tgl, terima_dari: 'Uji', untuk: 'dp', jumlah: 100000 } });
        harus(b.event.dibayar === 100000 && !b.pembayaran[0].kwitansi_no, 'Uang masuk sound salah.');
        aksiBayarHapus_(user, { id: b.baru });
        aksiJadwalHapus_(user, { jenis: 'vl', id: s });
        tambahBaris_('rental_jadwal', { id: 'JRUJI', tanggal_mulai: tgl, tanggal_selesai: tgl, judul: 'Sewa lighting', harga: 1000, alat: '[]', nota_foto: '[]', status: 'pasti' });
        tambahBaris_('pembayaran', { id: 'BUJI', jenis: 'rental', jadwal_id: 'JRUJI', tanggal: tgl, jumlah: 1000, untuk: 'dp', kop: 'pp' });
        pindahkanSewa_(); pindahkanSewa_();
        var v = bacaTabel_('jadwal_vl').filter(function (r) { return r.id === 'JRUJI'; });
        harus(v.length === 1 && v[0].harga === 1000 && parseJson_(v[0].teknis, {}).lighting === true, 'Sewa Alat tidak pindah dengan benar.');
        harus(jadwal('vl', 'JRUJI').event.dibayar === 1000, 'Pembayaran Sewa Alat tidak ikut pindah.');
        aksiBayarHapus_(user, { id: 'BUJI' });
        aksiJadwalHapus_(user, { jenis: 'vl', id: 'JRUJI' });
      });
      langkah('Biaya dan untung bersih', function () {
        var b = aksiBiayaTambah_(user, { jadwal_id: d.orkes, nama: 'Solar', jumlah: 100000 });
        var a = aksiUntungList_(user, { bulan: hariIni_().slice(0, 7) }).acara;
        harus(a.length === 1 && a[0].masuk === 1000000 && a[0].keluar === 350000 && a[0].untung === 650000, 'Hitungan untung bersih salah.');
        aksiBiayaHapus_(user, { id: b.id });
      });
      langkah('Tabel orkes, ongkos, dan booking artis', function () {
        var bln = hariIni_().slice(0, 7);
        aksiPembagianSimpan_(user, { id: d.orkes, paksa: true, data: { pemain: 'Uji', led: 'Uji' }, ongkos: { pemain: 300000 } });
        var t = aksiTabelOrkes_(user, { bulan: bln });
        harus(t.events.length === 1 && t.biaya[d.orkes][0].jumlah === 300000, 'Ongkos di tabel orkes salah.');
        aksiPembagianSimpan_(user, { id: d.orkes, paksa: true, data: { pemain: 'Uji', led: 'Uji' }, ongkos: { pemain: '' } });
        aksiBookingSimpan_(user, { bulan: bln, ubah: [{ nama: 'Uji Artis', peran: 'Artis', hari: 1, isi: true }, { nama: 'Uji Artis', peran: 'Artis', hari: 2, isi: true }] });
        var o = aksiArtisTabel_(user, { bulan: bln }).daftar[0].orang.filter(function (x) { return x.nama === 'Uji Artis'; })[0], y = +bln.slice(0, 4) + 1;
        harus(o && o.hari[1].b === 1 && o.hari[2].b === 1, 'Booking artis tidak tersimpan benar.');
        harus(!aksiArtisTabel_(user, { bulan: y + '-01' }).daftar[0].orang.length, 'Nama artis ikut muncul di bulan lain.');
        harus(aksiArtisTabel_(user, { bulan: '' }).daftar.length === 1 && aksiTabelOrkes_(user, { bulan: bln.slice(0, 4) }).events.length === 1, 'Tampilan semua bulan salah.');
        aksiBookingSimpan_(user, { bulan: bln, ubah: Object.keys(o.hari).map(function (h) { return { nama: 'Uji Artis', peran: 'Artis', hari: +h, isi: false }; }) });
        harus(!aksiArtisTabel_(user, { bulan: bln }).daftar[0].orang.some(function (x) { return x.nama === 'Uji Artis'; }), 'Artis tidak keluar dari bulan itu.');
      });
      langkah('Pemberitahuan jadwal', function () {
        harus(ujiEnkripsi_(), 'Isi pemberitahuan tidak terkunci dengan benar.');
        var now = Date.now(), tgl = Utilities.formatDate(new Date(now + 10 * 864e5), APP.TZ, 'yyyy-MM-dd'), isi = { judul: 'Uji notif', tanggal_mulai: tgl, waktu: 'MALAM', harga: 1, hp: '085712345678', teknis: { videotron: true } };
        function jenis() { return perbaruiNotif_(now).map(function (m) { return m.jenis; }).join(); }
        perbaruiNotif_(now);
        d.notif = aksiJadwalSimpan_(user, { jenis: 'vl', paksa: true, data: isi }).id;
        var h = [jenis(), jenis()];
        isi.tanggal_mulai = besok_(tgl); isi.tanggal_selesai = ''; aksiJadwalSimpan_(user, { jenis: 'vl', id: d.notif, paksa: true, data: isi }); h.push(jenis());
        aksiJadwalHapus_(user, { jenis: 'vl', id: d.notif }); h.push(jenis());
        harus(h.join('|') === 'baru||pindah|batal', 'Perubahan jadwal terbaca salah: ' + h.join('|'));
      });
      langkah('Foto bukti di Google Drive', function () {
        // JPG 1x1 piksel
        var foto = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
        aksiNotaUpload_(user, { jenis: 'orkes', id: d.orkes, data: foto });
        harus(aksiNotaFotoGet_(user, { jenis: 'orkes', id: d.orkes, indeks: 0 }).data.length > 100, 'Foto tidak bisa dibaca lagi.');
        aksiNotaFotoHapus_(user, { jenis: 'orkes', id: d.orkes, indeks: 0 });
      });
      langkah('Menghapus jadwal', function () {
        aksiGajiSimpan_(user, { id: d.vl, vj: '', gaji: 0 });
        bacaTabel_('pembayaran').map(function (b) { return b.id; }).forEach(function (id) { aksiBayarHapus_(user, { id: id }); });
        aksiJadwalHapus_(user, { jenis: 'orkes', id: d.orkes });
        harus(!semuaJadwal_().length, 'Jadwal tidak terhapus semua.');
      });
    }
  } finally {
    _ssCache = asli; // kembali ke data usaha apa pun yang terjadi
    if (sementara) try { DriveApp.getFileById(sementara.getId()).setTrashed(true); } catch (e) { console.error('Berkas uji tidak bisa dibuang: ' + e); }
  }

  langkah('Membaca data usaha', function () {
    var n = semuaJadwal_().length;
    aksiKalender_(user, { bulan: hariIni_().slice(0, 7) });
    return n + ' jadwal';
  });
  langkah('Pengingat jadwal ke HP', function () {
    if (!pengingatMenyala_()) pasangPengingat_();
    return bacaTabel_('hp_notif').length + ' HP menerima pemberitahuan';
  });
  langkah('Salinan data harian', function () {
    var s = aksiSalinanList_(user);
    harus(s.menyala, 'Salinan harian belum menyala. Tekan "Nyalakan salinan harian" di atas.');
    harus(s.daftar.length, 'Belum ada salinan. Tekan "Salin data sekarang".');
    return periksaSalinan_(s.daftar[0].id).pesan;
  });
  catatLog_(user.username, 'periksa_sistem', '', '', hasil.filter(function (r) { return r.ok; }).length + ' dari ' + hasil.length + ' bagian baik');
  return { hasil: hasil };
}
