/**
 * Main.gs — titik masuk web app dan dispatcher tunggal api().
 * Frontend HANYA memanggil api(aksi, token, payload). Setiap aksi:
 *   1) diperiksa sesinya, 2) diperiksa perannya, 3) divalidasi di fungsi tujuan.
 */

function doGet() {
  return HtmlService.createTemplateFromFile('index').evaluate()
    .setTitle('Planet Production')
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
  var ADMIN = ['admin'];
  return {
  login:          { publik: true, fn: aksiLogin },
  logout:         { fn: aksiLogout, bolehWajib: true },
  me:             { fn: aksiMe, bolehWajib: true },
  gantiPassword:  { fn: aksiGantiPassword, bolehWajib: true },

  kalender:       { fn: aksiKalender },
  jadwalSimpan:   { fn: aksiJadwalSimpan, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  jadwalHapus:    { fn: aksiJadwalHapus, roles: ['admin', 'editor_orkes', 'editor_vl'] },

  alatList:       { fn: aksiAlatList },
  alatSimpan:     { fn: aksiAlatSimpan, roles: ['admin', 'editor_vl'] },
  alatHapus:      { fn: aksiAlatHapus, roles: ['admin', 'editor_vl'] },

  notaBuat:       { fn: aksiNotaBuat, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  notaPdf:        { fn: aksiNotaPdf, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  notaUpload:     { fn: aksiNotaUpload, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  notaFotoGet:    { fn: aksiNotaFotoGet, roles: ['admin', 'editor_orkes', 'editor_vl'] },
  notaFotoHapus:  { fn: aksiNotaFotoHapus, roles: ['admin', 'editor_orkes', 'editor_vl'] },

  userList:       { fn: aksiUserList, roles: ADMIN },
  userSimpan:     { fn: aksiUserSimpan, roles: ADMIN },
  userReset:      { fn: aksiUserReset, roles: ADMIN },

  logList:        { fn: aksiLogList, roles: ADMIN },
  configSimpan:   { fn: aksiConfigSimpan, roles: ADMIN },
  backupSekarang: { fn: aksiBackupSekarang, roles: ADMIN }
  };
}

/** Satu-satunya fungsi yang dipanggil frontend lewat google.script.run. */
function api(aksi, token, payload) {
  try {
    var ROUTES = rute_(); // dibuat saat dipanggil: urutan muat file .gs tidak dijamin
    if (typeof aksi !== 'string' || !ROUTES.hasOwnProperty(aksi)) throw new AppError('Aksi tidak dikenal.');
    var rute = ROUTES[aksi];
    var p = payload && typeof payload === 'object' ? payload : {};
    var user = null;
    if (!rute.publik) {
      user = periksaSesi(token);
      if (user.wajibGanti && !rute.bolehWajib) throw new AppError('Anda harus mengganti password dulu.', 'GANTI');
      if (rute.roles && rute.roles.indexOf(user.role) < 0) throw new AppError('Anda tidak punya izin untuk aksi ini.');
    }
    return { ok: true, data: rute.fn(user, p) };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, kode: e.kode };
    console.error(aksi + ': ' + (e && e.stack || e));
    return { ok: false, error: 'Terjadi kesalahan di server. Coba lagi atau hubungi admin.' };
  }
}

function aksiLogList() {
  return { log: bacaTabel('activity_log').slice(-200).reverse() };
}

function aksiConfigSimpan(user, p) {
  var batas = { nama_usaha: 80, alamat: 200, telepon: 40, catatan_nota: 300 };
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
