/**
 * Backup.gs — backup harian otomatis: salinan seluruh Spreadsheet ke folder Drive,
 * simpan 30 terakhir. Foto nota sudah ada di Drive sendiri (tidak ikut disalin).
 */

function folderBackup_() {
  var id = PropertiesService.getScriptProperties().getProperty('BACKUP_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  var f = DriveApp.createFolder('Planet Production - Backup');
  PropertiesService.getScriptProperties().setProperty('BACKUP_FOLDER_ID', f.getId());
  return f;
}

/** Dijalankan pemicu harian. Bisa dipanggil dari luar, jadi tanpa hasil dan dibatasi supaya salinan lama tidak habis terdorong. */
function backupHarian() {
  if (Date.now() - Number(PropertiesService.getScriptProperties().getProperty('SALINAN_TERAKHIR')) < 12 * 36e5) return;
  buatSalinan_();
}

function buatSalinan_() {
  var folder = folderBackup_();
  var nama = 'Backup PP ' + Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd_HHmm');
  DriveApp.getFileById(prop_('SPREADSHEET_ID')).makeCopy(nama, folder);

  // Simpan hanya APP.BACKUP_SIMPAN terbaru
  var daftar = [], it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); daftar.push({ f: f, t: f.getDateCreated().getTime() }); }
  daftar.sort(function (a, b) { return b.t - a.t; });
  for (var i = APP.BACKUP_SIMPAN; i < daftar.length; i++) daftar[i].f.setTrashed(true);

  PropertiesService.getScriptProperties().setProperty('SALINAN_TERAKHIR', String(Date.now()));
  pangkasData_();
  catatLog_('sistem', 'backup', 'drive', '', nama + ' (total ' + Math.min(daftar.length, APP.BACKUP_SIMPAN) + ' tersimpan)');
  return { nama: nama, total: Math.min(daftar.length, APP.BACKUP_SIMPAN) };
}

/** Rapikan: buang sesi kedaluwarsa dan pangkas log terlalu panjang agar Sheet tetap cepat. */
function pangkasData_() {
  denganKunci_(function () {
    var now = Date.now();
    var ses = bacaTabel_('sessions');
    for (var i = ses.length - 1; i >= 0; i--) if (ses[i].kadaluarsa_ms < now) hapusBaris_('sessions', ses[i]._baris);
    var log = tab_('activity_log'), n = log.getLastRow() - 1;
    if (n > APP.LOG_MAKS_BARIS) log.deleteRows(2, n - APP.LOG_MAKS_BARIS);
  });
}

/** Jalankan SEKALI dari editor: memasang trigger backup tiap hari jam 02.00. */
function pasangTriggerBackup_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'backupHarian') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('backupHarian').timeBased().everyDays(1).atHour(2).inTimezone(APP.TZ).create();
  Logger.log('Trigger backup harian (sekitar jam 02.00) terpasang.');
}

function aksiBackupSekarang_(user) {
  var r = buatSalinan_();
  catatLog_(user.username, 'backup_manual', 'drive', '', r.nama);
  return r;
}

// --- Status, pemeriksaan, dan pemulihan salinan ------------------------------

function salinanMenyala_() {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'backupHarian'; });
}

/** Dipanggil sekali setelah versi baru dipasang. Gagal menyalakan tidak boleh mengganggu web. */
function pastikanSalinan_() {
  try {
    if (!salinanMenyala_()) pasangTriggerBackup_();
    PropertiesService.getScriptProperties().setProperty('SALINAN_DIPANTAU', String(Date.now()));
  } catch (e) { console.error('Salinan harian tidak bisa dinyalakan: ' + e); }
}

/** Berapa hari sejak salinan terakhir (atau sejak mulai dipantau). -1 = belum diketahui. */
function umurSalinan_() {
  var p = PropertiesService.getScriptProperties();
  var t = Math.max(Number(p.getProperty('SALINAN_TERAKHIR')) || 0, Number(p.getProperty('SALINAN_DIPANTAU')) || 0);
  return t ? Math.floor((Date.now() - t) / 864e5) : -1;
}

function fileSalinan_() {
  var daftar = [], it = folderBackup_().getFiles();
  while (it.hasNext()) daftar.push(it.next());
  return daftar.sort(function (a, b) { return b.getDateCreated().getTime() - a.getDateCreated().getTime(); });
}

function aksiSalinanList_() {
  return {
    menyala: salinanMenyala_(),
    daftar: fileSalinan_().slice(0, APP.BACKUP_SIMPAN).map(function (f) {
      return { id: f.getId(), waktu: Utilities.formatDate(f.getDateCreated(), APP.TZ, 'yyyy-MM-dd HH:mm') };
    })
  };
}

