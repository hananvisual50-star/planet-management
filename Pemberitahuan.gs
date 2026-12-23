/**
 * Pemberitahuan.gs — mengirim pemberitahuan ke HP lewat Web Push (VAPID, RFC 8292), tanpa layanan tambahan.
 * Isi pesan dikunci di Enkripsi.gs dan ditampilkan pwa/sw.js; kapan dan apa yang dikirim diputuskan di Pengingat.gs. Kunci pengirim dibuat sendiri dan disimpan di Script Property PUSH_KUNCI.
 * Butuh izin script.external_request (appsscript.json).
 */

/** Hanya server push resmi yang boleh dituju, supaya server tidak bisa disuruh membuka alamat sembarangan. */
var PUSH_ALAMAT = /^(https:\/\/(?:fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com))\/[\x21-\x7e]+$/;
var PUSH_MAKS_HP = 10; // per akun; yang paling lama terdaftar dilepas
var PUSH_JEDA_DETIK = 15; // waktu untuk menutup aplikasi sebelum pemberitahuan percobaan dikirim

/** Kurva P-256. Angka dibuat saat dipanggil. Apps Script tidak punya tanda tangan ES256 bawaan. */
function kurva_() {
  return {
    p: BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'),
    n: BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
    g: [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'),
      BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')]
  };
}
function sisa_(a, m) { var r = a % m; return r < BigInt(0) ? r + m : r; }
/** Kebalikan a (mod m), cara Euclid. */
function balik_(a, m) {
  var r0 = m, r1 = sisa_(a, m), t0 = BigInt(0), t1 = BigInt(1), q, x;
  while (r1 > BigInt(0)) {
    q = r0 / r1;
    x = r0 - q * r1; r0 = r1; r1 = x;
    x = t0 - q * t1; t0 = t1; t1 = x;
  }
  return sisa_(t0, m);
}
/** Jumlah dua titik; null = titik nol. */
function tambahTitik_(a, b, p) {
  if (!a) return b;
  if (!b) return a;
  var m;
  if (a[0] === b[0]) {
    if (sisa_(a[1] + b[1], p) === BigInt(0)) return null;
    m = BigInt(3) * (a[0] * a[0] - BigInt(1)) * balik_(BigInt(2) * a[1], p); // koefisien a kurva = -3
  } else m = (b[1] - a[1]) * balik_(b[0] - a[0], p);
  m = sisa_(m, p);
  var x = sisa_(m * m - a[0] - b[0], p);
  return [x, sisa_(m * (a[0] - x) - a[1], p)];
}
function kaliTitik_(k, titik, p) {
  var hasil = null;
  while (k > BigInt(0)) {
    if (k % BigInt(2) === BigInt(1)) hasil = tambahTitik_(hasil, titik, p);
    titik = tambahTitik_(titik, titik, p);
    k = k / BigInt(2);
  }
  return hasil;
}

function hex64_(angka) { return ('0'.repeat(64) + angka.toString(16)).slice(-64); }
/** Hex -> base64url tanpa "=". */
function hexB64_(hex) {
  var b = [];
  for (var i = 0; i < hex.length; i += 2) { var v = parseInt(hex.substr(i, 2), 16); b.push(v > 127 ? v - 256 : v); }
  return Utilities.base64EncodeWebSafe(b).replace(/=+$/, '');
}
function teksB64_(teks) { return Utilities.base64EncodeWebSafe(teks).replace(/=+$/, ''); }
/** Angka acak 1..n-1 untuk kunci dan tanda tangan. */
function acakKurva_(tambahan) {
  var acak = sha256_(tambahan + Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
  return BigInt('0x' + acak) % (kurva_().n - BigInt(1)) + BigInt(1);
}

/** Pasangan kunci pengirim { rahasia, publik }. Dibuat sekali; kalau diganti, semua HP harus menyalakan ulang. */
function kunciPush_() {
  var props = PropertiesService.getScriptProperties(), isi = props.getProperty('PUSH_KUNCI');
  if (!isi) {
    isi = denganKunci_(function () {
      var ada = props.getProperty('PUSH_KUNCI');
      if (ada) return ada;
      var c = kurva_(), d = acakKurva_(''), t = kaliTitik_(d, c.g, c.p);
      var baru = JSON.stringify({ rahasia: hex64_(d), publik: hexB64_('04' + hex64_(t[0]) + hex64_(t[1])) });
      props.setProperty('PUSH_KUNCI', baru);
      return baru;
    });
  }
  return JSON.parse(isi);
}

/** Tanda pengenal pengirim (JWT ES256) untuk satu server push, berlaku 12 jam. */
function tandaPush_(asal, kunci) {
  var c = kurva_(), d = BigInt('0x' + kunci.rahasia);
  var isi = teksB64_(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' +
    teksB64_(JSON.stringify({ aud: asal, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://hananvisual50-star.github.io/planet-management/' }));
  var z = BigInt('0x' + sha256_(isi)), r = BigInt(0), s = BigInt(0);
  while (r === BigInt(0) || s === BigInt(0)) {
    var k = acakKurva_(kunci.rahasia + isi);
    r = kaliTitik_(k, c.g, c.p)[0] % c.n;
    s = sisa_(balik_(k, c.n) * (z + r * d), c.n);
  }
  return isi + '.' + hexB64_(hex64_(r) + hex64_(s));
}

/**
 * Kirim beberapa pesan sekaligus. daftar = [{ hp: baris hp_notif, isi: { j, i, t }, umur: detik }].
 * Hasil per pesan: 'terkirim' (diterima server push), 'mati' (HP sudah tidak terdaftar, barisnya dihapus), atau 'gagal'.
 */
function kirimPush_(daftar) {
  var kunci = kunciPush_(), tanda = {}, hasil = [], minta = [], nomor = [], mati = {};
  daftar.forEach(function (d, n) {
    hasil[n] = 'gagal';
    try {
      var asal = PUSH_ALAMAT.exec(d.hp.alamat)[1];
      tanda[asal] = tanda[asal] || tandaPush_(asal, kunci);
      minta.push({
        url: d.hp.alamat, method: 'post', muteHttpExceptions: true, followRedirects: false, contentType: 'application/octet-stream',
        payload: kunciIsi_(JSON.stringify(d.isi), d.hp.p256dh, d.hp.auth).map(function (b) { return b > 127 ? b - 256 : b; }),
        headers: { TTL: String(d.umur), Urgency: 'high', 'Content-Encoding': 'aes128gcm', Authorization: 'vapid t=' + tanda[asal] + ', k=' + kunci.publik }
      });
      nomor.push(n);
    } catch (e) { console.error('Pemberitahuan tidak bisa disiapkan: ' + e); }
  });
  if (!minta.length) return hasil;
  var jawab;
  try { jawab = UrlFetchApp.fetchAll(minta); } catch (e) { console.error('Pemberitahuan tidak terkirim: ' + e); return hasil; }
  jawab.forEach(function (r, i) {
    var kode = r.getResponseCode(), d = daftar[nomor[i]];
    if (kode >= 200 && kode < 300) hasil[nomor[i]] = 'terkirim';
    else if (kode === 404 || kode === 410) { hasil[nomor[i]] = 'mati'; mati[d.hp.alamat] = 1; }
    else console.error('Pemberitahuan ditolak: ' + kode + ' ' + r.getContentText().slice(0, 200));
  });
  if (Object.keys(mati).length) denganKunci_(function () { hapusHp_(function (h) { return mati[h.alamat]; }); });
  return hasil;
}

// ---------- HP yang terdaftar (tab hp_notif) ----------
/** Hapus HP yang cocok. Di dalam kunci. */
function hapusHp_(cocok) {
  bacaTabel_('hp_notif').filter(cocok).reverse().forEach(function (h) { hapusBaris_('hp_notif', h._baris); });
}
function alamatHp_(p) {
  var alamat = teks_(p.alamat, 'Alamat HP', 1000, true);
  if (!PUSH_ALAMAT.test(alamat)) throw new AppError('HP atau browser ini belum didukung.');
  return alamat;
}

// ---------- Aksi ----------
function aksiPushKunci_() { return { kunci: kunciPush_().publik }; }

/** Daftarkan HP ini ke akun yang sedang masuk. Satu HP hanya milik satu akun: yang terakhir masuk. */
function aksiPushDaftar_(user, p) {
  var alamat = alamatHp_(p), p256dh = String(p.p256dh || '').replace(/=+$/, ''), auth = String(p.auth || '').replace(/=+$/, '');
  if (!/^[\w-]{87}$/.test(p256dh) || !/^[\w-]{22}$/.test(auth) || !titikHp_(p256dh)) throw new AppError('HP atau browser ini belum didukung.');
  function sama(h) { return h.alamat === alamat && h.user_id === user.id && h.p256dh === p256dh && h.auth === auth; }
  if (bacaTabel_('hp_notif').some(sama)) return { ok: true };
  denganKunci_(function () {
    hapusHp_(function (h) { return h.alamat === alamat; });
    var milik = bacaTabel_('hp_notif').filter(function (h) { return h.user_id === user.id; });
    var buang = milik.slice(0, Math.max(0, milik.length - PUSH_MAKS_HP + 1)).map(function (h) { return h.id; });
    hapusHp_(function (h) { return buang.indexOf(h.id) >= 0; });
    tambahBaris_('hp_notif', { id: idBaru_('HP'), user_id: user.id, alamat: alamat, p256dh: p256dh, auth: auth, dibuat: sekarang_() });
  });
  catatLog_(user.username, 'nyalakan_pemberitahuan', 'hp_notif', '', 'Pemberitahuan dinyalakan di HP');
  return { ok: true };
}

function aksiPushLepas_(user, p) {
  var alamat = alamatHp_(p);
  denganKunci_(function () { hapusHp_(function (h) { return h.alamat === alamat && h.user_id === user.id; }); });
  return { ok: true };
}

/** Pemberitahuan percobaan ke HP yang meminta (harus HP milik akun ini). */
function aksiPushCoba_(user, p) {
  var alamat = alamatHp_(p);
  var hp = bacaTabel_('hp_notif').filter(function (h) { return h.alamat === alamat && h.user_id === user.id; })[0];
  if (!hp) throw new AppError('Pemberitahuan di HP ini belum menyala. Tekan "Nyalakan pemberitahuan" dulu.', 'PUSH_MATI');
  var cache = CacheService.getScriptCache(), tanda = 'pushcoba_' + user.id;
  if (cache.get(tanda)) throw new AppError('Tunggu setengah menit sebelum mencoba lagi.');
  cache.put(tanda, '1', 30);
  Utilities.sleep(PUSH_JEDA_DETIK * 1000); // tetap berjalan walaupun aplikasi sudah ditutup
  var hasil = kirimPush_([{ hp: hp, isi: { j: 'Planet Production', i: 'Pemberitahuan berhasil masuk di HP ini.', t: 'coba' }, umur: 3600 }])[0];
  if (hasil === 'mati') { cache.remove(tanda); throw new AppError('HP ini perlu didaftarkan ulang. Tekan "Nyalakan pemberitahuan" lagi.', 'PUSH_MATI'); }
  if (hasil !== 'terkirim') throw new AppError('Pemberitahuan gagal dikirim. Hubungi admin.');
  return { terkirim: true };
}
