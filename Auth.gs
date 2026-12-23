/**
 * Auth.gs — hash password, login/sesi, ganti password, dan kelola akun (admin).
 * Password disimpan sebagai SHA-256 (pepper + salt + password, diputar HASH_RONDE kali).
 * Hash dan salt TIDAK PERNAH dikirim ke frontend.
 */

// --- Utilitas kripto -------------------------------------------------------

function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function sha256_(teks) {
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, teks, Utilities.Charset.UTF_8));
}

function hashPassword_(password, salt) {
  var h = sha256_(prop_('PEPPER') + ':' + salt + ':' + password);
  for (var i = 1; i < APP.HASH_RONDE; i++) h = sha256_(h + salt);
  return h;
}

function buatSalt_() {
  return sha256_(Utilities.getUuid() + Date.now() + Math.random()).slice(0, 32);
}

/** Bandingkan string tanpa berhenti di karakter pertama yang beda. */
function samaAman_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var d = 0;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function passwordAcak_() {
  var abj = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  var seed = sha256_(Utilities.getUuid() + Math.random() + Date.now());
  var hasil = '';
  for (var i = 0; i < 10; i++) hasil += abj.charAt(parseInt(seed.substr(i * 2, 2), 16) % abj.length);
  return hasil + '7a'; // pastikan ada huruf dan angka
}

function validasiPasswordBaru_(pw, username) {
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 100) throw new AppError('Kata sandi baru minimal 8 karakter.');
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) throw new AppError('Kata sandi baru harus berisi huruf dan angka.');
  if (pw.toLowerCase() === String(username).toLowerCase()) throw new AppError('Kata sandi tidak boleh sama dengan nama akun.');
}

function publik_(u) {
  return { id: u.id, username: u.username, nama: u.nama, role: u.role, wajibGanti: u.wajib_ganti === 1 };
}

// --- Sesi ------------------------------------------------------------------

/** Buat sesi baru (panggil di dalam kunci). Mengembalikan token mentah (hanya hash-nya disimpan). */
function buatSesi_(userId) {
  var token = sha256_(Utilities.getUuid() + Utilities.getUuid() + Date.now() + Math.random());
  var now = Date.now();
  // Bersihkan sesi kedaluwarsa (dari bawah agar nomor baris tidak bergeser)
  var rows = bacaTabel_('sessions');
  for (var i = rows.length - 1; i >= 0; i--) if (rows[i].kadaluarsa_ms < now) hapusBaris_('sessions', rows[i]._baris);
  tambahBaris_('sessions', {
    token_hash: sha256_(token), user_id: userId, dibuat_ms: now,
    kadaluarsa_ms: now + APP.SESI_JAM * 3600 * 1000
  });
  return token;
}

/** Keluarkan akun dari semua perangkat. HP-nya juga berhenti menerima pemberitahuan sampai masuk lagi. */
function hapusSesiUser_(userId) {
  hapusHp_(function (h) { return h.user_id === userId; });
  var rows = bacaTabel_('sessions');
  for (var i = rows.length - 1; i >= 0; i--) if (rows[i].user_id === userId) hapusBaris_('sessions', rows[i]._baris);
}

/**
 * Periksa token. Dipanggil di AWAL setiap aksi non-publik.
 * Mengembalikan konteks pengguna (tanpa hash/salt).
 */
function periksaSesi_(token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) throw new AppError('Silakan masuk dulu.', 'SESI');
  var th = sha256_(token), cache = CacheService.getScriptCache(), s = null;
  var c = cache.get('ses_' + th);
  if (c) {
    s = JSON.parse(c);
  } else {
    var r = cariId_('sessions', 'token_hash', th);
    if (r) {
      s = { uid: r.user_id, dibuat: r.dibuat_ms, exp: r.kadaluarsa_ms };
      var ttl = Math.min(21600, Math.floor((s.exp - Date.now()) / 1000));
      if (ttl > 0) cache.put('ses_' + th, JSON.stringify(s), ttl);
    }
  }
  if (!s || s.exp < Date.now()) throw new AppError('Anda sudah terlalu lama tidak aktif. Silakan masuk lagi.', 'SESI');
  var u = cariId_('users', 'id', s.uid);
  // cabut_ms: dinaikkan saat password diganti/direset atau akun diubah → semua sesi lama batal
  if (!u || u.aktif !== 1 || s.dibuat <= u.cabut_ms) throw new AppError('Silakan masuk lagi.', 'SESI');
  return { id: u.id, username: u.username, nama: u.nama, role: u.role, wajibGanti: u.wajib_ganti === 1, token: token };
}

