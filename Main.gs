/**
 * Main.gs — titik masuk web app dan dispatcher tunggal api().
 * Frontend HANYA memanggil api(aksi, token, payload). Setiap aksi:
 *   1) diperiksa sesinya, 2) diperiksa perannya, 3) divalidasi di fungsi tujuan.
 */

function doGet() {
  return HtmlService.createTemplateFromFile('index').evaluate()
    .setTitle('Planet Production')
    // Perlu supaya bisa dibuka di dalam PWA. Situs lain ditolak oleh pemeriksaan asal di js.html (bagian Start).
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Dipakai index.html: <?!= include('css') ?> */
function include(nama) {
  return HtmlService.createHtmlOutputFromFile(nama).getContent();
}


/**
 * Daftar aksi. publik = tanpa login. roles = peran yang boleh (kosong = semua peran login).
 * bolehWajib = boleh dipakai saat pengguna masih wajib ganti password.
 * Izin per jenis jadwal (editor_orkes / editor_vl) diperiksa lagi di dalam fungsi tujuan.
 */
function rute_() {
  var ADMIN = ['admin'], EDITOR = ['admin', 'editor_orkes', 'editor_vl'];
  return {
  login:          { publik: true, fn: aksiLogin },
  lupaMinta:      { publik: true, fn: aksiLupaMinta },
  lupaGanti:      { publik: true, fn: aksiLupaGanti },
  logout:         { fn: aksiLogout, bolehWajib: true },
  me:             { fn: aksiMe, bolehWajib: true },
  gantiPassword:  { fn: aksiGantiPassword, bolehWajib: true },

  pushKunci:      { fn: aksiPushKunci },
  pushCoba:       { fn: aksiPushCoba },

  kalender:       { fn: aksiKalender },
  jadwalList:     { fn: aksiJadwalList },
  saran:          { fn: aksiSaran, roles: EDITOR },
  jadwalSimpan:   { fn: aksiJadwalSimpan, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  jadwalHapus:    { fn: aksiJadwalHapus, roles: ['admin', 'editor_orkes', 'editor_vl'] },

  alatList:       { fn: aksiAlatList },
  alatSimpan:     { fn: aksiAlatSimpan, roles: ['admin', 'editor_vl'] },
  alatHapus:      { fn: aksiAlatHapus, roles: ['admin', 'editor_vl'] },

  pembagianSimpan: { fn: aksiPembagianSimpan, roles: ['admin', 'editor_orkes'] },

  tabelOrkes:     { fn: aksiTabelOrkes, roles: ['admin', 'editor_orkes'] },
  artisTabel:     { fn: aksiArtisTabel, roles: ['admin', 'editor_orkes'] },
  artisTambah:    { fn: aksiArtisTambah, roles: ['admin', 'editor_orkes'] },
  artisUbah:      { fn: aksiArtisUbah, roles: ['admin', 'editor_orkes'] },
  artisHapus:     { fn: aksiArtisHapus, roles: ['admin', 'editor_orkes'] },
  bookingSimpan:  { fn: aksiBookingSimpan, roles: ['admin', 'editor_orkes'] },

  tagihanList:    { fn: aksiTagihanList, roles: EDITOR },
  rekap:          { fn: aksiRekap, roles: EDITOR },
  tagihan:        { fn: aksiTagihan, roles: EDITOR },
  invoiceBuat:    { fn: aksiInvoiceBuat, roles: EDITOR },
  bayarSimpan:    { fn: aksiBayarSimpan, roles: EDITOR },
  bayarHapus:     { fn: aksiBayarHapus, roles: EDITOR },
  kopGambar:      { fn: aksiKopGambar, roles: EDITOR },
  notaUpload:     { fn: aksiNotaUpload, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  notaFotoGet:    { fn: aksiNotaFotoGet, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  notaFotoHapus:  { fn: aksiNotaFotoHapus, roles: ['admin', 'editor_orkes', 'editor_vl'] },

  gajiList:       { fn: aksiGajiList, roles: ADMIN },
  gajiSimpan:     { fn: aksiGajiSimpan, roles: ADMIN },
  gajiBayar:      { fn: aksiGajiBayar, roles: ADMIN },
  gajiBatal:      { fn: aksiGajiBatal, roles: ADMIN },
  gajiPilih:      { fn: aksiGajiPilih, roles: ADMIN },
  vjSimpan:       { fn: aksiVjSimpan, roles: ADMIN },

  untungList:     { fn: aksiUntungList, roles: ADMIN },
  biayaList:      { fn: aksiBiayaList, roles: ADMIN },
  biayaTambah:    { fn: aksiBiayaTambah, roles: ADMIN },
  biayaHapus:     { fn: aksiBiayaHapus, roles: ADMIN },

  userList:       { fn: aksiUserList, roles: ADMIN },
  userSimpan:     { fn: aksiUserSimpan, roles: ADMIN },
  userReset:      { fn: aksiUserReset, roles: ADMIN },

  logList:        { fn: aksiLogList, roles: ADMIN },
  configSimpan:   { fn: aksiConfigSimpan, roles: ADMIN },
  backupSekarang: { fn: aksiBackupSekarang, roles: ADMIN },
  salinanList:    { fn: aksiSalinanList, roles: ADMIN },
  salinanNyala:   { fn: aksiSalinanNyala, roles: ADMIN },
  salinanPeriksa: { fn: aksiSalinanPeriksa, roles: ADMIN },
  salinanPulihkan: { fn: aksiSalinanPulihkan, roles: ADMIN },
  periksaSistem:  { fn: aksiPeriksaSistem, roles: ADMIN }
  };
}

/** Satu-satunya fungsi yang dipanggil frontend lewat google.script.run. */
function api(aksi, token, payload) {
  try {
    var ROUTES = rute_(); // dibuat saat dipanggil: urutan muat file .gs tidak dijamin
    if (typeof aksi !== 'string' || !ROUTES.hasOwnProperty(aksi)) throw new AppError('Aksi tidak dikenal.');
    var rute = ROUTES[aksi];
    pastikanSkema_();
    var p = payload && typeof payload === 'object' ? payload : {};
    var user = null;
    if (!rute.publik) {
      user = periksaSesi(token);
      if (user.wajibGanti && !rute.bolehWajib) throw new AppError('Ganti kata sandi Anda dulu.', 'GANTI');
      if (rute.roles && rute.roles.indexOf(user.role) < 0) throw new AppError('Akun Anda tidak boleh melakukan ini.');
    }
    return { ok: true, data: rute.fn(user, p) };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, kode: e.kode };
    console.error(aksi + ': ' + (e && e.stack || e));
    return { ok: false, error: 'Ada gangguan. Coba lagi. Kalau masih gagal, hubungi admin.' };
  }
}

function aksiLogList() {
  return { log: bacaTabel('activity_log').slice(-200).reverse() };
}

function aksiConfigSimpan(user, p) {
  var batas = { nama_usaha: 80, alamat: 200, telepon: 40, catatan_nota: 300, rd_alamat: 200, rd_kontak: 120, pv_alamat: 200, pv_kontak: 120 };
  denganKunci(function () {
    Object.keys(batas).forEach(function (k) {
      if (!(k in p)) return;
      var v = teks_(p[k], k, batas[k], k === 'nama_usaha');
      var r = cariId('app_config', 'kunci', k);
      if (r) { r.isi = v; ubahBaris('app_config', r._baris, r); } else tambahBaris('app_config', { kunci: k, isi: v });
    });
  });
  catatLog(user.username, 'ubah_pengaturan', 'app_config', '', 'Pengaturan usaha diubah');
  return { config: bacaConfig() };
}
