/**
 * Data.gs — akses Google Sheets: baca/tulis tabel, kunci, log aktivitas, dan setup awal.
 * Semua tab disimpan sebagai tabel: baris 1 = header, baris 2+ = data.
 */

var _ssCache = null;

function ss_() {
  if (!_ssCache) _ssCache = SpreadsheetApp.openById(prop_('SPREADSHEET_ID'));
  return _ssCache;
}

function tab_(nama) {
  if (!SCHEMA[nama]) throw new Error('Tabel tidak dikenal: ' + nama);
  var sh = ss_().getSheetByName(nama);
  if (!sh) {
    console.error('Tab "' + nama + '" belum ada. Jalankan setupOtomatis().');
    throw new AppError('Database belum disiapkan. Hubungi admin (jalankan setupOtomatis).');
  }
  return sh;
}

/** Jalankan fn dengan kunci global supaya dua orang tidak menulis bersamaan. Jangan disarangkan. */
function denganKunci_(fn) {
  var kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(20000);
  } catch (e) {
    throw new AppError('Sedang banyak yang menyimpan. Coba lagi sebentar.');
  }
  try {
    return fn();
  } finally {
    kunci.releaseLock();
  }
}

/** Ubah nilai sel mentah dari Sheets menjadi string/angka yang konsisten. */
function normSel_(nilai, kolom) {
  if (KOLOM_ANGKA[kolom]) return Number(nilai) || 0;
  if (nilai instanceof Date) {
    // Jaga-jaga bila Sheets terlanjur mengubah teks menjadi tanggal/jam
    return nilai.getFullYear() < 1950
      ? Utilities.formatDate(nilai, APP.TZ, 'HH:mm')
      : Utilities.formatDate(nilai, APP.TZ, 'yyyy-MM-dd');
  }
  return nilai === null || nilai === undefined ? '' : String(nilai).replace(/^'+=/, '=');
}

/** Baca seluruh tabel menjadi array objek. Tiap objek punya _baris (nomor baris di sheet). */
function bacaTabel_(nama) {
  var cache = CacheService.getScriptCache();
  if (nama === 'users') {
    var c = cache.get('users_v1');
    if (c) return JSON.parse(c);
  }
  var sh = tab_(nama), kol = SCHEMA[nama];
  var akhir = sh.getLastRow();
  var hasil = [];
  if (akhir >= 2) {
    var nilai = sh.getRange(2, 1, akhir - 1, kol.length).getValues();
    for (var i = 0; i < nilai.length; i++) {
      var o = { _baris: i + 2 };
      for (var j = 0; j < kol.length; j++) o[kol[j]] = normSel_(nilai[i][j], kol[j]);
      hasil.push(o);
    }
  }
  if (nama === 'users') {
    try { cache.put('users_v1', JSON.stringify(hasil), 600); } catch (e) { /* terlalu besar: abaikan */ }
  }
  return hasil;
}

function cariId_(nama, kolom, nilai) {
  var rows = bacaTabel_(nama);
  for (var i = 0; i < rows.length; i++) if (rows[i][kolom] === nilai) return rows[i];
  return null;
}

function baris_(nama, o) {
  return SCHEMA[nama].map(function (k) {
    var v = o[k];
    if (v === undefined || v === null) return '';
    // Teks berawalan "=" dianggap rumus oleh setValues, juga di sel teks polos. Tanda ' mencegahnya; normSel_ membuangnya lagi.
    return typeof v === 'string' && /^'*=/.test(v) ? "'" + v : v;
  });
}

function bersihCache_(nama) {
  if (nama === 'users') CacheService.getScriptCache().remove('users_v1');
}

/** Tulis (panggil di dalam denganKunci_). */
/**
 * Tulis satu baris sebagai teks polos. Jangan memakai appendRow untuk data dari pengguna: appendRow memperlakukan
 * teks seperti ketikan di Sheets, sehingga "08/09" menjadi tanggal dan "=..." menjadi rumus.
 */
function tulisBaris_(sh, nama, n, o) {
  var kol = SCHEMA[nama];
  sh.getRange(n, 1, 1, kol.length).setNumberFormats([kol.map(function (k) { return KOLOM_ANGKA[k] ? '0.##' : '@'; })]).setValues([baris_(nama, o)]);
}

/** Panggil di dalam denganKunci_(), supaya dua orang tidak menulis ke baris yang sama. */
function tambahBaris_(nama, o) {
  var sh = tab_(nama), n = sh.getLastRow() + 1;
  if (n > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100);
  tulisBaris_(sh, nama, n, o);
  bersihCache_(nama);
}
function ubahBaris_(nama, nomorBaris, o) {
  tulisBaris_(tab_(nama), nama, nomorBaris, o);
  bersihCache_(nama);
}
function hapusBaris_(nama, nomorBaris) {
  tab_(nama).deleteRow(nomorBaris);
  bersihCache_(nama);
}

function idBaru_(prefix) {
  return prefix + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
}

function sekarang_() {
  return Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd HH:mm:ss');
}

/** Catat siapa mengubah apa. Gagal mencatat tidak boleh menggagalkan aksi utama. */
function catatLog_(pengguna, aksi, tabel, idData, ringkas) {
  try {
    tab_('activity_log').appendRow([
      sekarang_(), String(pengguna || '-'), String(aksi), String(tabel || ''),
      String(idData || ''), String(ringkas || '').slice(0, 300).replace(/^[=+]/, ' $&') // appendRow: jangan sampai menjadi rumus
    ]);
  } catch (e) {
    console.error('Gagal catat log: ' + e);
  }
}

/** Baca pengaturan usaha (app_config) + nilai default. */
function bacaConfig_() {
  var cfg = {};
  Object.keys(CONFIG_DEFAULT).forEach(function (k) { cfg[k] = CONFIG_DEFAULT[k]; });
  bacaTabel_('app_config').forEach(function (r) { if (r.kunci in CONFIG_DEFAULT) cfg[r.kunci] = r.isi; });
  return cfg;
}

// ---------------------------------------------------------------------------
// SETUP (dijalankan manual dari editor Apps Script, bukan dari web app)
// ---------------------------------------------------------------------------

/**
 * Membuat semua tab + header bila belum ada. Aman dijalankan berulang kali.
 * Butuh Script Property SPREADSHEET_ID.
 */
function setupAwal_() {
  var ss = ss_();
  Object.keys(SCHEMA).forEach(function (nama) {
    var kol = SCHEMA[nama];
    var sh = ss.getSheetByName(nama);
    if (sh) return lengkapiKolom_(sh, nama);
    sh = ss.insertSheet(nama);
    sh.getRange(1, 1, 1, kol.length).setValues([kol]).setFontWeight('bold').setBackground('#e5e7eb');
    sh.setFrozenRows(1);
    // Kolom non-angka dijadikan teks polos: tanggal/jam tidak diubah otomatis, dan "=..." tidak dianggap rumus.
    kol.forEach(function (k, i) {
      if (!KOLOM_ANGKA[k]) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    });
    if (kol.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), kol.length - sh.getMaxColumns());
  });
  // Hapus tab bawaan kosong
  ['Sheet1', 'Lembar1', 'Sheet 1'].forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (s && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
  // Isi pengaturan default
  var ada = {};
  bacaTabel_('app_config').forEach(function (r) { ada[r.kunci] = true; });
  Object.keys(CONFIG_DEFAULT).forEach(function (k) {
    if (!ada[k]) tambahBaris_('app_config', { kunci: k, isi: CONFIG_DEFAULT[k] });
  });
  pindahkanSewa_();
  PropertiesService.getScriptProperties().setProperty('SKEMA_VERSI', String(APP.SKEMA));
  Logger.log('Setup tab selesai.');
}

/** Tambah header kolom baru di AKHIR tab yang sudah ada. Tidak menyentuh data atau kolom lama. */
function lengkapiKolom_(sh, nama) {
  var kol = SCHEMA[nama], kurang = kol.length - sh.getMaxColumns();
  if (kurang > 0) sh.insertColumnsAfter(sh.getMaxColumns(), kurang);
  var kepala = sh.getRange(1, 1, 1, kol.length).getValues()[0];
  kol.forEach(function (k, i) {
    if (String(kepala[i]) === k) return;
    if (String(kepala[i])) throw new Error('Kolom ' + (i + 1) + ' di tab ' + nama + ' berisi "' + kepala[i] + '", seharusnya "' + k + '".');
    if (!KOLOM_ANGKA[k]) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    sh.getRange(1, i + 1, 1, 1).setValues([[k]]).setFontWeight('bold').setBackground('#e5e7eb');
  });
}

/** Dipanggil api(): setelah kode versi baru dipasang, tab/kolom baru dilengkapi sekali secara otomatis. */
function pastikanSkema_() {
  var p = PropertiesService.getScriptProperties();
  if (Number(p.getProperty('SKEMA_VERSI')) >= APP.SKEMA) return;
  denganKunci_(function () {
    if (Number(p.getProperty('SKEMA_VERSI')) < APP.SKEMA) { setupAwal_(); pastikanSalinan_(); pastikanPengingat_(); }
  });
}

/**
 * Jalan pintas untuk pemula: membuat Spreadsheet, folder nota, folder backup, PEPPER,
 * lalu menyiapkan semua tab. Hanya mengisi yang belum ada (tidak menimpa).
 */
function setupOtomatis() {
  var p = PropertiesService.getScriptProperties();
  var sekarangProp = p.getProperties();
  // Sudah siap: tidak berbuat apa-apa (fungsi ini bisa dipanggil dari luar)
  if (sekarangProp.SPREADSHEET_ID && sekarangProp.NOTA_FOLDER_ID && sekarangProp.BACKUP_FOLDER_ID && sekarangProp.PEPPER && Number(sekarangProp.SKEMA_VERSI) >= APP.SKEMA &&
    Object.keys(SCHEMA).every(function (n) { return ss_().getSheetByName(n); })) { Logger.log('Sudah siap. Tidak ada yang diubah.'); return; }
  if (!sekarangProp.SPREADSHEET_ID) {
    p.setProperty('SPREADSHEET_ID', SpreadsheetApp.create('Planet Production - Data').getId());
  }
  if (!sekarangProp.NOTA_FOLDER_ID) {
    p.setProperty('NOTA_FOLDER_ID', DriveApp.createFolder('Planet Production - Foto Nota').getId());
  }
  if (!sekarangProp.BACKUP_FOLDER_ID) {
    p.setProperty('BACKUP_FOLDER_ID', DriveApp.createFolder('Planet Production - Backup').getId());
  }
  if (!sekarangProp.PEPPER) {
    // PEPPER = rahasia tambahan untuk hash password. Jangan diganti setelah ada akun.
    p.setProperty('PEPPER', sha256_(Utilities.getUuid() + Utilities.getUuid() + Date.now() + Math.random()));
  }
  _ssCache = null;
  setupAwal_();
  Logger.log('Siap. Spreadsheet: ' + SpreadsheetApp.openById(p.getProperty('SPREADSHEET_ID')).getUrl());
}
