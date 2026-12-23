/**
 * GajiVj.gs — gaji VJ per acara videotron. Diatur admin; akun VJ hanya melihat gajinya sendiri
 * (nama akunnya harus sama dengan nama VJ, huruf besar/kecil tidak dibedakan).
 * Satu jadwal videotron = satu VJ = paling banyak satu baris di tab gaji_vj. Besar gaji bisa berbeda tiap acara.
 * Dibayar per acara atau beberapa acara sekaligus. dibayar_tgl kosong = belum dibayar.
 * Sengaja terpisah: tidak ikut dihitung di menu Keuangan, dan tidak dikirim bersama data jadwal.
 */

/** Jadwal vl yang hanya lighting, sound, atau rigging tidak memakai VJ. */
function pakaiVj_(r) {
  var t = parseJson_(r.teknis, {});
  return !!t.videotron || !(t.lighting || t.sound || t.rigging);
}

function petaGaji_() {
  var p = {};
  bacaTabel_('gaji_vj').forEach(function (g) { p[g.jadwal_id] = g; });
  return p;
}

/** Daftar VJ (tab vj) ditambah nama yang hanya ada di catatan gaji lama. aktif = 0: tidak dipakai lagi. */
function daftarVj_(gaji) {
  var ada = {}, l = bacaTabel_('vj').map(function (v) {
    ada[v.nama.toLowerCase()] = 1;
    return { id: v.id, nama: v.nama, hp: v.hp, luar: v.luar === 1, aktif: v.aktif === 1 };
  });
  gaji.forEach(function (g) {
    var k = g.vj.toLowerCase();
    if (!ada[k]) { ada[k] = 1; l.push({ id: '', nama: g.vj, hp: '', luar: false, aktif: true }); }
  });
  return l.sort(function (a, b) { return a.luar - b.luar || a.nama.localeCompare(b.nama); });
}

/** Tulisan nama yang sudah ada di daftar; nama baru langsung didaftarkan. Di dalam kunci. */
function namaVj_(nama) {
  var v = daftarVj_(bacaTabel_('gaji_vj')).filter(function (x) { return x.nama.toLowerCase() === nama.toLowerCase(); })[0];
  if (v && v.id) return v.nama;
  tambahBaris_('vj', { id: idBaru_('VJ'), nama: v ? v.nama : nama, hp: '', luar: 0, aktif: 1 });
  return v ? v.nama : nama;
}

/** p = { lama: nama sekarang (kosong = VJ baru), nama, hp, luar, aktif }. Ganti nama ikut mengganti catatan gajinya. */
function aksiVjSimpan_(user, p) {
  var d = { nama: teks_(p.nama, 'Nama VJ', 60, true), hp: hp_(p.hp), luar: p.luar === true ? 1 : 0, aktif: p.aktif === false ? 0 : 1 };
  var lama = teks_(p.lama, 'Nama VJ', 60, false).toLowerCase();
  denganKunci_(function () {
    var gaji = bacaTabel_('gaji_vj'), semua = daftarVj_(gaji), kini = semua.filter(function (v) { return v.nama.toLowerCase() === lama; })[0];
    if (lama && !kini) throw new AppError('VJ tidak ditemukan.');
    if (semua.some(function (v) { return v !== kini && v.nama.toLowerCase() === d.nama.toLowerCase(); })) throw new AppError('Nama VJ ini sudah ada di daftar.');
    if (!d.aktif && gaji.some(function (g) { return g.vj.toLowerCase() === lama && !g.dibayar_tgl; })) throw new AppError('VJ ini masih punya gaji yang belum dibayar.');
    var baris = kini && kini.id ? cariId_('vj', 'id', kini.id) : null;
    d.id = baris ? baris.id : idBaru_('VJ');
    if (baris) ubahBaris_('vj', baris._baris, d); else tambahBaris_('vj', d);
    if (kini && kini.nama !== d.nama) gaji.forEach(function (g) {
      if (g.vj.toLowerCase() === lama) { g.vj = d.nama; ubahBaris_('gaji_vj', g._baris, g); }
    });
  });
  catatLog_(user.username, lama ? 'ubah_vj' : 'tambah_vj', 'vj', d.id, d.nama + (d.aktif ? '' : ' (tidak dipakai lagi)'));
  return { ok: true };
}

