/**
 * Pengingat.gs — memutuskan pemberitahuan jadwal yang dikirim: jadwal baru, pindah tanggal, batal,
 * serta pengingat 24 jam dan 6 jam sebelum acara.
 * Tiap 5 menit jadwal dibandingkan dengan keadaan terakhir di tab notif_jadwal, jadi menyimpan jadwal tidak menjadi
 * lebih lambat dan semua jalan perubahan ikut terbaca. Artis & videotron yang menempel ikut orkesnya (satu pemberitahuan).
 * Tulisannya tidak pernah memuat harga dan nomor WhatsApp.
 */
var NOTIF_TIAP_MENIT = 5;
var NOTIF_MAKS = 3;            // perubahan sekaligus lebih dari ini diringkas menjadi satu pemberitahuan
var NOTIF_AWAL = '_mulai';     // baris tanda bahwa keadaan awal sudah dicatat
var NOTIF_JAM_KOSONG = '19:00'; // jadwal tanpa jam dianggap malam

/** Dijalankan pemicu waktu. Sengaja tanpa parameter dan tanpa hasil: fungsi ini bisa dipanggil dari luar. */
function pengingatJadwal() {
  if (Number(PropertiesService.getScriptProperties().getProperty('SKEMA_VERSI')) < APP.SKEMA) return;
  // Panggilan beruntun dari luar tidak boleh menahan kunci penyimpanan
  var cache = CacheService.getScriptCache();
  if (cache.get('pengingat')) return;
  cache.put('pengingat', '1', 120);
  var pesan = perbaruiNotif_(Date.now());
  if (pesan.length) kirimNotif_(pesan, Date.now());
}

function pengingatMenyala_() {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'pengingatJadwal'; });
}
function pasangPengingat_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'pengingatJadwal') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('pengingatJadwal').timeBased().everyMinutes(NOTIF_TIAP_MENIT).create();
}
/** Dipanggil sekali setelah versi skema baru dipasang. Gagal menyalakan tidak boleh mengganggu web. */
function pastikanPengingat_() {
  try { pasangPengingat_(); } catch (e) { console.error('Pengingat jadwal tidak bisa dinyalakan: ' + e); }
}

/** Jadwal yang diberitahukan. Yang menempel ke orkes tidak berdiri sendiri; vt = ada videotronnya (untuk VJ). */
function acaraNotif_() {
  var vt = {}, semua = semuaJadwal_();
  function videotron(r) { return r._jenis === 'vl' && pakaiVj_(r); }
  semua.forEach(function (r) { if (r.sumber && r.status !== 'batal' && videotron(r)) vt[r.sumber] = 1; });
  return semua.filter(function (r) {
    return r.id && !r.sumber && r._jenis !== 'talent' && /^\d{4}-\d\d-\d\d$/.test(r.tanggal_mulai);
  }).map(function (r) {
    var jam = r.jam_mulai || (WAKTU[r.waktu] || [NOTIF_JAM_KOSONG])[0];
    return {
      id: r.id, tanggal_mulai: r.tanggal_mulai, tanggal_selesai: r.tanggal_selesai || r.tanggal_mulai, status: r.status, judul: r.judul, lokasi: r.lokasi,
      label: r._jenis === 'orkes' ? 'Orkes' : namaLayanan_(parseJson_(r.teknis, {})), vt: vt[r.id] || videotron(r) ? '1' : '',
      jam: r.jam_mulai ? r.jam_mulai.replace(':', '.') : r.waktu ? r.waktu.toLowerCase() : '',
      mulai: new Date(r.tanggal_mulai + 'T' + jam + ':00+07:00').getTime()
    };
  });
}

/**
 * Bandingkan jadwal dengan keadaan terakhir. Tidak membaca atau menulis apa pun.
 * Hasil: pesan [{ jenis, a, dari?, vj? }] (vj = hanya untuk akun VJ) dan baris keadaan yang baru.
 */
