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

/** Dipanggil oleh trigger harian (dan tombol "Backup sekarang"). */
function backupHarian() {
  var folder = folderBackup_();
  var nama = 'Backup PP ' + Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd_HHmm');
  DriveApp.getFileById(prop_('SPREADSHEET_ID')).makeCopy(nama, folder);

  // Simpan hanya APP.BACKUP_SIMPAN terbaru
  var daftar = [], it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); daftar.push({ f: f, t: f.getDateCreated().getTime() }); }
  daftar.sort(function (a, b) { return b.t - a.t; });
  for (var i = APP.BACKUP_SIMPAN; i < daftar.length; i++) daftar[i].f.setTrashed(true);

  pangkasData_();
  catatLog('sistem', 'backup', 'drive', '', nama + ' (total ' + Math.min(daftar.length, APP.BACKUP_SIMPAN) + ' tersimpan)');
  return { nama: nama, total: Math.min(daftar.length, APP.BACKUP_SIMPAN) };
}

/** Rapikan: buang sesi kedaluwarsa dan pangkas log terlalu panjang agar Sheet tetap cepat. */
function pangkasData_() {
  denganKunci(function () {
    var now = Date.now();
    var ses = bacaTabel('sessions');
    for (var i = ses.length - 1; i >= 0; i--) if (ses[i].kadaluarsa_ms < now) hapusBaris('sessions', ses[i]._baris);
    var log = tab_('activity_log'), n = log.getLastRow() - 1;
    if (n > APP.LOG_MAKS_BARIS) log.deleteRows(2, n - APP.LOG_MAKS_BARIS);
  });
}

/** Jalankan SEKALI dari editor: memasang trigger backup tiap hari jam 02.00. */
function pasangTriggerBackup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'backupHarian') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('backupHarian').timeBased().everyDays(1).atHour(2).inTimezone(APP.TZ).create();
  Logger.log('Trigger backup harian (sekitar jam 02.00) terpasang.');
}

function aksiBackupSekarang(user) {
  var r = backupHarian();
  catatLog(user.username, 'backup_manual', 'drive', '', r.nama);
  return r;
}
