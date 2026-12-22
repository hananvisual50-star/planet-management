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
  if (!bisaEdit_(user, jenis)) throw new AppError('Akun Anda tidak boleh mengubah jenis jadwal ini.');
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

/** Link lokasi: hanya http/https supaya aman dijadikan tautan. */
function link_(nilai) {
  var s = teks_(nilai, 'Link lokasi', 500, false);
  if (s && !/^https?:\/\/[^\s"'<>]+$/i.test(s)) throw new AppError('Link lokasi harus diawali https:// (salin dari Google Maps).');
  return s;
}

/** Nomor WhatsApp disimpan berawalan kode negara (0857... -> 62857...) supaya bisa langsung dipakai wa.me. */
function hp_(nilai) {
  var s = teks_(nilai, 'Nomor WhatsApp', 30, false);
  if (!s) return '';
  var luar = s.charAt(0) === '+', n = s.replace(/[\s().+-]/g, '');
  if (!luar) n = n.replace(/^0/, '62').replace(/^8/, '628');
  n = n.replace(/^620/, '62');
  if (!/^[1-9]\d{8,14}$/.test(n)) throw new AppError('Nomor WhatsApp tidak valid. Contoh: 0857 1234 5678.');
  return n;
}

function bersihkanKebutuhan_(t) {
  t = t && typeof t === 'object' ? t : {};
  var o = {};
  KEBUTUHAN.ya.forEach(function (k) { o[k] = t[k] === true; });
  KEBUTUHAN.teks.forEach(function (k) { o[k] = teks_(t[k], 'Isian kebutuhan', 100, false); });
  return o;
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
    var n = teks_(c, 'Nama kru', 40, false).replace(/,/g, ' ');
    if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; crewOk.push(n); }
  });
  if (crewOk.length > 20) throw new AppError('Kru maksimal 20 orang.');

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
  var waktu = String(d.waktu || '');
  if (waktu && !WAKTU.hasOwnProperty(waktu)) throw new AppError('Waktu acara tidak valid.');
  var peran = jenis === 'talent' ? String(d.peran || 'Artis') : '';
  if (peran && PERAN_ARTIS.indexOf(peran) < 0) throw new AppError('Pilih Artis atau MC.');

  return {
    tanggal_mulai: mulai,
    tanggal_selesai: selesai,
    judul: teks_(d.judul, 'Nama acara', 120, true),
    waktu: waktu,
    link_peta: link_(d.link_peta),
    teknis: jenis === 'vl' ? bersihkanKebutuhan_(d.teknis) : {},
    peran: peran,
    klien: teks_(d.klien, 'Nama pemesan', 80, false),
    hp: hp_(d.hp),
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

/** Bentuk objek acara yang dikirim ke frontend. Crew tidak melihat harga dan nomor WhatsApp pemesan. */
function keEvent_(r, user, alatMap, bayarMap) {
  var alat = parseJson_(r.alat, []).map(function (x) {
    return { id: x.id, qty: x.qty, nama: alatMap[x.id] ? alatMap[x.id].nama : '(alat dihapus)' };
  });
  var ev = {
    id: r.id, jenis: r._jenis, tanggal_mulai: r.tanggal_mulai, tanggal_selesai: r.tanggal_selesai,
    judul: r.judul, klien: r.klien, lokasi: r.lokasi, jam_mulai: r.jam_mulai, jam_selesai: r.jam_selesai,
    detail: r.detail, crew: crewArr_(r.crew), alat: alat, catatan: r.catatan, status: r.status,
    fotoCount: parseJson_(r.nota_foto, []).length, dibuat_oleh: r.dibuat_oleh,
    waktu: r.waktu, link_peta: r.link_peta, teknis: parseJson_(r.teknis, {}), sumber: r.sumber, peran: r.peran
  };
  if (user.role !== 'crew') {
    ev.hp = r.hp;
    ev.harga = r.harga;
    ev.nota_no = r.nota_no;
    ev.dibayar = (bayarMap || petaBayar_())[r.id] || 0;
  }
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
  var am = petaAlat_(), bm = user.role === 'crew' ? {} : petaBayar_();
  var semua = semuaJadwal_();
  var hasil = semua.filter(function (r) {
    return r.tanggal_mulai <= akhir && r.tanggal_selesai >= awal;
  }).map(function (r) { return keEvent_(r, user, am, bm); });
  hasil.sort(urutWaktu_);
  return { events: hasil, ringkas: ringkasan_(user, semua, am, bm) };
}

function urutWaktu_(a, b) {
  return (a.tanggal_mulai + rentang_(a)[0]).localeCompare(b.tanggal_mulai + rentang_(b)[0]);
}

/** Daftar jadwal: yang akan datang, atau yang sudah lewat (lewat = true). p.jenis boleh kosong = semua. */
function aksiJadwalList(user, p) {
  var ini = Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd');
  var jenis = p.jenis ? cekJenis_(p.jenis) : '';
  var am = petaAlat_(), bm = user.role === 'crew' ? {} : petaBayar_();
  var hasil = semuaJadwal_().filter(function (r) {
    return (!jenis || r._jenis === jenis) && (p.lewat === true ? r.tanggal_selesai < ini : r.tanggal_selesai >= ini);
  });
  hasil.sort(urutWaktu_);
  if (p.lewat === true) hasil.reverse();
  return { events: hasil.slice(0, 400).map(function (r) { return keEvent_(r, user, am, bm); }), total: hasil.length };
}

/** Isian yang pernah dipakai, untuk pilihan otomatis di form. */
function aksiSaran() {
  var s = { artis: {}, klien: {}, lokasi: {} }, hp = {};
  TUGAS.forEach(function (k) { s[k] = {}; });
  bacaTabel('artis').forEach(function (a) { if (a.aktif === 1) s[a.peran === 'Pemain' ? 'pemain' : 'artis'][a.nama] = 1; });
  semuaJadwal_().forEach(function (r) {
    if (r.klien) s.klien[r.klien] = 1;
    if (r.klien && r.hp) hp[r.klien] = r.hp;
    if (r.lokasi) s.lokasi[r.lokasi] = 1;
    if (r._jenis === 'talent' && r.detail) s.artis[r.detail] = 1;
    if (r._jenis === 'orkes') { var t = parseJson_(r.teknis, {}); TUGAS.forEach(function (k) { if (terisi_(t[k])) s[k][t[k]] = 1; }); }
  });
  Object.keys(s).forEach(function (k) { s[k] = Object.keys(s[k]).sort().slice(0, 200); });
  s.hp = hp; // nama pemesan -> nomor WhatsApp terakhir
  return s;
}

// --- Cek bentrok -----------------------------------------------------------

function menit_(j) { var p = j.split(':'); return +p[0] * 60 + +p[1]; }

/** [mulai, selesai] dari jam yang diisi, atau perkiraan dari Pagi/Siang/Malam. Kosong bila keduanya tidak ada. */
function rentang_(r) {
  if (r.jam_mulai && r.jam_selesai) return [r.jam_mulai, r.jam_selesai];
  return WAKTU[r.waktu] || [r.jam_mulai || '', ''];
}

/** Dua jadwal yang tanggalnya beririsan: apakah jamnya juga bertabrakan? */
function jamBertabrakan_(a, b) {
  var ra = rentang_(a), rb = rentang_(b);
  if (!ra[1] || !rb[1]) return true;
  if (a.tanggal_mulai !== a.tanggal_selesai || b.tanggal_mulai !== b.tanggal_selesai || a.tanggal_mulai !== b.tanggal_mulai) return true;
  var a1 = menit_(ra[0]), a2 = menit_(ra[1]), b1 = menit_(rb[0]), b2 = menit_(rb[1]);
  if (a2 <= a1) a2 += 1440;
  if (b2 <= b1) b2 += 1440;
  return a1 < b2 && b1 < a2;
}

function tanggalIrisan_(a, b) {
  return a.tanggal_mulai <= b.tanggal_selesai && b.tanggal_mulai <= a.tanggal_selesai;
}

/**
 * Cari bentrok untuk jadwal baru/yang diedit: acara sejenis di waktu sama, pemain, kru, artis, dan alat melebihi stok.
 * Hanya pemberitahuan; pengguna boleh tetap menyimpan. Jadwal berstatus "batal" diabaikan.
 * cekAcara = false: tidak memberi tahu soal acara sejenis (tanggal & waktu tidak berubah).
 */
function cariBentrok_(jenis, baru, idAbaikan, cekAcara) {
  var peringatan = [];
  if (baru.status === 'batal') return peringatan;
  var am = petaAlat_();
  var crewBaru = {};
  baru.crew.forEach(function (c) { crewBaru[c.toLowerCase()] = c; });
  var pakaiLain = {}; // id alat → jumlah yang sudah dipakai jadwal lain pada waktu yang sama

  semuaJadwal_().forEach(function (r) {
    if (r.status === 'batal' || r.id === idAbaikan) return;
    if (!tanggalIrisan_(baru, r) || !jamBertabrakan_(baru, r)) return;
    var ket = '"' + r.judul + '" (' + JENIS[r._jenis].label + ', ' + tglIndo_(r.tanggal_mulai) + (r.waktu ? ' ' + r.waktu.toLowerCase() : '') + ')';

    if (cekAcara && jenis === r._jenis && (jenis === 'orkes' || jenis === 'vl')) {
      peringatan.push({ tipe: 'acara', pesan: 'Sudah ada jadwal di waktu yang sama: ' + ket + '.' });
    }
    if (jenis === 'orkes' && r._jenis === 'orkes') {
      var t = parseJson_(r.teknis, {});
      Object.keys(TUGAS_BENTROK).forEach(function (k) {
        if (terisi_(baru.teknis[k]) && samaNama_(t[k], baru.teknis[k])) peringatan.push({ tipe: k, pesan: TUGAS_BENTROK[k] + ' ' + baru.teknis[k] + (k === 'pemain' ? ' sudah main di ' : ' sudah dipakai di ') + ket + '.' });
      });
    }
    crewArr_(r.crew).forEach(function (c) {
      if (crewBaru[c.toLowerCase()]) peringatan.push({ tipe: 'crew', pesan: 'Kru ' + crewBaru[c.toLowerCase()] + ' sudah bertugas di ' + ket + '.' });
    });
    if (jenis === 'talent' && r._jenis === 'talent' && baru.detail && r.detail.toLowerCase() === baru.detail.toLowerCase()) {
      peringatan.push({ tipe: 'talent', pesan: baru.detail + ' sudah dipesan di ' + ket + '.' });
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

// --- Jadwal yang mengikuti orkes --------------------------------------------
// Jadwal Videotron & Lighting dan Artis bisa "menempel" ke satu orkes (kolom sumber = id orkes).
// Tanggal, waktu, dan lokasinya selalu disalin dari orkes tersebut.

/** Isian pembagian dianggap kosong bila "-" atau "x" (tidak dipakai), dan "?" (belum tahu). */
function terisi_(v) {
  var s = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  return s !== '' && s !== '-' && s !== 'x' && s !== '?';
}

function tglIndo_(s) {
  var b = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'], p = String(s).split('-');
  return +p[2] + ' ' + b[+p[1] - 1] + ' ' + p[0];
}

function ikutOrkes_(r, o) {
  ['tanggal_mulai', 'tanggal_selesai', 'waktu', 'jam_mulai', 'jam_selesai', 'lokasi', 'link_peta'].forEach(function (k) { r[k] = o[k]; });
  return r;
}

function judulVl_(o, t) {
  var isi = t.videotron && t.lighting ? 'Videotron & Lighting' : t.lighting ? 'Lighting' : 'Videotron';
  return (isi + ': ' + o.judul).slice(0, 120);
}

/** Jadwal yang menempel ke orkes, terurut dari baris terbawah supaya aman dihapus berurutan. */
function anakOrkes_(jenis, idOrkes) {
  return bacaTabel(JENIS[jenis].sheet).filter(function (r) { return r.sumber === idOrkes; })
    .sort(function (a, b) { return b._baris - a._baris; });
}

/** Tolak hapus bila ada uang yang sudah tercatat, supaya catatan pembayaran tidak hilang diam-diam. */
function cekBolehHapus_(r) {
  if (petaBayar_()[r.id]) {
    throw new AppError('Jadwal "' + r.judul + '" sudah punya catatan pembayaran. Hapus dulu pembayarannya, atau ubah statusnya menjadi batal.');
  }
  if (bacaTabel('biaya').some(function (b) { return b.jadwal_id === r.id && b.jumlah > 0; })) throw new AppError('Jadwal "' + r.judul + '" sudah punya catatan biaya. Hubungi admin untuk menghapus biayanya dulu, atau ubah statusnya menjadi batal.');
  var g = cariId('gaji_vj', 'jadwal_id', r.id);
  if (g && g.dibayar_tgl) throw new AppError('Jadwal "' + r.judul + '" sudah punya catatan gaji VJ yang dibayar. Hubungi admin, atau ubah statusnya menjadi batal.');
}

/** Samakan jadwal videotron & artis setelah orkes diubah. Di dalam kunci. */
function samakanAnak_(o, statusBerubah) {
  anakOrkes_('vl', o.id).forEach(function (r) {
    ikutOrkes_(r, o);
    r.judul = judulVl_(o, parseJson_(r.teknis, {}));
    if (statusBerubah) r.status = o.status;
    r.diubah = sekarang_();
    ubahBaris(JENIS.vl.sheet, r._baris, r);
  });
  anakOrkes_('talent', o.id).forEach(function (r) {
    ikutOrkes_(r, o);
    r.judul = o.judul;
    if (statusBerubah) r.status = o.status;
    r.diubah = sekarang_();
    ubahBaris(JENIS.talent.sheet, r._baris, r);
  });
}

/** Cek bentrok artis yang menempel bila orkes pindah tanggal/waktu. */
function bentrokArtisIkut_(o) {
  var hasil = [];
  anakOrkes_('talent', o.id).forEach(function (r) {
    if (r.status === 'batal') return;
    hasil = hasil.concat(cariBentrok_('talent', ikutOrkes_({ status: 'pasti', crew: [], alat: [], teknis: {}, detail: r.detail }, o), r.id, false));
  });
  return hasil;
}

/**
 * p = { id, data: {pemain, panggung, ...}, ongkos: {pemain: 5000000, ...}, paksa? }. Simpan pembagian tugas satu orkes.
 * ongkos (hanya admin) dicatat di tab biaya, jadi ikut mengurangi untung bersih.
 * LED/lighting terisi -> jadwal Videotron & Lighting dibuat/diperbarui; dikosongkan -> dihapus.
 * Isian yang sudah dilengkapi tim videotron (ukuran, genset, rigging, dst.) tidak ditimpa.
 */
function aksiPembagianSimpan(user, p) {
  var d = p.data && typeof p.data === 'object' ? p.data : {}, tugas = {};
  TUGAS.forEach(function (k) { tugas[k] = teks_(d[k], 'Isian ' + LABEL_TUGAS[k], 100, false); });
  var ongkos = p.ongkos && typeof p.ongkos === 'object' ? bersihkanOngkos_(user, p.ongkos) : null;

  var hasil = denganKunci(function () {
    var o = ambilJadwal_('orkes', p.id);
    var lama = parseJson_(o.teknis, {});
    var berubah = {}; // hanya nama yang baru diganti yang diperiksa bentroknya
    Object.keys(TUGAS_BENTROK).forEach(function (k) { if (!samaNama_(lama[k], tugas[k])) berubah[k] = tugas[k]; });
    var bentrok = Object.keys(berubah).length ? cariBentrok_('orkes', ikutOrkes_({ status: o.status, crew: [], alat: [], teknis: berubah, detail: '' }, o), o.id, false) : [];
    if (bentrok.length && p.paksa !== true) return { tersimpan: false, bentrok: bentrok };

    var adaLed = terisi_(tugas.led), adaLampu = terisi_(tugas.lighting), anak = anakOrkes_('vl', o.id);
    if (!adaLed && !adaLampu) {
      anak.forEach(cekBolehHapus_);
      anak.forEach(function (r) { hapusBaris(JENIS.vl.sheet, r._baris); hapusGaji_(r.id); });
    } else {
      var r = anak[0] || {
        id: idBaru(JENIS.vl.prefix), klien: '', crew: '', alat: '[]', harga: 0, catatan: '', nota_no: '', nota_foto: '[]',
        status: o.status, dibuat_oleh: user.username, dibuat: sekarang_(), teknis: '{}', sumber: o.id, peran: '', hp: ''
      };
      var t = bersihkanKebutuhan_(parseJson_(r.teknis, {}));
      t.videotron = adaLed; t.lighting = adaLampu;
      ikutOrkes_(r, o);
      r.teknis = JSON.stringify(t);
      r.judul = judulVl_(o, t);
      r.detail = [adaLed ? 'LED: ' + tugas.led : '', adaLampu ? 'Lighting: ' + tugas.lighting : ''].filter(Boolean).join(', ').slice(0, 150);
      r.diubah = sekarang_();
      if (r._baris) ubahBaris(JENIS.vl.sheet, r._baris, r); else tambahBaris(JENIS.vl.sheet, r);
    }
    o.teknis = JSON.stringify(tugas);
    o.diubah = sekarang_();
    ubahBaris(JENIS.orkes.sheet, o._baris, o);
    if (ongkos) simpanOngkos_(user, o.id, ongkos);
    return { tersimpan: true, bentrok: bentrok, videotron: adaLed || adaLampu, judul: o.judul, id: o.id };
  });
  if (hasil.tersimpan) catatLog(user.username, 'pembagian_tugas', JENIS.orkes.sheet, hasil.id, 'Pembagian tugas: ' + hasil.judul);
  return hasil;
}

// --- Simpan / hapus --------------------------------------------------------

/**
 * p = { jenis, id?, data, paksa? }. Untuk artis, data.sumber = id orkes (kosong = kunci tanggal saja).
 * Jika ada bentrok dan paksa bukan true, tidak disimpan; daftar bentrok dikembalikan untuk dikonfirmasi.
 */
function aksiJadwalSimpan(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var idEdit = p.id ? String(p.id) : '';
  var data = p.data && typeof p.data === 'object' ? p.data : {};

  var hasil = denganKunci(function () {
    var lama = idEdit ? ambilJadwal_(jenis, idEdit) : null;
    var sumber = jenis === 'talent' ? String(data.sumber || '') : lama ? lama.sumber : '';
    var orkes = sumber ? cariId(JENIS.orkes.sheet, 'id', sumber) : null;
    if (sumber && !orkes) {
      if (jenis === 'talent') throw new AppError('Jadwal orkes yang dipilih sudah tidak ada.');
      sumber = '';
    }
    if (orkes) { ikutOrkes_(data, orkes); data.judul = jenis === 'talent' ? orkes.judul : lama.judul; }
    if (jenis === 'talent' && !orkes && !String(data.judul || '').trim()) data.judul = ('Kunci tanggal: ' + String(data.detail || '')).slice(0, 120);

    if (lama && data.hp === undefined) data.hp = lama.hp;
    var bersih = bersihkanJadwal_(jenis, data);
    if (jenis === 'orkes' && lama) bersih.teknis = parseJson_(lama.teknis, {});
    if (jenis === 'orkes') bersih.teknis.pemain = String(bersih.teknis.pemain || '');
    if (orkes && jenis === 'vl') {
      bersih.judul = judulVl_(orkes, bersih.teknis);
      // Harga videotron sudah termasuk di harga orkes. Harga lama hanya dipertahankan kalau sudah ada pembayarannya.
      bersih.harga = petaBayar_()[lama.id] ? lama.harga : 0;
    }
    if (lama && bersih.harga < (petaBayar_()[lama.id] || 0)) throw new AppError('Harga tidak boleh lebih kecil dari uang yang sudah dibayar.');

    var pindah = !lama || ['tanggal_mulai', 'tanggal_selesai', 'waktu', 'jam_mulai', 'jam_selesai'].some(function (k) { return lama[k] !== bersih[k]; });
    var bentrok = cariBentrok_(jenis, bersih, idEdit, pindah);
    if (jenis === 'orkes' && lama && pindah && bersih.status !== 'batal') {
      bentrok = bentrok.concat(bentrokArtisIkut_(ikutOrkes_({ id: lama.id }, bersih)));
    }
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
      dibuat: lama ? lama.dibuat : sekarang_(), diubah: sekarang_(),
      waktu: bersih.waktu, link_peta: bersih.link_peta, teknis: JSON.stringify(bersih.teknis), sumber: sumber, peran: bersih.peran, hp: bersih.hp
    };
    if (lama) ubahBaris(JENIS[jenis].sheet, lama._baris, baris); else tambahBaris(JENIS[jenis].sheet, baris);
    if (jenis === 'orkes' && lama) samakanAnak_(baris, lama.status !== baris.status);
    return { tersimpan: true, id: baris.id, bentrok: bentrok, judul: baris.judul, tanggal: baris.tanggal_mulai };
  });

  if (hasil.tersimpan) {
    catatLog(user.username, idEdit ? 'ubah_jadwal' : 'tambah_jadwal', JENIS[jenis].sheet, hasil.id,
      (idEdit ? 'Ubah ' : 'Tambah ') + JENIS[jenis].label + ': ' + hasil.judul + ' (' + tglIndo_(hasil.tanggal) + ')' +
      (hasil.bentrok.length ? ' [disimpan walau ada ' + hasil.bentrok.length + ' bentrok]' : ''));
  }
  return hasil;
}

/** Hapus jadwal. Menghapus orkes ikut menghapus jadwal videotron & artis yang menempel. */
function aksiJadwalHapus(user, p) {
  var jenis = cekJenis_(p.jenis);
  wajibEdit_(user, jenis);
  var dihapus = denganKunci(function () {
    var r = ambilJadwal_(jenis, p.id), anak = [];
    if (jenis === 'orkes') {
      anakOrkes_('vl', r.id).forEach(function (x) { x._jenis = 'vl'; anak.push(x); });
      anakOrkes_('talent', r.id).forEach(function (x) { x._jenis = 'talent'; anak.push(x); });
    }
    var semua = [r].concat(anak);
    semua.forEach(cekBolehHapus_);
    semua.forEach(function (x) { hapusBaris(JENIS[x._jenis].sheet, x._baris); hapusGaji_(x.id); hapusBiaya_(x.id); });
    return semua;
  });
  dihapus.forEach(function (x) {
    // Foto ikut dibuang ke tempat sampah Drive
    parseJson_(x.nota_foto, []).forEach(function (fid) {
      try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) { console.error('Foto tidak bisa dihapus: ' + e); }
    });
    catatLog(user.username, 'hapus_jadwal', JENIS[x._jenis].sheet, x.id, 'Hapus ' + JENIS[x._jenis].label + ': ' + x.judul + ' (' + tglIndo_(x.tanggal_mulai) + ')' + (x.nota_no ? ', invoice ' + x.nota_no : ''));
  });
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