function bandingkanNotif_(acara, lama, now) {
  var ini = Utilities.formatDate(new Date(now), APP.TZ, 'yyyy-MM-dd'), peta = {}, ada = {}, pesan = [], baris = [];
  lama.forEach(function (l) { peta[l.id] = l; });
  acara.forEach(function (a) {
    var l = peta[a.id], aktif = a.status !== 'batal', dulu = !!l && l.status !== 'batal';
    ada[a.id] = 1;
    if (a.tanggal_selesai < ini && !(l && l.tanggal_selesai >= ini)) return; // sudah lewat
    var geser = !!l && (l.tanggal_mulai !== a.tanggal_mulai || l.tanggal_selesai !== a.tanggal_selesai);
    if (aktif && !dulu) { if (a.tanggal_selesai >= ini) pesan.push({ jenis: 'baru', a: a }); }
    else if (!aktif && dulu) pesan.push({ jenis: 'batal', a: a });
    else if (aktif && geser) pesan.push({ jenis: 'pindah', a: a, dari: l });
    else if (aktif && l.vt !== a.vt) pesan.push({ jenis: a.vt ? 'baru' : 'batal', a: a, vj: true });
    if (a.tanggal_selesai < ini) return;

    // Pengingat yang waktunya sudah lewat saat jadwal baru dibuat atau dipindah dianggap selesai: pemberitahuannya baru saja dikirim
    var segar = !dulu || geser, sisa = a.mulai - now, r = { id: a.id, tanggal_mulai: a.tanggal_mulai, tanggal_selesai: a.tanggal_selesai, status: a.status, judul: a.judul, label: a.label, vt: a.vt };
    [['ingat24', 24], ['ingat6', 6]].forEach(function (x) { r[x[0]] = sisa > x[1] * 36e5 ? '' : segar ? '1' : l[x[0]]; });
    if (aktif && sisa > 0) {
      if (sisa <= 6 * 36e5) { if (!r.ingat6) pesan.push({ jenis: 'ingat', a: a }); r.ingat6 = r.ingat24 = '1'; }
      else if (sisa <= 24 * 36e5) { if (!r.ingat24) pesan.push({ jenis: 'ingat', a: a }); r.ingat24 = '1'; }
    }
    baris.push(r);
  });
  lama.forEach(function (l) { // dihapus dari jadwal
    if (!ada[l.id] && l.status !== 'batal' && l.tanggal_selesai >= ini) pesan.push({ jenis: 'batal', a: l });
  });
  return { pesan: pesan, baris: baris };
}

/** Catat keadaan terbaru dan kembalikan pesan yang harus dikirim. Pertama kali: hanya mencatat, supaya jadwal lama tidak diberitahukan. */
function perbaruiNotif_(now) {
  return denganKunci_(function () {
    var isi = bacaTabel_('notif_jadwal').filter(function (r) { return r.id; });
    var pernah = isi.some(function (r) { return r.id === NOTIF_AWAL; }), lama = isi.filter(function (r) { return r.id !== NOTIF_AWAL; });
    var h = bandingkanNotif_(acaraNotif_(), lama, now);
    function teks(l) { return JSON.stringify(l.map(function (r) { return baris_('notif_jadwal', r); })); }
    if (!pernah || teks(lama) !== teks(h.baris)) {
      var sh = tab_('notif_jadwal'), kol = SCHEMA.notif_jadwal.length, baru = [{ id: NOTIF_AWAL }].concat(h.baris).map(function (r) { return baris_('notif_jadwal', r); });
      var sisa = sh.getLastRow() - 1 - baru.length, kurang = baru.length + 1 - sh.getMaxRows();
      if (kurang > 0) sh.insertRowsAfter(sh.getMaxRows(), kurang);
      sh.getRange(2, 1, baru.length, kol).setNumberFormat('@').setValues(baru);
      if (sisa > 0) sh.getRange(2 + baru.length, 1, sisa, kol).clearContent();
    }
    return pernah ? h.pesan : [];
  });
}