/** p = { vj, daftar: [{ id: id jadwal, gaji }] }. Beri satu VJ beberapa acara sekaligus, masing-masing dengan gajinya. */
function aksiGajiPilih_(user, p) {
  var vj = teks_(p.vj, 'Nama VJ', 60, true), isi = {}, total = 0;
  if (!Array.isArray(p.daftar) || !p.daftar.length) throw new AppError('Pilih dulu acaranya.');
  if (p.daftar.length > 100) throw new AppError('Terlalu banyak acara sekaligus.');
  p.daftar.forEach(function (x) { isi[String(x && x.id || '')] = angka_(x && x.gaji, 'Gaji', 0, 1000000000); });
  denganKunci_(function () {
    var jadwal = {}, gaji = petaGaji_();
    bacaTabel_(JENIS.vl.sheet).forEach(function (r) { jadwal[r.id] = r; });
    Object.keys(isi).forEach(function (id) {
      if (!jadwal.hasOwnProperty(id)) throw new AppError('Ada jadwal yang sudah tidak ada. Buka ulang halaman ini.');
      if (gaji[id]) throw new AppError('Acara "' + jadwal[id].judul + '" sudah punya VJ. Buka ulang halaman ini.');
    });
    vj = namaVj_(vj);
    Object.keys(isi).forEach(function (id) {
      total += isi[id];
      tambahBaris_('gaji_vj', { id: idBaru_('G'), jadwal_id: id, vj: vj, gaji: isi[id], dibayar_tgl: '', catatan: '', dibuat_oleh: user.username, dibuat: sekarang_(), diubah: sekarang_() });
    });
  });
  catatLog_(user.username, 'isi_gaji_vj', 'gaji_vj', Object.keys(isi).join(', '), 'Gaji VJ ' + vj + ': ' + Object.keys(isi).length + ' acara (' + total + ')');
  return { ok: true };
}

