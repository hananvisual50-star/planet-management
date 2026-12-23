/**
 * Biaya.gs — ongkos tugas dan biaya lain per acara orkes (tab "biaya"), diisi lewat Tabel orkes. Hanya admin.
 */

function keBiaya_(b) { return { id: b.id, nama: b.nama, jumlah: b.jumlah, tugas: b.tugas }; }

/** p = { jadwal_id }. Biaya satu acara dan nama biaya yang pernah dipakai. */
function aksiBiayaList_(user, p) {
  var id = String(p.jadwal_id || ''), nama = {};
  var isi = bacaTabel_('biaya').filter(function (b) { if (!b.tugas) nama[b.nama.toLowerCase()] = b.nama; return b.jadwal_id === id; }).map(keBiaya_);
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
    var b = bacaTabel_('biaya').filter(function (x) { return x.jadwal_id === idJadwal && x.tugas === k; })[0];
    if (ongkos[k] === null) { if (b) hapusBaris_('biaya', b._baris); return; }
    if (b && b.jumlah === ongkos[k]) return;
    if (b) { b.jumlah = ongkos[k]; ubahBaris_('biaya', b._baris, b); }
    else tambahBaris_('biaya', { id: idBaru_('B'), jadwal_id: idJadwal, nama: LABEL_TUGAS[k], jumlah: ongkos[k], dibuat_oleh: user.username, dibuat: sekarang_(), tugas: k });
    catatLog_(user.username, 'isi_ongkos', 'biaya', idJadwal, 'Ongkos ' + LABEL_TUGAS[k] + ' ' + ongkos[k]);
  });
}

/** Buang sisa biaya (yang jumlahnya 0) saat jadwalnya dihapus. Di dalam kunci. */
function hapusBiaya_(idJadwal) {
  bacaTabel_('biaya').filter(function (b) { return b.jadwal_id === idJadwal; }).sort(function (a, b) { return b._baris - a._baris; })
    .forEach(function (b) { hapusBaris_('biaya', b._baris); });
}

/** p = { jadwal_id, nama, jumlah }. Nama biaya bebas: solar, makan, dan sebagainya. */
function aksiBiayaTambah_(user, p) {
  var d = { nama: teks_(p.nama, 'Nama biaya', 60, true), jumlah: angka_(p.jumlah, 'Jumlah', 0, 1000000000) }, judul;
  if (!d.jumlah) throw new AppError('Jumlah biaya belum diisi.');
  var idJadwal = String(p.jadwal_id || '');
  denganKunci_(function () {
    var r = semuaJadwal_().filter(function (x) { return x.id === idJadwal; })[0];
    if (!r) throw new AppError('Jadwal tidak ditemukan.');
    if (r.sumber) throw new AppError('Catat biayanya di jadwal orkesnya.');
    judul = r.judul;
    d.id = idBaru_('B'); d.jadwal_id = r.id; d.dibuat_oleh = user.username; d.dibuat = sekarang_(); d.tugas = '';
    tambahBaris_('biaya', d);
  });
  catatLog_(user.username, 'tambah_biaya', 'biaya', d.id, 'Biaya ' + d.nama + ' ' + d.jumlah + ' untuk ' + judul);
  return { id: d.id };
}

function aksiBiayaHapus_(user, p) {
  var b = denganKunci_(function () {
    var x = cariId_('biaya', 'id', String(p.id || ''));
    if (!x) throw new AppError('Biaya tidak ditemukan.');
    hapusBaris_('biaya', x._baris);
    return x;
  });
  catatLog_(user.username, 'hapus_biaya', 'biaya', b.id, 'Hapus biaya ' + b.nama + ' ' + b.jumlah);
  return { ok: true };
}
