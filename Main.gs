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
  if (['css', 'logo', 'dokumen', 'js'].indexOf(nama) < 0) throw new AppError('Halaman tidak dikenal.');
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
  login:          { publik: true, fn: aksiLogin_ },
  lupaMinta:      { publik: true, fn: aksiLupaMinta_ },
  lupaGanti:      { publik: true, fn: aksiLupaGanti_ },
  logout:         { fn: aksiLogout_, bolehWajib: true },
  me:             { fn: aksiMe_, bolehWajib: true },
  gantiPassword:  { fn: aksiGantiPassword_, bolehWajib: true },

  pushKunci:      { fn: aksiPushKunci_ },
  pushDaftar:     { fn: aksiPushDaftar_ },
  pushLepas:      { fn: aksiPushLepas_ },
  pushCoba:       { fn: aksiPushCoba_ },

  kalender:       { fn: aksiKalender_ },
  jadwalList:     { fn: aksiJadwalList_ },
  saran:          { fn: aksiSaran_, roles: EDITOR },
  jadwalSimpan:   { fn: aksiJadwalSimpan_, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  jadwalHapus:    { fn: aksiJadwalHapus_, roles: ['admin', 'editor_orkes', 'editor_vl'] },

  pembagianSimpan: { fn: aksiPembagianSimpan_, roles: ['admin', 'editor_orkes'] },

  tabelOrkes:     { fn: aksiTabelOrkes_, roles: ['admin', 'editor_orkes'] },
  artisTabel:     { fn: aksiArtisTabel_, roles: ['admin', 'editor_orkes'] },
  artisTambah:    { fn: aksiArtisTambah_, roles: ['admin', 'editor_orkes'] },
  artisUbah:      { fn: aksiArtisUbah_, roles: ['admin', 'editor_orkes'] },
  artisHapus:     { fn: aksiArtisHapus_, roles: ['admin', 'editor_orkes'] },
  bookingSimpan:  { fn: aksiBookingSimpan_, roles: ['admin', 'editor_orkes'] },

  tagihanList:    { fn: aksiTagihanList_, roles: EDITOR },
  rekap:          { fn: aksiRekap_, roles: EDITOR },
  tagihan:        { fn: aksiTagihan_, roles: EDITOR },
  invoiceBuat:    { fn: aksiInvoiceBuat_, roles: EDITOR },
  bayarSimpan:    { fn: aksiBayarSimpan_, roles: EDITOR },
  bayarHapus:     { fn: aksiBayarHapus_, roles: EDITOR },
  kopGambar:      { fn: aksiKopGambar_, roles: EDITOR },
  notaUpload:     { fn: aksiNotaUpload_, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  notaFotoGet:    { fn: aksiNotaFotoGet_, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  notaFotoHapus:  { fn: aksiNotaFotoHapus_, roles: ['admin', 'editor_orkes', 'editor_vl'] },

  gajiList:       { fn: aksiGajiList_, roles: ['admin', 'vj'] }, // VJ hanya menerima gajinya sendiri
  gajiSimpan:     { fn: aksiGajiSimpan_, roles: ADMIN },
  gajiBayar:      { fn: aksiGajiBayar_, roles: ADMIN },
  gajiBatal:      { fn: aksiGajiBatal_, roles: ADMIN },
  gajiPilih:      { fn: aksiGajiPilih_, roles: ADMIN },
  vjSimpan:       { fn: aksiVjSimpan_, roles: ADMIN },

  untungList:     { fn: aksiUntungList_, roles: ADMIN },
  biayaList:      { fn: aksiBiayaList_, roles: ADMIN },
  biayaTambah:    { fn: aksiBiayaTambah_, roles: ADMIN },
  biayaHapus:     { fn: aksiBiayaHapus_, roles: ADMIN },

  userList:       { fn: aksiUserList_, roles: ADMIN },
  userSimpan:     { fn: aksiUserSimpan_, roles: ADMIN },
  userReset:      { fn: aksiUserReset_, roles: ADMIN },

  logList:        { fn: aksiLogList_, roles: ADMIN },
  configSimpan:   { fn: aksiConfigSimpan_, roles: ADMIN },
  backupSekarang: { fn: aksiBackupSekarang_, roles: ADMIN },
  salinanList:    { fn: aksiSalinanList_, roles: ADMIN },
  salinanNyala:   { fn: aksiSalinanNyala_, roles: ADMIN },
  salinanPeriksa: { fn: aksiSalinanPeriksa_, roles: ADMIN },
  salinanPulihkan: { fn: aksiSalinanPulihkan_, roles: ADMIN },
  periksaSistem:  { fn: aksiPeriksaSistem_, roles: ADMIN }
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
      user = periksaSesi_(token);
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

function aksiLogList_() {
  return { log: bacaTabel_('activity_log').slice(-200).reverse() };
}

function aksiConfigSimpan_(user, p) {
  var batas = { nama_usaha: 80, alamat: 200, telepon: 40, catatan_nota: 300, rd_alamat: 200, rd_kontak: 120, pv_alamat: 200, pv_kontak: 120 };
  denganKunci_(function () {
    Object.keys(batas).forEach(function (k) {
      if (!(k in p)) return;
      var v = teks_(p[k], k, batas[k], k === 'nama_usaha');
      var r = cariId_('app_config', 'kunci', k);
      if (r) { r.isi = v; ubahBaris_('app_config', r._baris, r); } else tambahBaris_('app_config', { kunci: k, isi: v });
    });
  });
  catatLog_(user.username, 'ubah_pengaturan', 'app_config', '', 'Pengaturan usaha diubah');
  return { config: bacaConfig_() };
}