/** p = { bulan: periode }. Acara videotron di periode itu dan gajinya, serta bulan lain yang gajinya belum dibayar. */
function aksiGajiList_(user, p) {
  var bulan = cekPeriode_(p.bulan);
  var gaji = petaGaji_(), acara = [], lain = {};
  var sendiri = user.role === 'vj' ? String(user.username).toLowerCase() : ''; // kosong = semua VJ
  function milik(nama) { return !sendiri || String(nama).toLowerCase() === sendiri; }
  bacaTabel_(JENIS.vl.sheet).forEach(function (r) {
    var g = gaji[r.id], bln = r.tanggal_mulai.slice(0, 7);
    if (sendiri && !(g && milik(g.vj))) return;
    if (r.status === 'batal' ? !(g && g.dibayar_tgl) : !g && !pakaiVj_(r)) return;
    if (diPeriode_(bln, bulan)) {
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
    vj: daftarVj_(Object.keys(gaji).map(function (k) { return gaji[k]; })).filter(function (v) { return milik(v.nama); })
  };
}

/** p = { id: id jadwal, vj, gaji, catatan }. Nama dan gaji kosong = hapus catatan. */
function aksiGajiSimpan_(user, p) {
  var d = { vj: teks_(p.vj, 'Nama VJ', 60, false), gaji: angka_(p.gaji, 'Gaji', 0, 1000000000), catatan: teks_(p.catatan, 'Catatan', 200, false) };
  if (!d.vj && (d.gaji || d.catatan)) throw new AppError('Nama VJ wajib diisi.');
  var r = denganKunci_(function () {
    var row = ambilJadwal_('vl', p.id), g = petaGaji_()[row.id];
    if (g && g.dibayar_tgl) throw new AppError('Gaji ini sudah ditandai dibayar. Batalkan dulu tandanya kalau mau mengubah.');
    if (!d.vj) { if (g) hapusBaris_('gaji_vj', g._baris); return row; }
    d.vj = namaVj_(d.vj); // "budi" dan "Budi" tidak dihitung sebagai dua orang
    var baris = {
      id: g ? g.id : idBaru_('G'), jadwal_id: row.id, vj: d.vj, gaji: d.gaji, dibayar_tgl: '', catatan: d.catatan,
      dibuat_oleh: g ? g.dibuat_oleh : user.username, dibuat: g ? g.dibuat : sekarang_(), diubah: sekarang_()
    };
    if (g) ubahBaris_('gaji_vj', g._baris, baris); else tambahBaris_('gaji_vj', baris);
    return row;
  });
  catatLog_(user.username, 'isi_gaji_vj', 'gaji_vj', r.id, (d.vj ? 'Gaji VJ ' + d.vj + ' (' + d.gaji + '): ' : 'Kosongkan gaji VJ: ') + r.judul);
  return { ok: true };
}

/** p = { ids: [id jadwal], tanggal, total }. total = jumlah yang dilihat pengguna; ditolak kalau datanya sudah berubah. */
function aksiGajiBayar_(user, p) {
  var tgl = tanggal_(p.tanggal, 'Tanggal bayar', true), ids = {};
  if (!Array.isArray(p.ids) || !p.ids.length) throw new AppError('Pilih dulu acara yang gajinya dibayar.');
  if (p.ids.length > 200) throw new AppError('Terlalu banyak acara sekaligus.');
  p.ids.forEach(function (id) { ids[String(id)] = true; });
  var hasil = denganKunci_(function () {
    var peta = petaGaji_(), total = 0, nama = {}, daftar = Object.keys(ids).map(function (id) {
      var g = peta.hasOwnProperty(id) ? peta[id] : null;
      if (!g || !g.gaji) throw new AppError('Ada acara yang gajinya belum diisi.');
      if (g.dibayar_tgl) throw new AppError('Ada gaji yang sudah ditandai dibayar. Buka ulang halaman ini.');
      total += g.gaji;
      nama[g.vj] = 1;
      return g;
    });
    if (total !== Number(p.total)) throw new AppError('Jumlah gaji baru saja berubah. Buka ulang halaman ini lalu periksa lagi.');
    daftar.forEach(function (g) { g.dibayar_tgl = tgl; g.diubah = sekarang_(); ubahBaris_('gaji_vj', g._baris, g); });
    return { total: total, jumlah: daftar.length, nama: Object.keys(nama).join(', ') };
  });
  catatLog_(user.username, 'bayar_gaji_vj', 'gaji_vj', Object.keys(ids).join(', '), 'Bayar gaji VJ ' + hasil.nama + ': ' + hasil.jumlah + ' acara (' + hasil.total + ')');
  return hasil;
}

/** p = { id: id jadwal }. Tandai lagi sebagai belum dibayar. */
function aksiGajiBatal_(user, p) {
  var g = denganKunci_(function () {
    var x = cariId_('gaji_vj', 'jadwal_id', String(p.id || ''));
    if (!x || !x.dibayar_tgl) throw new AppError('Gaji ini belum ditandai dibayar.');
    x.dibayar_tgl = '';
    x.diubah = sekarang_();
    ubahBaris_('gaji_vj', x._baris, x);
    return x;
  });
  catatLog_(user.username, 'batal_bayar_gaji_vj', 'gaji_vj', g.jadwal_id, 'Batalkan tanda dibayar: VJ ' + g.vj + ' (' + g.gaji + ')');
  return { ok: true };
}

/** Buang catatan gaji milik jadwal yang dihapus. Panggil di dalam kunci, setelah cekBolehHapus_. */
function hapusGaji_(idJadwal) {
  var g = cariId_('gaji_vj', 'jadwal_id', idJadwal);
  if (g) hapusBaris_('gaji_vj', g._baris);
}
