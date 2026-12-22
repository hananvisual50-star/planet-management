/**
 * Untung.gs — biaya per acara yang diketik sendiri (tab "biaya") dan untung bersih. Hanya admin.
 *
 * Untung bersih satu acara = harga - bayaran artis - gaji VJ - biaya lain.
 * Orkes dihitung bersama jadwal yang menempel kepadanya: artisnya, dan videotronnya (harganya sudah termasuk
 * di harga orkes, jadi yang diambil hanya gaji VJ-nya). Bulan = bulan acara mulai, bukan tanggal bayar.
 * Acara batal: yang dihitung hanya uang yang benar-benar sudah masuk dan sudah keluar.
 */

function aksiUntungList(user, p) {
  var bulan = String(p.bulan || '');
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(bulan)) throw new AppError('Bulan tidak valid.');
  var semua = semuaJadwal_(), bayar = petaBayar_(), gaji = petaGaji_(), anak = {}, biaya = {}, nama = {};
  semua.forEach(function (r) { if (r.sumber) (anak[r.sumber] = anak[r.sumber] || []).push(r); });
  bacaTabel('biaya').forEach(function (b) {
    if (!b.tugas) nama[b.nama.toLowerCase()] = b.nama;
    (biaya[b.jadwal_id] = biaya[b.jadwal_id] || []).push(keBiaya_(b));
  });
  return {
    bulan: bulan,
    acara: semua.filter(function (r) { return !r.sumber && r.tanggal_mulai.slice(0, 7) === bulan; }).sort(urutWaktu_)
      .map(function (r) { return hitungUntung_(r, anak[r.id] || [], bayar, gaji, biaya[r.id] || []); })
      .filter(function (a) { return a.status !== 'batal' || a.masuk || a.keluar; }),
    nama: Object.keys(nama).sort().map(function (k) { return nama[k]; })
  };
}

/** kurang = isian yang masih kosong. Tanpa harga, untungnya belum bisa dihitung (lengkap = false). */
function hitungUntung_(r, anak, bayar, gaji, biaya) {
  var batal = r.status === 'batal', bukanArtis = r._jenis !== 'talent', kurang = [], artis = [], vj = [];
  var masuk = !bukanArtis ? 0 : batal ? bayar[r.id] || 0 : r.harga;
  if (bukanArtis && !batal && !r.harga) kurang.push('harga');
  [r].concat(anak).forEach(function (x) {
    var mati = x.status === 'batal', g = gaji[x.id];
    if (x._jenis === 'talent') {
      var n = mati ? bayar[x.id] || 0 : x.harga;
      if (n) artis.push({ nama: x.detail, jumlah: n });
      else if (!mati) kurang.push('bayaran ' + x.detail);
    } else if (x._jenis === 'vl') {
      if (g && g.gaji && (!mati || g.dibayar_tgl)) vj.push({ nama: g.vj, jumlah: g.gaji });
      else if (!mati && pakaiVj_(x)) kurang.push('gaji VJ');
    }
  });
  // Yang biasanya dibayar tetapi ongkosnya belum diisi. Ongkos 0 berarti memang tidak bayar.
  if (r._jenis === 'orkes' && !batal) {
    var t = parseJson_(r.teknis, {});
    ['pemain', 'shooting', 'panggung'].forEach(function (k) {
      if (terisi_(t[k]) && !biaya.some(function (b) { return b.tugas === k; })) kurang.push('ongkos ' + LABEL_TUGAS[k].toLowerCase());
    });
  }
  var keluar = [artis, vj, biaya].reduce(function (n, l) { return l.reduce(function (m, x) { return m + x.jumlah; }, n); }, 0);
  return {
    id: r.id, jenis: r._jenis, judul: bukanArtis ? r.judul : r.detail + ': ' + r.judul, status: r.status,
    tanggal_mulai: r.tanggal_mulai, tanggal_selesai: r.tanggal_selesai,
    masuk: masuk, sisa: bukanArtis ? Math.max(0, masuk - (bayar[r.id] || 0)) : 0,
    artis: artis, vj: vj, biaya: biaya.filter(function (b) { return b.jumlah > 0; }), keluar: keluar, untung: masuk - keluar,
    lengkap: kurang.indexOf('harga') < 0, kurang: kurang
  };
}

