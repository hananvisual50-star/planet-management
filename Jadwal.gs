/**
 * Jadwal.gs — validasi input, izin per peran, kalender, simpan/hapus jadwal,
 * cek bentrok, dan daftar alat + ketersediaan.
 */

// --- Izin ------------------------------------------------------------------

function bisaEdit_(user, jenis) {
  return user.role === 'admin' || user.role === JENIS[jenis].role;
}
function bisaAlat_(user) {
  return user.role === 'admin' || user.role === 'editor_vl';
}
function wajibEdit_(user, jenis) {
  if (!bisaEdit_(user, jenis)) throw new AppError('Anda tidak punya izin untuk jenis jadwal ini.');
}
function cekJenis_(jenis) {
  if (typeof jenis !== 'string' || !JENIS.hasOwnProperty(jenis)) throw new AppError('Jenis jadwal tidak valid.');
  return jenis;
}

// --- Validasi input (semua dicek di server, jangan percaya frontend) -------

function teks_(nilai, label, maks, wajib) {
  var s = (nilai === null || nilai === undefined ? '' : String(nilai)).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (wajib && !s) throw new AppError(label + ' wajib diisi.');
  if (s.length > maks) throw new AppError(label + ' maksimal ' + maks + ' karakter.');
  return s;
}

function tanggal_(nilai, label, wajib) {
  var s = String(nilai || '').trim();
  if (!s) {
    if (wajib) throw new AppError(label + ' wajib diisi.');
    return '';
  }
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new AppError(label + ' tidak valid.');
  var y = +m[1], mo = +m[2], d = +m[3], dt = new Date(y, mo - 1, d);
  if (y < 2000 || y > 2100 || dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) {
    throw new AppError(label + ' tidak valid.');
  }
  return s;
}

function jam_(nilai, label) {
  var s = String(nilai || '').trim();
  if (!s) return '';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw new AppError(label + ' harus format JJ:MM.');
  return s;
}

function angka_(nilai, label, min, maks) {
  if (nilai === '' || nilai === null || nilai === undefined) return min;
  var n = Number(nilai);
  if (!isFinite(n) || Math.floor(n) !== n || n < min || n > maks) throw new AppError(label + ' harus bilangan bulat ' + min + '–' + maks + '.');
  return n;
}

function parseJson_(s, bawaan) {
  try { var v = JSON.parse(s); return v === null || v === undefined ? bawaan : v; } catch (e) { return bawaan; }
}

function crewArr_(csv) {
  return String(csv || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
}

/** Bersihkan & validasi data jadwal dari frontend. */
function bersihkanJadwal_(jenis, d) {
  if (!d || typeof d !== 'object') throw new AppError('Data tidak valid.');
  var meta = JENIS[jenis];
  var mulai = tanggal_(d.tanggal_mulai, 'Tanggal mulai', true);
  var selesai = tanggal_(d.tanggal_selesai, 'Tanggal selesai', false) || mulai;
  if (selesai < mulai) throw new AppError('Tanggal selesai tidak boleh sebelum tanggal mulai.');

  var crew = Array.isArray(d.crew) ? d.crew : crewArr_(d.crew);
  var seen = {}, crewOk = [];
  crew.forEach(function (c) {
    var n = teks_(c, 'Nama crew', 40, false).replace(/,/g, ' ');
    if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; crewOk.push(n); }
  });
  if (crewOk.length > 20) throw new AppError('Crew maksimal 20 orang.');

  var alatOk = [];
  if (meta.pakai_alat && Array.isArray(d.alat)) {
    if (d.alat.length > 60) throw new AppError('Terlalu banyak jenis alat.');
    var peta = {};
    bacaTabel('alat').forEach(function (a) { peta[a.id] = a; });
    var dipakai = {};
    d.alat.forEach(function (x) {
      var id = String(x && x.id || '');
      if (!peta[id]) throw new AppError('Alat tidak ditemukan di daftar.');
      if (dipakai[id]) throw new AppError('Alat "' + peta[id].nama + '" terdaftar dua kali.');
      dipakai[id] = 1;
      alatOk.push({ id: id, qty: angka_(x.qty, 'Jumlah alat', 1, 9999) });
    });
  }

  var status = String(d.status || 'pasti');
  if (JADWAL_STATUS.indexOf(status) < 0) throw new AppError('Status tidak valid.');

  return {
    tanggal_mulai: mulai,
    tanggal_selesai: selesai,
    judul: teks_(d.judul, 'Judul acara', 120, true),
    klien: teks_(d.klien, 'Nama klien', 80, false),
    lokasi: teks_(d.lokasi, 'Lokasi', 150, false),
    jam_mulai: jam_(d.jam_mulai, 'Jam mulai'),
    jam_selesai: jam_(d.jam_selesai, 'Jam selesai'),
    detail: teks_(d.detail, meta.detail_label, 150, meta.detail_wajib),
    crew: crewOk,
    alat: alatOk,
    harga: angka_(d.harga, 'Harga', 0, 100000000000),
    catatan: teks_(d.catatan, 'Catatan', 500, false),
    status: status
  };
}

