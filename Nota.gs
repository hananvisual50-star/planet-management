/**
 * Nota.gs — invoice (tagihan), pembayaran + kwitansi, dan foto bukti di Drive.
 * Nomor invoice PP/YYYY/MM/0001, nomor kwitansi KW/YYYY/MM/0001 (mulai lagi dari 1 tiap bulan).
 * Gambar invoice/kwitansi digambar di browser (dokumen.html); server hanya mengirim data.
 */

/** Nomor berikutnya untuk 'nota' (invoice) atau 'kwitansi'. WAJIB dipanggil di dalam denganKunci_. */
function nomorBerikut_(macam) {
  var now = new Date();
  var y = Utilities.formatDate(now, APP.TZ, 'yyyy'), m = Utilities.formatDate(now, APP.TZ, 'MM');
  var kunci = macam + '_' + y + '_' + m;
  var r = cariId_('counters', 'kunci', kunci), n;
  if (r) { n = r.nilai + 1; r.nilai = n; ubahBaris_('counters', r._baris, r); }
  else { n = 1; tambahBaris_('counters', { kunci: kunci, nilai: 1 }); }
  return (macam === 'nota' ? 'PP/' : 'KW/') + y + '/' + m + '/' + ('0000' + n).slice(-4);
}

/** Total uang masuk per id jadwal. */
function petaBayar_() {
  var p = {};
  bacaTabel_('pembayaran').forEach(function (b) { p[b.jadwal_id] = (p[b.jadwal_id] || 0) + b.jumlah; });
  return p;
}

function daftarBayar_(idJadwal) {
  return bacaTabel_('pembayaran').filter(function (b) { return b.jadwal_id === idJadwal; }).map(function (b) {
    delete b._baris;
    return b;
  });
}

function hasilTagihan_(user, r) {
  return { event: keEvent_(r, user), pembayaran: daftarBayar_(r.id) };
}

/**
 * Menu Kwitansi. p = { bulan: periode, lihat cekPeriode_ }, menurut tanggal acara. Tiap acara membawa daftar pembayarannya.
 * Tidak termasuk: bayaran artis, sound saja, videotron yang menempel ke orkes (kwitansinya di orkesnya), dan acara batal
 * — kecuali yang sudah telanjur punya invoice atau kwitansi.
 */
function aksiKwitansiList_(user, p) {
  var bulan = cekPeriode_(p.bulan), bm = {}, per = {};
  bacaTabel_('pembayaran').forEach(function (b) {
    delete b._baris;
    bm[b.jadwal_id] = (bm[b.jadwal_id] || 0) + b.jumlah;
    (per[b.jadwal_id] = per[b.jadwal_id] || []).push(b);
  });
  return {
    bulan: bulan,
    acara: semuaJadwal_().filter(function (r) {
      if (JENIS[r._jenis].biaya || !bisaEdit_(user, r._jenis) || !diPeriode_(r.tanggal_mulai, bulan)) return false;
      if (r.nota_no || (per[r.id] || []).some(function (b) { return b.kwitansi_no; })) return true;
      return r.status !== 'batal' && !r.sumber && !tanpaNota_(r);
    }).sort(urutWaktu_).map(function (r) { return { event: keEvent_(r, user, bm), pembayaran: per[r.id] || [] }; })
  };
}

/** Harga, pembayaran, dan sisa untuk satu jadwal. */
function aksiTagihan_(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  return hasilTagihan_(user, ambilJadwal_(jenis, p.id));
}

/** Beri nomor invoice bila belum ada, lalu kembalikan datanya. */
function aksiInvoiceBuat_(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  if (JENIS[jenis].biaya) throw new AppError('Bayaran artis tidak memakai invoice.');
  var baru = false;
  var r = denganKunci_(function () {
    var row = ambilJadwal_(jenis, p.id);
    if (!row.harga) throw new AppError('Harga belum diisi. Ubah jadwal ini dan isi harganya dulu.');
    if (!row.nota_no) {
      if (tanpaNota_(row)) throw new AppError('Acara sound saja belum memakai invoice.');
      row.nota_no = nomorBerikut_('nota');
      row.diubah = sekarang_();
      ubahBaris_(JENIS[jenis].sheet, row._baris, row);
      baru = true;
    }
    return row;
  });
  if (baru) catatLog_(user.username, 'buat_invoice', JENIS[jenis].sheet, r.id, 'Invoice ' + r.nota_no + ': ' + r.judul);
  return hasilTagihan_(user, r);
}

