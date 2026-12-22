'use strict';
/**
 * Preview lokal Planet Production — TANPA deploy.
 * Menjalankan kode .gs ASLI di Node dengan layanan Google tiruan (gas-mock.js),
 * dan menyajikan index.html + css.html + js.html dengan google.script.run tiruan.
 *   Jalankan:  node preview/server.js   (lalu buka http://127.0.0.1:5173)
 * Ubah .html -> cukup refresh browser. Ubah .gs -> server otomatis memuat ulang (data & sesi di-reset).
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const vm = require('vm');
const mock = require('./gas-mock');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 5173);
const URUTAN = ['Config', 'Data', 'Auth', 'Jadwal', 'Nota', 'Keuangan', 'GajiVj', 'Untung', 'Tabel', 'Pemberitahuan', 'Uji', 'Backup', 'Main'];
const PW_TES = 'tes12345';

let ctx = null, versi = '';

function versiGs() {
  return URUTAN.map((n) => fs.statSync(path.join(ROOT, n + '.gs')).mtimeMs).join('|');
}

function bangunKonteks() {
  for (const k of Object.keys(mock.props)) delete mock.props[k];
  Object.assign(mock.props, { SPREADSHEET_ID: 'SS-PREVIEW', NOTA_FOLDER_ID: 'FOLDER-NOTA', BACKUP_FOLDER_ID: 'FOLDER-BACKUP', PEPPER: 'pepper-preview-lokal' });
  const HtmlService = { createHtmlOutputFromFile: (n) => ({ getContent: () => fs.readFileSync(path.join(ROOT, n + '.html'), 'utf8') }) };
  const c = vm.createContext({ console, HtmlService, ...mock });
  for (const n of URUTAN) vm.runInContext(fs.readFileSync(path.join(ROOT, n + '.gs'), 'utf8'), c, { filename: n + '.gs' });
  seed(c);
  return c;
}

function seed(c) {
  const run = (kode) => vm.runInContext(kode, c);
  // Tab + header (sama seperti setupAwal, versi memori)
  run(`
    var ss = SpreadsheetApp.openById('SS-PREVIEW');
    ss.getSheets().forEach(function (s) { ss.deleteSheet(s); });
    Object.keys(SCHEMA).forEach(function (n) { ss.insertSheet(n).appendRow(SCHEMA[n]); });
    Object.keys(CONFIG_DEFAULT).forEach(function (k) { tambahBaris('app_config', { kunci: k, isi: CONFIG_DEFAULT[k] }); });
  `);
  // Akun tes: semuanya berpassword "tes12345", tidak wajib ganti password
  run(`
    [['admin', 'Admin Tes', 'admin'], ['orkes', 'Editor Orkes', 'editor_orkes'], ['vl', 'Editor VL', 'editor_vl'], ['crew', 'Crew Tes', 'crew']].forEach(function (u) {
      var salt = buatSalt_();
      tambahBaris('users', { id: idBaru('U'), username: u[0], nama: u[1], role: u[2], salt: salt, hash: hashPassword_('${PW_TES}', salt), wajib_ganti: 0, aktif: 1, cabut_ms: 0, dibuat: sekarang_(), login_terakhir: '' });
    });
    [['Par LED 54', 'Lighting', 20], ['Moving Head', 'Lighting', 8], ['Speaker Line Array', 'Sound', 6], ['Mixer Digital', 'Sound', 2],
     ['Panel LED P3 (kabinet)', 'Videotron', 40], ['Truss 3m', 'Rigging', 12], ['Kamera Cinema', 'Shooting', 2]].forEach(function (a) {
      tambahBaris('alat', { id: idBaru('A'), nama: a[0], kategori: a[1], jumlah: a[2], satuan: 'unit', status: 'baik', catatan: '' });
    });
  `);
  // Contoh jadwal di bulan berjalan (termasuk satu bentrok crew "Budi" supaya peringatan bisa dicoba)
  run(`
    var now = new Date(), y = now.getFullYear(), m = ('0' + (now.getMonth() + 1)).slice(-2);
    function t(d) { return y + '-' + m + '-' + ('0' + d).slice(-2); }
    var alat = {}; bacaTabel('alat').forEach(function (a) { alat[a.nama] = a.id; });
    function j(jenis, d1, d2, judul, klien, lokasi, jm, js, detail, crew, al, harga) {
      tambahBaris(JENIS[jenis].sheet, { id: idBaru(JENIS[jenis].prefix), tanggal_mulai: t(d1), tanggal_selesai: t(d2), judul: judul, klien: klien, lokasi: lokasi,
        jam_mulai: jm, jam_selesai: js, detail: detail, crew: crew, alat: JSON.stringify(al), harga: harga, catatan: '', nota_no: '', nota_foto: '[]',
        status: 'pasti', dibuat_oleh: 'admin', dibuat: sekarang_(), diubah: sekarang_(), waktu: jm ? (jm < '12' ? 'PAGI' : jm < '18' ? 'SIANG' : 'MALAM') : 'SIANG', link_peta: '', teknis: '{}', sumber: '', peran: jenis === 'talent' ? 'MC' : '' });
    }
    j('orkes', 5, 5, 'Orkes Pernikahan Sari', 'Ibu Sari', 'Gedung Serbaguna', '19:00', '23:00', 'Paket 8 pemain', 'Budi, Andi', [{ id: alat['Speaker Line Array'], qty: 4 }], 3500000);
    j('vl', 12, 13, 'Videotron Konser Kampus', 'BEM Universitas', 'Lapangan Utama', '08:00', '22:00', 'LED P3 6x3 m', 'Budi, Citra', [{ id: alat['Panel LED P3 (kabinet)'], qty: 36 }], 12000000);
    j('rental', 12, 12, 'Sewa Lighting Gathering', 'PT Maju', 'Hotel Melati', '', '', 'Paket lighting', 'Dedi', [{ id: alat['Par LED 54'], qty: 16 }, { id: alat['Moving Head'], qty: 4 }], 2500000);
    j('talent', 18, 18, 'Booking MC Wisuda', 'SMK Nusantara', 'Aula SMK', '09:00', '12:00', 'MC Rani', '', [], 1500000);
    j('orkes', 25, 25, 'Orkes Ulang Tahun', 'Pak Joko', 'Rumah Pak Joko', '14:00', '17:00', 'Paket 5 pemain', 'Andi', [], 2000000);
  `);
}

function muatUlangBilaPerlu() {
  const v = versiGs();
  if (v !== versi) {
    ctx = bangunKonteks(); versi = v;
    console.log('[preview] kode .gs dimuat (data contoh di-reset).');
  }
}

const SHIM = `<script>
window.google={script:{run:(function(){function mk(ok,fail){return{
withSuccessHandler:function(f){return mk(f,fail)},withFailureHandler:function(f){return mk(ok,f)},
api:function(a,t,p){fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({aksi:a,token:t,payload:p})})
.then(function(r){return r.json()}).then(function(d){ok&&ok(d)}).catch(function(e){fail&&fail(e)})}}}
return mk(null,null)})()}};
</script>`;

function halaman() {
  const baca = (n) => fs.readFileSync(path.join(ROOT, n), 'utf8');
  return baca('index.html')
    .replace(/<\?!=\s*include\('(\w+)'\);?\s*\?>/g, (_, n) => baca(n + '.html'))
    .replace("var PWA = 'https://hananvisual50-star.github.io'", `var PWA = 'http://127.0.0.1:${PORT + 1}'`)
    .replace('<head>', '<head>' + SHIM)
    .replace('<title>', '<title>[PREVIEW] ');
}

// PWA lokal di PORT + 1: membungkus preview, seperti GitHub Pages membungkus web asli
const JENIS_FILE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  const nama = path.basename(req.url.split('?')[0]) || 'index.html', file = path.join(ROOT, 'pwa', nama);
  if (!JENIS_FILE[path.extname(nama)] || !fs.existsSync(file)) { res.writeHead(404); return res.end('Tidak ada'); }
  let isi = fs.readFileSync(file);
  if (nama === 'app.js') isi = isi.toString().replace('__ALAMAT_WEB__', `http://127.0.0.1:${PORT}/`).replace(/var ASAL = .*/, `var ASAL = /^http:\\/\\/127\\.0\\.0\\.1:${PORT}$/;`);
  if (nama === 'index.html') isi = isi.toString().replace('frame-src ', `frame-src http://127.0.0.1:${PORT} `);
  res.writeHead(200, { 'Content-Type': JENIS_FILE[path.extname(nama)], 'Cache-Control': 'no-store' });
  res.end(isi);
}).listen(PORT + 1, '127.0.0.1');

http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api') {
    const bagian = [];
    req.on('data', (d) => bagian.push(d));
    req.on('end', () => {
      let keluar;
      try {
        muatUlangBilaPerlu();
        const { aksi, token, payload } = JSON.parse(Buffer.concat(bagian).toString('utf8'));
        keluar = JSON.stringify(ctx.api(aksi, token, payload));
      } catch (e) {
        console.error(e);
        keluar = JSON.stringify({ ok: false, error: 'Galat preview: ' + e.message });
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(keluar);
    });
  } else if (req.method === 'GET' && (req.url === '/' || req.url.startsWith('/?'))) {
    try {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(halaman());
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  } else { res.writeHead(404); res.end('Tidak ada'); }
}).listen(PORT, '127.0.0.1', () => {
  muatUlangBilaPerlu();
  console.log('\nPREVIEW siap: http://127.0.0.1:' + PORT);
  console.log('PWA lokal   : http://127.0.0.1:' + (PORT + 1));
  console.log('Login tes (password semua: ' + PW_TES + '): admin | orkes | vl | crew\n');
});