// --- Baca & susun data -----------------------------------------------------

function semuaJadwal_() {
  var out = [];
  Object.keys(JENIS).forEach(function (j) {
    bacaTabel(JENIS[j].sheet).forEach(function (r) { r._jenis = j; out.push(r); });
  });
  return out;
}

function petaAlat_() {
  var p = {};
  bacaTabel('alat').forEach(function (a) { p[a.id] = a; });
  return p;
}

/** Bentuk objek acara yang dikirim ke frontend. Crew tidak melihat harga. */
function keEvent_(r, user, alatMap) {
  var alat = parseJson_(r.alat, []).map(function (x) {
    return { id: x.id, qty: x.qty, nama: alatMap[x.id] ? alatMap[x.id].nama : '(alat dihapus)' };
  });
  var ev = {
    id: r.id, jenis: r._jenis, tanggal_mulai: r.tanggal_mulai, tanggal_selesai: r.tanggal_selesai,
    judul: r.judul, klien: r.klien, lokasi: r.lokasi, jam_mulai: r.jam_mulai, jam_selesai: r.jam_selesai,
    detail: r.detail, crew: crewArr_(r.crew), alat: alat, catatan: r.catatan, status: r.status,
    nota_no: r.nota_no, fotoCount: parseJson_(r.nota_foto, []).length, dibuat_oleh: r.dibuat_oleh
  };
  if (user.role !== 'crew') ev.harga = r.harga;
  return ev;
}

function ambilJadwal_(jenis, id) {
  cekJenis_(jenis);
  var r = cariId(JENIS[jenis].sheet, 'id', String(id || ''));
  if (!r) throw new AppError('Jadwal tidak ditemukan.');
  r._jenis = jenis;
  return r;
}

/** Acara yang beririsan dengan bulan "YYYY-MM". */
function aksiKalender(user, p) {
  var m = /^(\d{4})-(\d{2})$/.exec(String(p.bulan || ''));
  if (!m || +m[2] < 1 || +m[2] > 12) throw new AppError('Bulan tidak valid.');
  var awal = m[1] + '-' + m[2] + '-01';
  var akhir = m[1] + '-' + m[2] + '-' + ('0' + new Date(+m[1], +m[2], 0).getDate()).slice(-2);
  var am = petaAlat_();
  var hasil = semuaJadwal_().filter(function (r) {
    return r.tanggal_mulai <= akhir && r.tanggal_selesai >= awal;
  }).map(function (r) { return keEvent_(r, user, am); });
  hasil.sort(function (a, b) {
    return (a.tanggal_mulai + a.jam_mulai).localeCompare(b.tanggal_mulai + b.jam_mulai);
  });
  return { events: hasil };
}

// --- Cek bentrok -----------------------------------------------------------

function menit_(j) { var p = j.split(':'); return +p[0] * 60 + +p[1]; }

/** Dua jadwal yang tanggalnya beririsan: apakah jamnya juga bertabrakan? */
function jamBertabrakan_(a, b) {
  if (!(a.jam_mulai && a.jam_selesai && b.jam_mulai && b.jam_selesai)) return true;
  if (a.tanggal_mulai !== a.tanggal_selesai || b.tanggal_mulai !== b.tanggal_selesai || a.tanggal_mulai !== b.tanggal_mulai) return true;
  var a1 = menit_(a.jam_mulai), a2 = menit_(a.jam_selesai), b1 = menit_(b.jam_mulai), b2 = menit_(b.jam_selesai);
  if (a2 <= a1) a2 += 1440;
  if (b2 <= b1) b2 += 1440;
  return a1 < b2 && b1 < a2;
}

function tanggalIrisan_(a, b) {
  return a.tanggal_mulai <= b.tanggal_selesai && b.tanggal_mulai <= a.tanggal_selesai;
}