/** Acara sound saja: kwitansi dan invoice menyusul memakai bentuk Planet Top Dangdut sendiri. */
function tanpaNota_(r) { return r._jenis === 'vl' && soundSaja_(parseJson_(r.teknis, {})); }

/** Catat uang masuk dan buat nomor kwitansinya. Untuk artis: catat uang keluar, tanpa kwitansi. Acara sound saja juga tanpa kwitansi. p = { jenis, id, data }. */
function aksiBayarSimpan_(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var d = p.data && typeof p.data === 'object' ? p.data : {};
  var untuk = String(d.untuk || ''), biaya = !!JENIS[jenis].biaya, kop = 'pp';
  if (UNTUK_BAYAR.indexOf(untuk) < 0) throw new AppError('Pilih pembayaran ini untuk apa.');
  var b = {
    id: idBaru_('B'), jenis: jenis, tanggal: tanggal_(d.tanggal, 'Tanggal bayar', true),
    jumlah: angka_(d.jumlah, 'Jumlah uang', 1, 100000000000), untuk: untuk, kop: kop, kwitansi_no: '',
    terima_dari: teks_(d.terima_dari, 'Diterima dari', 80, !biaya), alamat: teks_(d.alamat, 'Alamat', 150, false),
    keterangan: teks_(d.keterangan, 'Keterangan', 120, false), dibuat_oleh: user.username, dibuat: sekarang_()
  };
  if (!d.jumlah) throw new AppError('Jumlah uang wajib diisi.');
  var r = denganKunci_(function () {
    var row = ambilJadwal_(jenis, p.id);
    if (!row.harga) throw new AppError(biaya ? 'Bayaran artis belum diisi. Ubah jadwal ini dan isi dulu.' : 'Harga belum diisi. Ubah jadwal ini dan isi harganya dulu.');
    var sisa = row.harga - (petaBayar_()[row.id] || 0);
    if (b.jumlah > sisa) throw new AppError(sisa > 0 ? 'Jumlah uang lebih besar dari sisanya.' : 'Ini sudah lunas.');
    b.jadwal_id = row.id;
    if (!biaya && !tanpaNota_(row)) {
      b.kop = String(d.kop || '');
      if (KOP.indexOf(b.kop) < 0) throw new AppError('Pilih bentuk kwitansi.');
      b.kwitansi_no = nomorBerikut_('kwitansi');
    }
    if (biaya) b.terima_dari = '';
    tambahBaris_('pembayaran', b);
    return row;
  });
  catatLog_(user.username, 'catat_pembayaran', 'pembayaran', b.id, (biaya ? 'Bayaran artis ' + r.detail : b.kwitansi_no ? 'Kwitansi ' + b.kwitansi_no : 'Uang masuk') + ': ' + r.judul);
  var hasil = hasilTagihan_(user, r);
  hasil.baru = b.id;
  return hasil;
}

function aksiBayarHapus_(user, p) {
  var b = denganKunci_(function () {
    var x = cariId_('pembayaran', 'id', String(p.id || ''));
    if (!x) throw new AppError('Pembayaran tidak ditemukan.');
    wajibEdit_(user, cekJenis_(x.jenis));
    hapusBaris_('pembayaran', x._baris);
    return x;
  });
  catatLog_(user.username, 'hapus_pembayaran', 'pembayaran', b.id, 'Hapus ' + (b.kwitansi_no ? 'kwitansi ' + b.kwitansi_no : JENIS[b.jenis].biaya ? 'catatan bayaran artis' : 'catatan uang masuk') + ' (' + b.jumlah + ')');
  return hasilTagihan_(user, ambilJadwal_(b.jenis, b.jadwal_id));
}

