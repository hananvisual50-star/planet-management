/**
 * Enkripsi.gs — mengunci isi pemberitahuan (RFC 8291, aes128gcm) supaya hanya HP tujuan yang bisa membacanya;
 * server push Google/Apple hanya melihat data acak. Apps Script tidak punya AES bawaan, jadi ditulis di sini.
 * Hitungan kurva P-256 memakai fungsi di Pemberitahuan.gs. Semua fungsi memakai array byte 0..255.
 */

function byteTeks_(s) { return Utilities.newBlob(s).getBytes().map(function (b) { return b & 255; }); }
function byteHex_(hex) { var o = []; for (var i = 0; i < hex.length; i += 2) o.push(parseInt(hex.substr(i, 2), 16)); return o; }
function hexByte_(b) { return b.map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
/** base64url (dengan atau tanpa "=") -> byte. */
function byteB64_(s) {
  var t = String(s).replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  while (t.length % 4) t += '=';
  return Utilities.base64Decode(t).map(function (b) { return b & 255; });
}
function hmac_(kunci, isi) {
  function s(a) { return a.map(function (b) { return b > 127 ? b - 256 : b; }); }
  return Utilities.computeHmacSha256Signature(s(isi), s(kunci)).map(function (b) { return b & 255; });
}

// ---------- AES-128-GCM ----------
var _sbox = null;
function sbox_() {
  if (_sbox) return _sbox;
  var s = [], p = 1, q = 1;
  function putar(x, n) { return (x << n | x >> (8 - n)) & 255; }
  do {
    p = (p ^ p << 1 ^ (p & 128 ? 0x11b : 0)) & 255;
    q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255;
    if (q & 128) q ^= 9;
    s[p] = q ^ putar(q, 1) ^ putar(q, 2) ^ putar(q, 3) ^ putar(q, 4) ^ 0x63;
  } while (p !== 1);
  s[0] = 0x63;
  return _sbox = s;
}
function aesKunci_(k) {
  var s = sbox_(), w = k.slice(), r = 1;
  for (var i = 16; i < 176; i += 4) {
    var t = w.slice(i - 4, i);
    if (i % 16 === 0) { t = [s[t[1]] ^ r, s[t[2]], s[t[3]], s[t[0]]]; r = r << 1 ^ (r & 128 ? 0x11b : 0); }
    for (var j = 0; j < 4; j++) w[i + j] = w[i - 16 + j] ^ t[j];
  }
  return w;
}
function aesBlok_(w, isi) {
  var s = sbox_(), a = isi.map(function (b, i) { return b ^ w[i]; });
  function kali2(x) { return (x << 1 ^ (x & 128 ? 0x11b : 0)) & 255; }
  for (var r = 1; r <= 10; r++) {
    var b = [];
    for (var i = 0; i < 16; i++) b[i] = s[a[(i + 4 * (i % 4)) % 16]];
    if (r < 10) for (var c = 0; c < 16; c += 4) {
      var x = b.slice(c, c + 4), semua = x[0] ^ x[1] ^ x[2] ^ x[3];
      for (var j = 0; j < 4; j++) b[c + j] = x[j] ^ semua ^ kali2(x[j] ^ x[(j + 1) % 4]);
    }
    for (i = 0; i < 16; i++) a[i] = b[i] ^ w[r * 16 + i];
  }
  return a;
}
/** Hasil: isi terkunci diikuti 16 byte tanda keaslian. */
function aesGcm_(kunci, iv, isi) {
  var w = aesKunci_(kunci), keluar = [], NOL = BigInt(0), SATU = BigInt(1), R = BigInt('0xe1000000000000000000000000000000');
  function blokKe(n) { return aesBlok_(w, iv.concat([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255])); }
  for (var i = 0; i < isi.length; i++) {
    if (i % 16 === 0) var arus = blokKe(2 + i / 16);
    keluar.push(isi[i] ^ arus[i % 16]);
  }
  var h = BigInt('0x' + hexByte_(aesBlok_(w, iv.concat([0, 0, 0, 0]).map(function () { return 0; })))), y = NOL;
  var data = keluar.slice();
  while (data.length % 16) data.push(0);
  data = data.concat(byteHex_(('0'.repeat(32) + (isi.length * 8).toString(16)).slice(-32)));
  for (i = 0; i < data.length; i += 16) {
    var x = y ^ BigInt('0x' + hexByte_(data.slice(i, i + 16))), v = h;
    y = NOL;
    for (var b = 127; b >= 0; b--) {
      if (x >> BigInt(b) & SATU) y ^= v;
      v = v & SATU ? v >> SATU ^ R : v >> SATU;
    }
  }
  var tanda = byteHex_(('0'.repeat(32) + y.toString(16)).slice(-32)), j0 = blokKe(1);
  return keluar.concat(tanda.map(function (t, n) { return t ^ j0[n]; }));
}

// ---------- Web Push ----------
/** Kunci umum HP (base64url 65 byte) -> titik kurva; null kalau bukan titik P-256 yang sah. */
function titikHp_(p256dh) {
  var b = byteB64_(p256dh), p = kurva_().p;
  if (b.length !== 65 || b[0] !== 4) return null;
  var x = BigInt('0x' + hexByte_(b.slice(1, 33))), y = BigInt('0x' + hexByte_(b.slice(33)));
  var B = BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b');
  return x < p && y < p && sisa_(y * y - x * x * x + BigInt(3) * x - B, p) === BigInt(0) ? [x, y] : null;
}
/** Kunci teks untuk satu HP. rahasia dan garam hanya diisi saat pengujian; biasanya selalu acak. */
function kunciIsi_(teks, p256dh, auth, rahasia, garam) {
  var c = kurva_(), hp = titikHp_(p256dh);
  if (!hp) throw new Error('Kunci HP tidak sah.');
  var d = rahasia || acakKurva_('isi'), t = kaliTitik_(d, c.g, c.p);
  var umum = byteHex_('04' + hex64_(t[0]) + hex64_(t[1]));
  garam = garam || byteHex_(hex64_(acakKurva_('garam'))).slice(16);
  var bersama = byteHex_(hex64_(kaliTitik_(d, hp, c.p)[0]));
  var ikm = hmac_(hmac_(byteB64_(auth), bersama), byteTeks_('WebPush: info\u0000').concat(byteB64_(p256dh), umum, [1]));
  var prk = hmac_(garam, ikm);
  var cek = hmac_(prk, byteTeks_('Content-Encoding: aes128gcm\u0000').concat([1])).slice(0, 16);
  var nonce = hmac_(prk, byteTeks_('Content-Encoding: nonce\u0000').concat([1])).slice(0, 12);
  return garam.concat([0, 0, 16, 0, 65], umum, aesGcm_(cek, nonce, byteTeks_(teks).concat([2])));
}
/** Cocokkan dengan contoh resmi di RFC 8291 lampiran A. Dipakai "Periksa sistem". */
function ujiEnkripsi_() {
  var hasil = kunciIsi_('When I grow up, I want to be a watermelon',
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg',
    BigInt('0x' + hexByte_(byteB64_('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'))), byteB64_('DGv6ra1nlYgDCS1FRnbzlw'));
  return hexB64_(hexByte_(hasil)) === 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN';
}