/**
 * Cari bentrok untuk jadwal baru/yang diedit: crew sama, talent sama, alat melebihi stok.
 * Jadwal berstatus "batal" diabaikan.
 */
function cariBentrok_(jenis, baru, idAbaikan) {
  var peringatan = [];
  if (baru.status === 'batal') return peringatan;
  var am = petaAlat_();
  var crewBaru = {};
  baru.crew.forEach(function (c) { crewBaru[c.toLowerCase()] = c; });
  var pakaiLain = {}; // id alat → jumlah yang sudah dipakai jadwal lain pada waktu yang sama

  semuaJadwal_().forEach(function (r) {
    if (r.status === 'batal' || r.id === idAbaikan) return;
    if (!tanggalIrisan_(baru, r) || !jamBertabrakan_(baru, r)) return;
    var ket = '«' + r.judul + '» (' + JENIS[r._jenis].label + ', ' + r.tanggal_mulai + (r.tanggal_selesai !== r.tanggal_mulai ? ' s/d ' + r.tanggal_selesai : '') + ')';

    crewArr_(r.crew).forEach(function (c) {
      if (crewBaru[c.toLowerCase()]) peringatan.push({ tipe: 'crew', pesan: 'Crew ' + crewBaru[c.toLowerCase()] + ' sudah bertugas di ' + ket + '.' });
    });
    if (jenis === 'talent' && r._jenis === 'talent' && baru.detail && r.detail.toLowerCase() === baru.detail.toLowerCase()) {
      peringatan.push({ tipe: 'talent', pesan: 'Talent ' + baru.detail + ' sudah dibooking di ' + ket + '.' });
    }
    parseJson_(r.alat, []).forEach(function (x) { pakaiLain[x.id] = (pakaiLain[x.id] || 0) + x.qty; });
  });

  baru.alat.forEach(function (x) {
    var a = am[x.id];
    if (!a) return;
    if (a.status !== 'baik') peringatan.push({ tipe: 'alat', pesan: 'Alat ' + a.nama + ' berstatus "' + a.status + '".' });
    var total = (pakaiLain[x.id] || 0) + x.qty;
    if (total > a.jumlah) {
      peringatan.push({ tipe: 'alat', pesan: 'Alat ' + a.nama + ': stok ' + a.jumlah + ', sudah dipakai jadwal lain ' + (pakaiLain[x.id] || 0) + ', Anda butuh ' + x.qty + '.' });
    }
  });
  return peringatan;
}

// --- Simpan / hapus --------------------------------------------------------

/**
 * p = { jenis, id?, data, paksa? }.
 * Jika ada bentrok dan paksa bukan true, tidak disimpan; daftar bentrok dikembalikan untuk dikonfirmasi.
 */
function aksiJadwalSimpan(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var bersih = bersihkanJadwal_(jenis, p.data);
  var idEdit = p.id ? String(p.id) : '';

  var hasil = denganKunci(function () {
    var lama = null;
    if (idEdit) lama = ambilJadwal_(jenis, idEdit);
    var bentrok = cariBentrok_(jenis, bersih, idEdit);
    if (bentrok.length && p.paksa !== true) return { tersimpan: false, bentrok: bentrok };

    var baris = {
      id: lama ? lama.id : idBaru(JENIS[jenis].prefix),
      tanggal_mulai: bersih.tanggal_mulai, tanggal_selesai: bersih.tanggal_selesai,
      judul: bersih.judul, klien: bersih.klien, lokasi: bersih.lokasi,
      jam_mulai: bersih.jam_mulai, jam_selesai: bersih.jam_selesai, detail: bersih.detail,
      crew: bersih.crew.join(', '), alat: JSON.stringify(bersih.alat),
      harga: bersih.harga, catatan: bersih.catatan,
      nota_no: lama ? lama.nota_no : '', nota_foto: lama ? lama.nota_foto : '[]',
      status: bersih.status,
      dibuat_oleh: lama ? lama.dibuat_oleh : user.username,
      dibuat: lama ? lama.dibuat : sekarang_(), diubah: sekarang_()
    };
    if (lama) ubahBaris(JENIS[jenis].sheet, lama._baris, baris); else tambahBaris(JENIS[jenis].sheet, baris);
    return { tersimpan: true, id: baris.id, bentrok: bentrok };
  });

  if (hasil.tersimpan) {
    catatLog(user.username, idEdit ? 'ubah_jadwal' : 'tambah_jadwal', JENIS[jenis].sheet, hasil.id,
      (idEdit ? 'Ubah ' : 'Tambah ') + JENIS[jenis].label + ': ' + bersih.judul + ' (' + bersih.tanggal_mulai + ')' +
      (hasil.bentrok.length ? ' [disimpan walau ada ' + hasil.bentrok.length + ' bentrok]' : ''));
  }
  return hasil;
}