/** Tulisan pemberitahuan untuk satu peran: { j: judul, i: isi, t: tanda supaya tidak saling menimpa }. */
function tulisNotif_(m, role, now) {
  var a = m.a, label = role === 'vj' && a.label === 'Orkes' ? 'Videotron' : a.label;
  function rapi(l) { return l.filter(Boolean).join(', '); }
  function tgl(r) { return tglIndo_(r.tanggal_mulai) + (r.tanggal_selesai !== r.tanggal_mulai ? ' sampai ' + tglIndo_(r.tanggal_selesai) : ''); }
  var tentatif = a.status === 'tentatif' ? 'belum pasti' : '', nama = a.judul + ' (' + label + ')', o;
  if (m.jenis === 'ingat') {
    var ini = Utilities.formatDate(new Date(now), APP.TZ, 'yyyy-MM-dd');
    var hari = a.tanggal_mulai === ini ? 'Hari ini' : a.tanggal_mulai === besok_(ini) ? 'Besok' : tglIndo_(a.tanggal_mulai);
    o = { j: hari + (a.jam ? ' ' + a.jam : '') + ': ' + a.judul, i: rapi([label, a.jam ? '' : 'jam belum diisi', a.lokasi, tentatif]) };
  } else if (m.jenis === 'pindah') o = { j: 'Pindah tanggal: ' + a.judul, i: 'Dari ' + tgl(m.dari) + ' ke ' + tgl(a) + '. ' + rapi([label, a.jam, a.lokasi, tentatif]) };
  else if (m.jenis === 'batal') o = { j: 'Jadwal batal: ' + a.judul, i: rapi([label, tgl(a)]) };
  else o = { j: 'Jadwal baru', i: rapi([nama, tgl(a), a.jam, a.lokasi, tentatif]) };
  o.t = a.id + m.jenis;
  return o;
}

/** Pesan yang boleh diterima satu peran. VJ hanya acara yang memakai videotron. */
function pesanUntuk_(pesan, role, now) {
  var boleh = pesan.filter(function (m) { return role === 'vj' ? m.vj || m.a.vt === '1' : !m.vj; });
  var ubah = boleh.filter(function (m) { return m.jenis !== 'ingat'; }), hasil = [];
  if (ubah.length > NOTIF_MAKS) hasil.push({ isi: { j: ubah.length + ' perubahan jadwal', i: 'Buka aplikasi untuk melihatnya.', t: 'ringkas' }, umur: 86400 });
  boleh.forEach(function (m) {
    if (m.jenis !== 'ingat' && ubah.length > NOTIF_MAKS) return;
    // Pengingat yang terlambat sampai setelah acara mulai tidak ada gunanya
    hasil.push({ isi: tulisNotif_(m, role, now), umur: m.jenis === 'ingat' ? Math.max(60, Math.floor((m.a.mulai - now) / 1000)) : 86400 });
  });
  return hasil;
}

/** Kirim ke semua HP milik akun yang masih aktif, menurut tugas akunnya sekarang. */
function kirimNotif_(pesan, now) {
  var akun = {}, kirim = [];
  bacaTabel_('users').forEach(function (u) { if (u.aktif === 1) akun[u.id] = u; });
  bacaTabel_('hp_notif').forEach(function (hp) {
    if (akun[hp.user_id]) pesanUntuk_(pesan, akun[hp.user_id].role, now).forEach(function (x) { kirim.push({ hp: hp, isi: x.isi, umur: x.umur }); });
  });
  var hasil = kirimPush_(kirim);
  // Sekali lagi untuk yang gagal sementara (server push sibuk)
  var ulang = kirim.filter(function (k, i) { return hasil[i] === 'gagal'; });
  if (ulang.length) { Utilities.sleep(3000); kirimPush_(ulang); }
}