function aksiSalinanNyala_(user) {
  pasangTriggerBackup_();
  catatLog_(user.username, 'nyalakan_salinan', 'drive', '', 'Salinan data harian dinyalakan');
  return { ok: true };
}

/** Hanya berkas di folder salinan yang boleh dibuka, supaya id dari luar tidak bisa dipakai. */
function ambilSalinan_(id) {
  var f = fileSalinan_().filter(function (x) { return x.getId() === String(id || ''); })[0];
  if (!f) throw new AppError('Salinan tidak ditemukan.');
  return f;
}

/** Buka satu salinan dan pastikan isinya utuh. Tab yang lebih baru dari salinannya boleh tidak ada. */
function periksaSalinan_(id) {
  var f = ambilSalinan_(id), ss = SpreadsheetApp.openById(f.getId()), jadwal = 0, bayar = 0;
  ['users', 'jadwal_orkes', 'jadwal_vl', 'rental_jadwal', 'booking_talent', 'app_config'].forEach(function (n) {
    var sh = ss.getSheetByName(n);
    if (!sh || String(sh.getRange(1, 1, 1, 1).getValues()[0][0]) !== SCHEMA[n][0]) throw new AppError('Salinan ini tidak lengkap. Pilih tanggal lain.');
    // Sewa Alat yang sudah disalin ke jadwal_vl tidak dihitung dua kali
    var isi = Math.max(0, sh.getLastRow() - 1), k = SCHEMA[n].indexOf('sumber') + 1;
    if (n === 'rental_jadwal' && isi && sh.getLastColumn() >= k) isi = sh.getRange(2, k, isi, 1).getValues().filter(function (b) { return b[0] !== 'dipindah'; }).length;
    if (SCHEMA[n] === KOLOM_JADWAL) jadwal += isi;
  });
  var b = ss.getSheetByName('pembayaran');
  if (b) bayar = Math.max(0, b.getLastRow() - 1);
  return { jadwal: jadwal, bayar: bayar, waktu: Utilities.formatDate(f.getDateCreated(), APP.TZ, 'yyyy-MM-dd HH:mm'), pesan: 'Salinan terakhir utuh: ' + jadwal + ' jadwal, ' + bayar + ' pembayaran' };
}

function aksiSalinanPeriksa_(user, p) { return periksaSalinan_(p.id); }

/**
 * Pakai lagi data dari satu salinan. Data sekarang TIDAK ditimpa: salinannya digandakan menjadi Spreadsheet baru,
 * lalu web diarahkan ke sana. Spreadsheet lama tetap ada di Drive.
 * Akun, tanda masuk, HP penerima pemberitahuan, nomor urut invoice/kwitansi, dan riwayat tetap memakai yang sekarang, supaya
 * kata sandi lama tidak hidup lagi dan nomor kwitansi tidak terpakai dua kali.
 */
function aksiSalinanPulihkan_(user, p) {
  var cek = periksaSalinan_(p.id), f = ambilSalinan_(p.id), props = PropertiesService.getScriptProperties();
  denganKunci_(function () {
    var idLama = prop_('SPREADSHEET_ID'), lama = ss_(), tetap = {};
    ['users', 'sessions', 'counters', 'activity_log', 'hp_notif'].forEach(function (n) { tetap[n] = bacaTabel_(n); });
    var baru = f.makeCopy('Planet Production - Data (dari salinan ' + cek.waktu + ')', DriveApp.getRootFolder());
    try {
      _ssCache = SpreadsheetApp.openById(baru.getId());
      setupAwal_(); // salinan dari versi lama dilengkapi tab & kolomnya
      Object.keys(tetap).forEach(function (n) {
        var sh = tab_(n), kol = SCHEMA[n].length, ada = sh.getLastRow() - 1, isi = tetap[n].map(function (o) { return baris_(n, o); });
        if (ada > 0) sh.getRange(2, 1, ada, kol).clearContent();
        if (isi.length > sh.getMaxRows() - 1) sh.insertRowsAfter(sh.getMaxRows(), isi.length - sh.getMaxRows() + 1);
        if (isi.length) sh.getRange(2, 1, isi.length, kol).setValues(isi);
      });
      SpreadsheetApp.flush();
      props.setProperty('SPREADSHEET_ID', baru.getId());
    } catch (e) {
      _ssCache = lama;
      props.setProperty('SPREADSHEET_ID', idLama);
      baru.setTrashed(true);
      throw e;
    }
    bersihCache_('users');
  });
  catatLog_(user.username, 'pulihkan_salinan', 'drive', f.getId(), 'Data dikembalikan ke salinan ' + cek.waktu);
  return cek;
}