function aksiJadwalHapus(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var info = denganKunci(function () {
    var r = ambilJadwal_(jenis, p.id);
    hapusBaris(JENIS[jenis].sheet, r._baris);
    return r;
  });
  // Foto nota ikut dibuang ke tempat sampah Drive
  parseJson_(info.nota_foto, []).forEach(function (fid) {
    try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) { console.error('Foto tidak bisa dihapus: ' + e); }
  });
  catatLog(user.username, 'hapus_jadwal', JENIS[jenis].sheet, info.id, 'Hapus ' + JENIS[jenis].label + ': ' + info.judul + ' (' + info.tanggal_mulai + ')' + (info.nota_no ? ' nota ' + info.nota_no : ''));
  return { ok: true };
}

// --- Alat & ketersediaan ---------------------------------------------------

/** Daftar alat + berapa yang terpakai pada tanggal tertentu (default hari ini). */
function aksiAlatList(user, p) {
  var tgl = tanggal_(p.tanggal, 'Tanggal', false) || Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd');
  var pakai = {}, siapa = {};
  var pseudo = { tanggal_mulai: tgl, tanggal_selesai: tgl };
  semuaJadwal_().forEach(function (r) {
    if (r.status === 'batal' || !tanggalIrisan_(pseudo, r)) return;
    parseJson_(r.alat, []).forEach(function (x) {
      pakai[x.id] = (pakai[x.id] || 0) + x.qty;
      (siapa[x.id] = siapa[x.id] || []).push(r.judul + ' ×' + x.qty);
    });
  });
  var daftar = bacaTabel('alat').map(function (a) {
    var terpakai = pakai[a.id] || 0;
    return {
      id: a.id, nama: a.nama, kategori: a.kategori, jumlah: a.jumlah, satuan: a.satuan, status: a.status,
      catatan: a.catatan, terpakai: terpakai, sisa: a.status === 'baik' ? Math.max(0, a.jumlah - terpakai) : 0,
      dipakaiUntuk: siapa[a.id] || []
    };
  });
  daftar.sort(function (a, b) { return (a.kategori + a.nama).localeCompare(b.kategori + b.nama); });
  return { tanggal: tgl, alat: daftar };
}

function aksiAlatSimpan(user, p) {
  var status = String(p.status || 'baik');
  if (['baik', 'rusak', 'servis'].indexOf(status) < 0) throw new AppError('Status alat tidak valid.');
  var data = {
    nama: teks_(p.nama, 'Nama alat', 80, true),
    kategori: teks_(p.kategori, 'Kategori', 40, false),
    jumlah: angka_(p.jumlah, 'Jumlah', 0, 100000),
    satuan: teks_(p.satuan, 'Satuan', 20, false) || 'unit',
    status: status,
    catatan: teks_(p.catatan, 'Catatan', 200, false)
  };
  var id = denganKunci(function () {
    var lama = p.id ? cariId('alat', 'id', String(p.id)) : null;
    if (p.id && !lama) throw new AppError('Alat tidak ditemukan.');
    data.id = lama ? lama.id : idBaru('A');
    if (lama) ubahBaris('alat', lama._baris, data); else tambahBaris('alat', data);
    return data.id;
  });
  catatLog(user.username, p.id ? 'ubah_alat' : 'tambah_alat', 'alat', id, data.nama + ' (stok ' + data.jumlah + ', ' + data.status + ')');
  return { id: id };
}

function aksiAlatHapus(user, p) {
  var nama = denganKunci(function () {
    var a = cariId('alat', 'id', String(p.id || ''));
    if (!a) throw new AppError('Alat tidak ditemukan.');
    var terpakai = semuaJadwal_().some(function (r) {
      return parseJson_(r.alat, []).some(function (x) { return x.id === a.id; });
    });
    if (terpakai) throw new AppError('Alat masih tercatat di jadwal. Ubah status menjadi "rusak" atau stok 0 saja, jangan dihapus.');
    hapusBaris('alat', a._baris);
    return a.nama;
  });
  catatLog(user.username, 'hapus_alat', 'alat', String(p.id), nama);
  return { ok: true };
}