// --- Aksi (dipanggil lewat dispatcher api() di Main.gs) --------------------

function aksiLogin_(_, p) {
  var uname = String(p.username || '').trim().toLowerCase();
  var pw = String(p.password || '');
  if (!uname || !pw || uname.length > 40 || pw.length > 200) throw new AppError('Nama akun dan kata sandi wajib diisi.');

  var cache = CacheService.getScriptCache(), kk = 'gagal_' + uname;
  var gagal = Number(cache.get(kk) || 0);
  if (gagal >= APP.LOGIN_MAKS_GAGAL) throw new AppError('Terlalu banyak salah. Coba lagi 15 menit lagi.');

  var u = cariId_('users', 'username', uname);
  var h = hashPassword_(pw, u ? u.salt : 'tidak-ada'); // tetap hitung agar waktu respons seragam
  if (!u || u.aktif !== 1 || !samaAman_(h, u.hash)) {
    cache.put(kk, String(gagal + 1), APP.LOGIN_KUNCI_DETIK);
    catatLog_(uname, 'login_gagal', 'users', '', 'Gagal masuk');
    throw new AppError('Nama akun atau kata sandi salah.');
  }
  cache.remove(kk);

  var token = denganKunci_(function () {
    var t = buatSesi_(u.id);
    var baru = cariId_('users', 'id', u.id);
    baru.login_terakhir = sekarang_();
    ubahBaris_('users', baru._baris, baru);
    return t;
  });
  catatLog_(u.username, 'login', 'users', u.id, 'Masuk');
  return { token: token, user: publik_(u) };
}

function aksiLogout_(user, p) {
  denganKunci_(function () {
    if (p.alamat) hapusHp_(function (h) { return h.alamat === p.alamat && h.user_id === user.id; });
    var r = cariId_('sessions', 'token_hash', sha256_(user.token));
    if (r) hapusBaris_('sessions', r._baris);
  });
  CacheService.getScriptCache().remove('ses_' + sha256_(user.token));
  return true;
}

function aksiMe_(user) {
  var edit = Object.keys(JENIS).filter(function (j) { return bisaEdit_(user, j); });
  var jenis = {};
  Object.keys(JENIS).forEach(function (j) {
    var m = JENIS[j];
    jenis[j] = { label: m.label, warna: m.warna, detail_label: m.detail_label, detail_wajib: m.detail_wajib, biaya: !!m.biaya };
  });
  return { user: publik_(cariId_('users', 'id', user.id)), config: bacaConfig_(), jenis: jenis, edit: edit };
}

function aksiGantiPassword_(user, p) {
  var lama = String(p.lama || ''), baru = String(p.baru || '');
  validasiPasswordBaru_(baru, user.username);
  var tokenBaru = denganKunci_(function () {
    var u = cariId_('users', 'id', user.id);
    if (!samaAman_(hashPassword_(lama, u.salt), u.hash)) throw new AppError('Kata sandi lama salah.');
    if (lama === baru) throw new AppError('Kata sandi baru harus berbeda dari yang lama.');
    u.salt = buatSalt_();
    u.hash = hashPassword_(baru, u.salt);
    u.wajib_ganti = 0;
    u.cabut_ms = Date.now() - 1; // batalkan semua sesi lama
    ubahBaris_('users', u._baris, u);
    hapusSesiUser_(u.id);
    return buatSesi_(u.id);
  });
  catatLog_(user.username, 'ganti_password', 'users', user.id, 'Kata sandi diganti');
  return { token: tokenBaru };
}

// --- Lupa kata sandi admin -------------------------------------------------
// Bukti kepemilikan = bisa membuka Google Drive pemilik web. Kodenya hanya ditulis di sana,
// tidak pernah dikirim ke layar. Yang disimpan di Script Properties hanya hash-nya.