function keBiaya_(b) { return { id: b.id, nama: b.nama, jumlah: b.jumlah, tugas: b.tugas }; }

/** p = { jadwal_id }. Biaya satu acara dan nama biaya yang pernah dipakai. */
function aksiBiayaList(user, p) {
  var id = String(p.jadwal_id || ''), nama = {};
  var isi = bacaTabel('biaya').filter(function (b) { if (!b.tugas) nama[b.nama.toLowerCase()] = b.nama; return b.jadwal_id === id; }).map(keBiaya_);
  return { biaya: isi, nama: Object.keys(nama).sort().map(function (k) { return nama[k]; }) };
}

/** { pemain: 5000000, shooting: '' } -> angka, atau null kalau dikosongkan. Hanya tugas yang dikirim yang diubah. */
function bersihkanOngkos_(user, o) {
  if (user.role !== 'admin') throw new AppError('Ongkos hanya bisa diisi admin.');
  var h = {};
  TUGAS.forEach(function (k) {
    if (!Object.prototype.hasOwnProperty.call(o, k)) return;
    h[k] = o[k] === '' || o[k] === null || o[k] === undefined ? null : angka_(o[k], 'Ongkos ' + LABEL_TUGAS[k], 0, 1000000000);
  });
  return h;
}

/** Satu baris biaya per tugas. Di dalam kunci. */
function simpanOngkos_(user, idJadwal, ongkos) {
  Object.keys(ongkos).forEach(function (k) {
    var b = bacaTabel('biaya').filter(function (x) { return x.jadwal_id === idJadwal && x.tugas === k; })[0];
    if (ongkos[k] === null) { if (b) hapusBaris('biaya', b._baris); return; }
    if (b && b.jumlah === ongkos[k]) return;
    if (b) { b.jumlah = ongkos[k]; ubahBaris('biaya', b._baris, b); }
    else tambahBaris('biaya', { id: idBaru('B'), jadwal_id: idJadwal, nama: LABEL_TUGAS[k], jumlah: ongkos[k], dibuat_oleh: user.username, dibuat: sekarang_(), tugas: k });
    catatLog(user.username, 'isi_ongkos', 'biaya', idJadwal, 'Ongkos ' + LABEL_TUGAS[k] + ' ' + ongkos[k]);
  });
}

/** Buang sisa biaya (yang jumlahnya 0) saat jadwalnya dihapus. Di dalam kunci. */
function hapusBiaya_(idJadwal) {
  bacaTabel('biaya').filter(function (b) { return b.jadwal_id === idJadwal; }).sort(function (a, b) { return b._baris - a._baris; })
    .forEach(function (b) { hapusBaris('biaya', b._baris); });
}

/** p = { jadwal_id, nama, jumlah }. Nama biaya bebas: solar, makan, dan sebagainya. */
function aksiBiayaTambah(user, p) {
  var d = { nama: teks_(p.nama, 'Nama biaya', 60, true), jumlah: angka_(p.jumlah, 'Jumlah', 0, 1000000000) }, judul;
  if (!d.jumlah) throw new AppError('Jumlah biaya belum diisi.');
  var idJadwal = String(p.jadwal_id || '');
  denganKunci(function () {
    var r = semuaJadwal_().filter(function (x) { return x.id === idJadwal; })[0];
    if (!r) throw new AppError('Jadwal tidak ditemukan.');
    if (r.sumber) throw new AppError('Catat biayanya di jadwal orkesnya.');
    judul = r.judul;
    d.id = idBaru('B'); d.jadwal_id = r.id; d.dibuat_oleh = user.username; d.dibuat = sekarang_(); d.tugas = '';
    tambahBaris('biaya', d);
  });
  catatLog(user.username, 'tambah_biaya', 'biaya', d.id, 'Biaya ' + d.nama + ' ' + d.jumlah + ' untuk ' + judul);
  return { id: d.id };
}

function aksiBiayaHapus(user, p) {
  var b = denganKunci(function () {
    var x = cariId('biaya', 'id', String(p.id || ''));
    if (!x) throw new AppError('Biaya tidak ditemukan.');
    hapusBaris('biaya', x._baris);
    return x;
  });
  catatLog(user.username, 'hapus_biaya', 'biaya', b.id, 'Hapus biaya ' + b.nama + ' ' + b.jumlah);
  return { ok: true };
}