/** Gambar kwitansi kosong (hasil pindai asli) sebagai data URL. Diminta hanya saat perlu supaya web cepat dibuka. */
function aksiKopGambar_(user, p) {
  var kop = String(p.kop || '');
  if (kop !== 'rd' && kop !== 'pv') throw new AppError('Bentuk kwitansi tidak valid.');
  return { gambar: HtmlService.createHtmlOutputFromFile('kop_' + kop).getContent().trim() };
}

// --- Foto bukti -------------------------------------------------------------

/** Periksa tanda awal file (magic bytes) agar yang diunggah benar-benar gambar. */
function jenisGambar_(b) {
  if (b.length > 12 && (b[0] & 255) === 0xFF && (b[1] & 255) === 0xD8 && (b[2] & 255) === 0xFF) return 'image/jpeg';
  if (b.length > 12 && (b[0] & 255) === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return '';
}

/** p = { jenis, id, data (base64 tanpa awalan) }. Maks 5 foto, 2 MB per foto. */
function aksiNotaUpload_(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  if (typeof p.data !== 'string' || !/^[A-Za-z0-9+\/=\s]+$/.test(p.data)) throw new AppError('Data foto tidak valid.');
  if (p.data.length > APP.MAKS_FOTO_BYTE * 1.4) throw new AppError('Foto lebih dari 2 MB.');
  var bytes = Utilities.base64Decode(p.data);
  if (bytes.length > APP.MAKS_FOTO_BYTE) throw new AppError('Foto lebih dari 2 MB.');
  var mime = jenisGambar_(bytes);
  if (!mime) throw new AppError('File harus berupa gambar JPG, PNG, atau WebP.');
  var ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mime];

  var r = denganKunci_(function () {
    var row = ambilJadwal_(jenis, p.id);
    var foto = parseJson_(row.nota_foto, []);
    if (foto.length >= APP.MAKS_FOTO) throw new AppError('Maksimal ' + APP.MAKS_FOTO + ' foto per jadwal.');
    var nama = (row.nota_no || row.id).replace(/\//g, '-') + '_' + (foto.length + 1) + '_' + Date.now() + '.' + ext;
    var file = DriveApp.getFolderById(prop_('NOTA_FOLDER_ID')).createFile(Utilities.newBlob(bytes, mime, nama));
    foto.push(file.getId());
    row.nota_foto = JSON.stringify(foto);
    row.diubah = sekarang_();
    ubahBaris_(JENIS[jenis].sheet, row._baris, row);
    return row;
  });
  catatLog_(user.username, 'upload_foto_nota', JENIS[jenis].sheet, r.id, 'Foto bukti: ' + r.judul);
  return { event: keEvent_(r, user) };
}

/** Ambil satu foto (base64) berdasarkan urutan. File Drive tetap privat. */
function aksiNotaFotoGet_(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var r = ambilJadwal_(jenis, p.id);
  var foto = parseJson_(r.nota_foto, []);
  var i = angka_(p.indeks, 'Nomor foto', 0, 100);
  if (i >= foto.length) throw new AppError('Foto tidak ada.');
  var blob = DriveApp.getFileById(foto[i]).getBlob();
  return { mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}

function aksiNotaFotoHapus_(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var idx = angka_(p.indeks, 'Nomor foto', 0, 100);
  var res = denganKunci_(function () {
    var row = ambilJadwal_(jenis, p.id);
    var foto = parseJson_(row.nota_foto, []);
    if (idx >= foto.length) throw new AppError('Foto tidak ada.');
    var fid = foto.splice(idx, 1)[0];
    row.nota_foto = JSON.stringify(foto);
    row.diubah = sekarang_();
    ubahBaris_(JENIS[jenis].sheet, row._baris, row);
    return { row: row, fid: fid };
  });
  try { DriveApp.getFileById(res.fid).setTrashed(true); } catch (e) { console.error('Foto tidak bisa dihapus: ' + e); }
  catatLog_(user.username, 'hapus_foto_nota', JENIS[jenis].sheet, res.row.id, 'Hapus foto bukti: ' + res.row.judul);
  return { event: keEvent_(res.row, user) };
}