function bacaKodeLupa_() {
  var k = JSON.parse(PropertiesService.getScriptProperties().getProperty('KODE_LUPA') || 'null');
  return k && k.exp > Date.now() ? k : null;
}

function simpanKodeLupa_(k) {
  PropertiesService.getScriptProperties().setProperty('KODE_LUPA', k ? JSON.stringify(k) : '');
}

function buangFileKode_(id) {
  try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { console.warn('File kode tidak bisa dibuang: ' + e); }
}

/** Publik. Selama kode lama masih berlaku tidak dibuat file baru, jadi tombol ini tidak bisa dipakai membanjiri Drive. */
function aksiLupaMinta_() {
  var NAMA = 'Kode ganti kata sandi Planet Production.txt';
  var baru = denganKunci_(function () {
    if (bacaKodeLupa_()) return false;
    var lama = JSON.parse(PropertiesService.getScriptProperties().getProperty('KODE_LUPA') || 'null');
    if (lama) buangFileKode_(lama.file);
    var kode = passwordAcak_(), salt = buatSalt_();
    // Dibuat di Drive utama (bukan folder foto/salinan data yang mungkin dibagikan ke orang lain)
    var f = DriveApp.createFile(Utilities.newBlob('KODE: ' + kode + '\n\nMasukkan kode ini di halaman "Lupa kata sandi". Berlaku 30 menit.\nJangan berikan kode ini ke siapa pun. Kalau Anda tidak memintanya, abaikan saja.', 'text/plain', NAMA));
    simpanKodeLupa_({ hash: hashPassword_(kode, salt), salt: salt, exp: Date.now() + 30 * 60000, salah: 0, file: f.getId() });
    return true;
  });
  if (baru) catatLog_('sistem', 'lupa_sandi', 'users', '', 'Kode lupa kata sandi dibuat');
  return { file: NAMA };
}

/** Publik. Ganti kata sandi akun admin memakai kode dari Drive, lalu langsung masuk. */
function aksiLupaGanti_(_, p) {
  var kode = String(p.kode || '').trim(), uname = String(p.username || '').trim().toLowerCase(), pw = String(p.baru || '');
  if (!kode || kode.length > 40 || !uname || uname.length > 40) throw new AppError('Kode dan nama akun wajib diisi.');
  validasiPasswordBaru_(pw, uname);
  var hasil = denganKunci_(function () {
    var k = bacaKodeLupa_();
    if (!k) throw new AppError('Kode sudah tidak berlaku. Minta kode baru.');
    if (!samaAman_(hashPassword_(kode, k.salt), k.hash)) {
      k.salah++;
      if (k.salah >= 10) k.exp = 0; // terlalu banyak salah: kode hangus
      simpanKodeLupa_(k);
      throw new AppError('Kode salah. Periksa lagi huruf besar dan kecilnya.');
    }
    var u = cariId_('users', 'username', uname);
    if (!u || u.role !== 'admin' || u.aktif !== 1) throw new AppError('Nama akun admin ini tidak ada. Akun lain bisa minta kata sandi baru ke admin.');
    u.salt = buatSalt_();
    u.hash = hashPassword_(pw, u.salt);
    u.wajib_ganti = 0;
    u.cabut_ms = Date.now() - 1;
    ubahBaris_('users', u._baris, u);
    hapusSesiUser_(u.id);
    simpanKodeLupa_(null);
    buangFileKode_(k.file);
    return { token: buatSesi_(u.id), id: u.id };
  });
  CacheService.getScriptCache().remove('gagal_' + uname);
  catatLog_(uname, 'ganti_password', 'users', hasil.id, 'Kata sandi diganti lewat lupa kata sandi');
  return { token: hasil.token };
}

// --- Kelola akun (admin) ---------------------------------------------------

function aksiUserList_() {
  return bacaTabel_('users').map(function (u) {
    return { id: u.id, username: u.username, nama: u.nama, role: u.role, aktif: u.aktif === 1, wajibGanti: u.wajib_ganti === 1, login_terakhir: u.login_terakhir };
  });
}

