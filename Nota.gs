/**
 * Nota.gs — nomor nota otomatis (PP/YYYY/MM/0001), nota cetak/PDF, dan unggah foto nota ke Drive.
 * Harga diisi manual di jadwal; nota hanya menampilkannya.
 */

function esc_(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function rupiah_(n) {
  return 'Rp ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Nomor berikutnya; counter di-reset tiap bulan. WAJIB dipanggil di dalam denganKunci. */
function nomorNotaBerikut_() {
  var now = new Date();
  var y = Utilities.formatDate(now, APP.TZ, 'yyyy'), m = Utilities.formatDate(now, APP.TZ, 'MM');
  var kunci = 'nota_' + y + '_' + m;
  var r = cariId('counters', 'kunci', kunci), n;
  if (r) { n = r.nilai + 1; r.nilai = n; ubahBaris('counters', r._baris, r); }
  else { n = 1; tambahBaris('counters', { kunci: kunci, nilai: 1 }); }
  return 'PP/' + y + '/' + m + '/' + ('0000' + n).slice(-4);
}

/** Pastikan jadwal punya nomor nota; kembalikan baris terbaru. Di dalam kunci. */
function pastikanNomor_(jenis, id) {
  var r = ambilJadwal_(jenis, id);
  if (!r.nota_no) {
    r.nota_no = nomorNotaBerikut_();
    r.diubah = sekarang_();
    ubahBaris(JENIS[jenis].sheet, r._baris, r);
  }
  return r;
}

function notaHtml_(r, jenis) {
  var cfg = bacaConfig(), am = petaAlat_();
  var alat = parseJson_(r.alat, []).map(function (x) {
    return '<tr><td>' + esc_(am[x.id] ? am[x.id].nama : '(alat dihapus)') + '</td><td class="c">' + esc_(x.qty) + '</td></tr>';
  }).join('');
  var tgl = r.tanggal_mulai + (r.tanggal_selesai !== r.tanggal_mulai ? ' s/d ' + r.tanggal_selesai : '');
  var jam = r.jam_mulai ? (r.jam_mulai + (r.jam_selesai ? '–' + r.jam_selesai : '')) : '';
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Nota ' + esc_(r.nota_no) + '</title><style>' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#111;margin:28px}' +
    'h1{font-size:20px;margin:0}.k{color:#555}.hd{border-bottom:2px solid #6b2fa0;margin:0 0 14px}.hd td,.tt td{border:0;padding:0 0 10px;vertical-align:top}' +
    'table{border-collapse:collapse;width:100%;margin-top:10px}th,td{border:1px solid #999;padding:6px 8px;text-align:left}th{background:#eee}.c{text-align:center;width:80px}' +
    '.tot{font-size:16px;font-weight:bold;text-align:right;margin-top:12px}.tt{margin-top:44px}.tt td{text-align:center;width:40%}.tt td.sela{width:20%}.gr{margin-top:60px;border-top:1px solid #111;padding-top:4px}' +
    '</style></head><body>' +
    '<table class="hd"><tr><td><img src="' + logoNota_() + '" width="190" alt=""><div><b>' + esc_(cfg.nama_usaha) + '</b></div><div class="k">' + esc_(cfg.alamat) + '<br>' + esc_(cfg.telepon) + '</div></td>' +
    '<td style="text-align:right"><h1>NOTA</h1><b>' + esc_(r.nota_no) + '</b><br><span class="k">Tanggal terbit: ' + esc_(Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd')) + '</span></td></tr></table>' +
    '<table><tr><th style="width:130px">Klien</th><td>' + esc_(r.klien || '-') + '</td></tr>' +
    '<tr><th>Acara</th><td>' + esc_(r.judul) + ' <span class="k">(' + esc_(JENIS[jenis].label) + ')</span></td></tr>' +
    (r.detail ? '<tr><th>' + esc_(JENIS[jenis].detail_label) + '</th><td>' + esc_(r.detail) + '</td></tr>' : '') +
    '<tr><th>Tanggal</th><td>' + esc_(tgl) + (jam ? ' · ' + esc_(jam) : '') + '</td></tr>' +
    '<tr><th>Lokasi</th><td>' + esc_(r.lokasi || '-') + '</td></tr></table>' +
    (alat ? '<table><tr><th>Peralatan</th><th class="c">Jumlah</th></tr>' + alat + '</table>' : '') +
    '<div class="tot">TOTAL: ' + esc_(rupiah_(r.harga)) + '</div>' +
    (r.catatan ? '<p class="k">Catatan: ' + esc_(r.catatan) + '</p>' : '') +
    '<p>' + esc_(cfg.catatan_nota) + '</p>' +
    '<table class="tt"><tr><td>Hormat kami<div class="gr">' + esc_(cfg.nama_usaha) + '</div></td><td class="sela"></td><td>Penerima<div class="gr">' + (esc_(r.klien) || '&nbsp;') + '</div></td></tr></table>' +
    '</body></html>';
}

/** Buat (atau tampilkan ulang) nota otomatis. */
function aksiNotaBuat(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var r = denganKunci(function () { return pastikanNomor_(jenis, p.id); });
  catatLog(user.username, 'buat_nota', JENIS[jenis].sheet, r.id, 'Nota ' + r.nota_no);
  return { html: notaHtml_(r, jenis), event: keEvent_(r, user, petaAlat_()) };
}

/** Nota dalam bentuk PDF (base64) untuk diunduh. */
function aksiNotaPdf(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var r = denganKunci(function () { return pastikanNomor_(jenis, p.id); });
  var pdf = Utilities.newBlob(notaHtml_(r, jenis), 'text/html', 'nota.html').getAs('application/pdf');
  return { nama: 'Nota-' + r.nota_no.replace(/\//g, '-') + '.pdf', data: Utilities.base64Encode(pdf.getBytes()) };
}

// --- Foto nota -------------------------------------------------------------

/** Periksa tanda awal file (magic bytes) agar yang diunggah benar-benar gambar. */
function jenisGambar_(b) {
  if (b.length > 12 && (b[0] & 255) === 0xFF && (b[1] & 255) === 0xD8 && (b[2] & 255) === 0xFF) return 'image/jpeg';
  if (b.length > 12 && (b[0] & 255) === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return '';
}

/** p = { jenis, id, data (base64 tanpa awalan) }. Maks 5 foto, 2 MB per foto. */
function aksiNotaUpload(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  if (typeof p.data !== 'string' || !/^[A-Za-z0-9+\/=\s]+$/.test(p.data)) throw new AppError('Data foto tidak valid.');
  if (p.data.length > APP.MAKS_FOTO_BYTE * 1.4) throw new AppError('Foto lebih dari 2 MB.');
  var bytes = Utilities.base64Decode(p.data);
  if (bytes.length > APP.MAKS_FOTO_BYTE) throw new AppError('Foto lebih dari 2 MB.');
  var mime = jenisGambar_(bytes);
  if (!mime) throw new AppError('File harus berupa gambar JPG, PNG, atau WebP.');
  var ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mime];

  var r = denganKunci(function () {
    var row = pastikanNomor_(jenis, p.id);
    var foto = parseJson_(row.nota_foto, []);
    if (foto.length >= APP.MAKS_FOTO) throw new AppError('Maksimal ' + APP.MAKS_FOTO + ' foto per nota.');
    var nama = row.nota_no.replace(/\//g, '-') + '_' + (foto.length + 1) + '_' + Date.now() + '.' + ext;
    var file = DriveApp.getFolderById(prop_('NOTA_FOLDER_ID')).createFile(Utilities.newBlob(bytes, mime, nama));
    foto.push(file.getId());
    row.nota_foto = JSON.stringify(foto);
    row.diubah = sekarang_();
    ubahBaris(JENIS[jenis].sheet, row._baris, row);
    return row;
  });
  catatLog(user.username, 'upload_foto_nota', JENIS[jenis].sheet, r.id, 'Foto nota ' + r.nota_no);
  return { event: keEvent_(r, user, petaAlat_()) };
}

/** Ambil satu foto (base64) berdasarkan urutan. File Drive tetap privat. */
function aksiNotaFotoGet(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var r = ambilJadwal_(jenis, p.id);
  var foto = parseJson_(r.nota_foto, []);
  var i = angka_(p.indeks, 'Nomor foto', 0, 100);
  if (i >= foto.length) throw new AppError('Foto tidak ada.');
  var blob = DriveApp.getFileById(foto[i]).getBlob();
  return { mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}

function aksiNotaFotoHapus(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var idx = angka_(p.indeks, 'Nomor foto', 0, 100);
  var res = denganKunci(function () {
    var row = ambilJadwal_(jenis, p.id);
    var foto = parseJson_(row.nota_foto, []);
    if (idx >= foto.length) throw new AppError('Foto tidak ada.');
    var fid = foto.splice(idx, 1)[0];
    row.nota_foto = JSON.stringify(foto);
    row.diubah = sekarang_();
    ubahBaris(JENIS[jenis].sheet, row._baris, row);
    return { row: row, fid: fid };
  });
  try { DriveApp.getFileById(res.fid).setTrashed(true); } catch (e) { console.error('Foto tidak bisa dihapus: ' + e); }
  catatLog(user.username, 'hapus_foto_nota', JENIS[jenis].sheet, res.row.id, 'Hapus foto nota ' + res.row.nota_no);
  return { event: keEvent_(res.row, user, petaAlat_()) };
}
