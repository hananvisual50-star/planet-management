/**
 * Pemberitahuan.gs — mengirim pemberitahuan ke HP lewat Web Push (VAPID, RFC 8292), tanpa layanan tambahan.
 * Pesan dikirim tanpa isi; tulisannya ada di pwa/sw.js. Kunci dibuat sendiri dan disimpan di Script Property PUSH_KUNCI.
 * Butuh izin script.external_request (appsscript.json).
 */

/** Hanya server push resmi yang boleh dituju, supaya server tidak bisa disuruh membuka alamat sembarangan. */
var PUSH_ALAMAT = /^(https:\/\/(?:fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com))\/[\x21-\x7e]+$/;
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
    isi = denganKunci(function () {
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

/** Kirim ke satu HP. Hasil: 'terkirim' (diterima server push), 'mati' (HP sudah tidak terdaftar), atau 'gagal'. */
function kirimPush_(alamat) {
  var kunci = kunciPush_(), asal = PUSH_ALAMAT.exec(alamat)[1];
  var r = UrlFetchApp.fetch(alamat, {
    method: 'post', payload: '', muteHttpExceptions: true, followRedirects: false,
    headers: { TTL: '86400', Urgency: 'high', Authorization: 'vapid t=' + tandaPush_(asal, kunci) + ', k=' + kunci.publik }
  });
  var kode = r.getResponseCode();
  if (kode >= 200 && kode < 300) return 'terkirim';
  if (kode === 404 || kode === 410) return 'mati';
  console.error('Pemberitahuan ditolak ' + asal + ': ' + kode + ' ' + r.getContentText().slice(0, 200));
  return 'gagal';
}

// ---------- Aksi ----------
function aksiPushKunci() { return { kunci: kunciPush_().publik }; }

/** Pemberitahuan percobaan ke HP yang meminta. Alamat HP tidak disimpan. */
function aksiPushCoba(user, p) {
  var alamat = teks_(p.alamat, 'Alamat HP', 1000, true);
  if (!PUSH_ALAMAT.test(alamat)) throw new AppError('HP atau browser ini belum didukung.');
  var cache = CacheService.getScriptCache(), tanda = 'pushcoba_' + user.id;
  if (cache.get(tanda)) throw new AppError('Tunggu setengah menit sebelum mencoba lagi.');
  cache.put(tanda, '1', 30);
  Utilities.sleep(PUSH_JEDA_DETIK * 1000); // tetap berjalan walaupun aplikasi sudah ditutup
  var hasil = kirimPush_(alamat);
  if (hasil === 'mati') { cache.remove(tanda); throw new AppError('HP ini perlu didaftarkan ulang. Tekan "Coba pemberitahuan" sekali lagi.', 'PUSH_MATI'); }
  if (hasil !== 'terkirim') throw new AppError('Pemberitahuan gagal dikirim. Hubungi admin.');
  return { terkirim: true };
}