function aksiUserSimpan_(admin, p) {
  var nama = teks_(p.nama, 'Nama', 60, true);
  var role = String(p.role || '');
  if (ROLES.indexOf(role) < 0) throw new AppError('Peran tidak valid.');
  var aktif = p.aktif === false || p.aktif === 0 ? 0 : 1;

  if (!p.id) { // akun baru
    var uname = String(p.username || '').trim().toLowerCase();
    if (!/^[a-z0-9_.]{3,20}$/.test(uname)) throw new AppError('Nama akun 3 sampai 20 karakter: huruf kecil, angka, titik, atau garis bawah, tanpa spasi.');
    var pwSementara = passwordAcak_();
    denganKunci_(function () {
      if (cariId_('users', 'username', uname)) throw new AppError('Nama akun sudah dipakai.');
      var salt = buatSalt_();
      tambahBaris_('users', {
        id: idBaru_('U'), username: uname, nama: nama, role: role, salt: salt,
        hash: hashPassword_(pwSementara, salt), wajib_ganti: 1, aktif: 1, cabut_ms: 0,
        dibuat: sekarang_(), login_terakhir: ''
      });
    });
    catatLog_(admin.username, 'tambah_akun', 'users', uname, 'Akun baru ' + uname + ' (' + role + ')');
    return { username: uname, passwordSementara: pwSementara };
  }

  denganKunci_(function () {
    var u = cariId_('users', 'id', String(p.id));
    if (!u) throw new AppError('Akun tidak ditemukan.');
    if (u.id === admin.id && (role !== u.role || aktif !== 1)) {
      throw new AppError('Anda tidak bisa mengubah peran atau menonaktifkan akun sendiri.');
    }
    var berubah = role !== u.role || aktif !== u.aktif;
    u.nama = nama; u.role = role; u.aktif = aktif;
    if (berubah) { u.cabut_ms = Date.now() - 1; hapusSesiUser_(u.id); }
    ubahBaris_('users', u._baris, u);
  });
  catatLog_(admin.username, 'ubah_akun', 'users', String(p.id), 'Ubah akun: peran ' + role + ', aktif ' + aktif);
  return { ok: true };
}

function aksiUserReset_(admin, p) {
  var pw = passwordAcak_();
  var uname = denganKunci_(function () {
    var u = cariId_('users', 'id', String(p.id || ''));
    if (!u) throw new AppError('Akun tidak ditemukan.');
    u.salt = buatSalt_();
    u.hash = hashPassword_(pw, u.salt);
    u.wajib_ganti = 1;
    u.cabut_ms = Date.now() - 1;
    ubahBaris_('users', u._baris, u);
    hapusSesiUser_(u.id);
    return u.username;
  });
  catatLog_(admin.username, 'reset_password', 'users', String(p.id), 'Buat ulang kata sandi ' + uname);
  return { username: uname, passwordSementara: pw };
}

// --- Admin pertama (dijalankan manual dari editor Apps Script) -------------

/**
 * Membuat akun admin pertama dengan password acak yang ditampilkan di Log eksekusi.
 * Admin wajib menggantinya saat login pertama. Menolak jalan jika sudah ada admin.
 */
function buatAdminPertama() {
  var ada = bacaTabel_('users').some(function (u) { return u.role === 'admin'; });
  if (ada) { Logger.log('Admin sudah ada. Tidak ada yang dibuat.'); return; }
  var pw = passwordAcak_();
  denganKunci_(function () {
    var salt = buatSalt_();
    tambahBaris_('users', {
      id: idBaru_('U'), username: 'admin', nama: 'Administrator', role: 'admin', salt: salt,
      hash: hashPassword_(pw, salt), wajib_ganti: 1, aktif: 1, cabut_ms: 0,
      dibuat: sekarang_(), login_terakhir: ''
    });
  });
  catatLog_('sistem', 'buat_admin', 'users', 'admin', 'Admin pertama dibuat');
  Logger.log('ADMIN DIBUAT.\nUsername: admin\nPassword sementara: ' + pw + '\nSegera login dan ganti password. Catat sekarang, tidak akan ditampilkan lagi.');
}
