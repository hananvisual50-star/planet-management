/**
 * GajiVj.gs — gaji VJ per acara videotron. Hanya admin (lihat rute_ di Main.gs).
 * Satu jadwal videotron = satu VJ = paling banyak satu baris di tab gaji_vj. Besar gaji bisa berbeda tiap acara.
 * Dibayar per acara atau beberapa acara sekaligus. dibayar_tgl kosong = belum dibayar.
 * Sengaja terpisah: tidak ikut dihitung di menu Keuangan, dan tidak dikirim bersama data jadwal.
 */

/** Jadwal videotron; jadwal vl yang hanya lighting tidak memakai VJ. */
function pakaiVj_(r) {
  var t = parseJson_(r.teknis, {});
  return !!t.videotron || !t.lighting;
}

function petaGaji_() {
  var p = {};
  bacaTabel('gaji_vj').forEach(function (g) { p[g.jadwal_id] = g; });
  return p;
}

/** p = { bulan: 'YYYY-MM' }. Acara videotron bulan itu dan gajinya, serta bulan lain yang gajinya belum dibayar. */
function aksiGajiList(user, p) {
  var bulan = String(p.bulan || '');
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(bulan)) throw new AppError('Bulan tidak valid.');
  var gaji = petaGaji_(), acara = [], lain = {}, nama = {};
  bacaTabel(JENIS.vl.sheet).forEach(function (r) {
    var g = gaji[r.id], bln = r.tanggal_mulai.slice(0, 7);
    if (g && g.vj) nama[g.vj.toLowerCase()] = g.vj;
    if (r.status === 'batal' ? !(g && g.dibayar_tgl) : !g && !pakaiVj_(r)) return;
    if (bln === bulan) {
      acara.push({
        id: r.id, judul: r.judul, tanggal_mulai: r.tanggal_mulai, tanggal_selesai: r.tanggal_selesai, waktu: r.waktu,
        jam_mulai: r.jam_mulai, jam_selesai: r.jam_selesai, lokasi: r.lokasi, status: r.status,
        vj: g ? g.vj : '', gaji: g ? g.gaji : 0, dibayar_tgl: g ? g.dibayar_tgl : '', catatan: g ? g.catatan : ''
      });
    } else if (g && g.gaji && !g.dibayar_tgl) {
      lain[bln] = lain[bln] || { bulan: bln, jumlah: 0, total: 0 };
      lain[bln].jumlah++;
      lain[bln].total += g.gaji;
    }
  });
  return {
    bulan: bulan, hariIni: hariIni_(), acara: acara.sort(urutWaktu_),
    lain: Object.keys(lain).sort().map(function (b) { return lain[b]; }),
    nama: Object.keys(nama).sort().map(function (n) { return nama[n]; })
  };
}

/** p = { id: id jadwal, vj, gaji, catatan }. Nama dan gaji kosong = hapus catatan. */
function aksiGajiSimpan(user, p) {
  var d = { vj: teks_(p.vj, 'Nama VJ', 60, false), gaji: angka_(p.gaji, 'Gaji', 0, 1000000000), catatan: teks_(p.catatan, 'Catatan', 200, false) };
  if (!d.vj && (d.gaji || d.catatan)) throw new AppError('Nama VJ wajib diisi.');
  var r = denganKunci(function () {
    var row = ambilJadwal_('vl', p.id), g = petaGaji_()[row.id];
    if (g && g.dibayar_tgl) throw new AppError('Gaji ini sudah ditandai dibayar. Batalkan dulu tandanya kalau mau mengubah.');
    if (!d.vj) { if (g) hapusBaris('gaji_vj', g._baris); return row; }
    // Samakan tulisan nama dengan yang sudah ada, supaya "budi" dan "Budi" tidak dihitung sebagai dua orang
    bacaTabel('gaji_vj').forEach(function (x) { if (x.id !== (g && g.id) && x.vj.toLowerCase() === d.vj.toLowerCase()) d.vj = x.vj; });
    var baris = {
      id: g ? g.id : idBaru('G'), jadwal_id: row.id, vj: d.vj, gaji: d.gaji, dibayar_tgl: '', catatan: d.catatan,
      dibuat_oleh: g ? g.dibuat_oleh : user.username, dibuat: g ? g.dibuat : sekarang_(), diubah: sekarang_()
    };
    if (g) ubahBaris('gaji_vj', g._baris, baris); else tambahBaris('gaji_vj', baris);
    return row;
  });
  catatLog(user.username, 'isi_gaji_vj', 'gaji_vj', r.id, (d.vj ? 'Gaji VJ ' + d.vj + ' (' + d.gaji + '): ' : 'Kosongkan gaji VJ: ') + r.judul);
  return { ok: true };
}

/** p = { ids: [id jadwal], tanggal, total }. total = jumlah yang dilihat pengguna; ditolak kalau datanya sudah berubah. */
function aksiGajiBayar(user, p) {
  var tgl = tanggal_(p.tanggal, 'Tanggal bayar', true), ids = {};
  if (!Array.isArray(p.ids) || !p.ids.length) throw new AppError('Pilih dulu acara yang gajinya dibayar.');
  if (p.ids.length > 200) throw new AppError('Terlalu banyak acara sekaligus.');
  p.ids.forEach(function (id) { ids[String(id)] = true; });
  var hasil = denganKunci(function () {
    var peta = petaGaji_(), total = 0, nama = {}, daftar = Object.keys(ids).map(function (id) {
      var g = peta.hasOwnProperty(id) ? peta[id] : null;
      if (!g || !g.gaji) throw new AppError('Ada acara yang gajinya belum diisi.');
      if (g.dibayar_tgl) throw new AppError('Ada gaji yang sudah ditandai dibayar. Buka ulang halaman ini.');
      total += g.gaji;
      nama[g.vj] = 1;
      return g;
    });
    if (total !== Number(p.total)) throw new AppError('Jumlah gaji baru saja berubah. Buka ulang halaman ini lalu periksa lagi.');
    daftar.forEach(function (g) { g.dibayar_tgl = tgl; g.diubah = sekarang_(); ubahBaris('gaji_vj', g._baris, g); });
    return { total: total, jumlah: daftar.length, nama: Object.keys(nama).join(', ') };
  });
  catatLog(user.username, 'bayar_gaji_vj', 'gaji_vj', Object.keys(ids).join(', '), 'Bayar gaji VJ ' + hasil.nama + ': ' + hasil.jumlah + ' acara (' + hasil.total + ')');
  return hasil;
}

/** p = { id: id jadwal }. Tandai lagi sebagai belum dibayar. */
function aksiGajiBatal(user, p) {
  var g = denganKunci(function () {
    var x = cariId('gaji_vj', 'jadwal_id', String(p.id || ''));
    if (!x || !x.dibayar_tgl) throw new AppError('Gaji ini belum ditandai dibayar.');
    x.dibayar_tgl = '';
    x.diubah = sekarang_();
    ubahBaris('gaji_vj', x._baris, x);
    return x;
  });
  catatLog(user.username, 'batal_bayar_gaji_vj', 'gaji_vj', g.jadwal_id, 'Batalkan tanda dibayar: VJ ' + g.vj + ' (' + g.gaji + ')');
  return { ok: true };
}

/** Buang catatan gaji milik jadwal yang dihapus. Panggil di dalam kunci, setelah cekBolehHapus_. */
function hapusGaji_(idJadwal) {
  var g = cariId('gaji_vj', 'jadwal_id', idJadwal);
  if (g) hapusBaris('gaji_vj', g._baris);
}
