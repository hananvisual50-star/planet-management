'use strict';
/**
 * Penjaga keamanan. google.script.run membuka SEMUA fungsi .gs yang namanya tidak berakhiran "_" kepada siapa pun
 * yang tahu alamat web, tanpa masuk akun. Hanya fungsi di daftar ini yang boleh terbuka; yang lain wajib berakhiran "_".
 * Jalankan: node scripts/cek-pintu.js (otomatis di setiap Pull Request dan sebelum pemasangan).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const BOLEH = [
  'doGet', 'include', 'api',
  'backupHarian', 'pengingatJadwal',        // pemicu waktu: tanpa hasil, aman dipanggil berulang
  'setupOtomatis', 'buatAdminPertama',      // dijalankan dari editor: tidak berbuat apa-apa kalau sudah siap
  'AppError'
];
const akar = path.join(__dirname, '..'), salah = [];
fs.readdirSync(akar).filter((f) => f.endsWith('.gs')).forEach((f) => {
  // Dijalankan supaya bentuk apa pun terbaca (function, var x = function, ...), bukan hanya dicari dari tulisannya
  const isi = vm.createContext({}), awal = new Set(Object.getOwnPropertyNames(isi)), kode = fs.readFileSync(path.join(akar, f), 'utf8');
  vm.runInContext(kode, isi, { filename: f });
  Object.getOwnPropertyNames(isi).filter((n) => !awal.has(n) && typeof isi[n] === 'function').forEach((n) => { if (!n.endsWith('_') && !BOLEH.includes(n)) salah.push(f + ': ' + n); });
  (kode.match(/^(?:const|let|class)\s+\w+/gm) || []).forEach((n) => salah.push(f + ': pakai var atau function, bukan "' + n + '"'));
});
if (salah.length) {
  console.error('Fungsi berikut bisa dipanggil siapa pun tanpa masuk akun. Beri akhiran "_":\n  ' + salah.join('\n  '));
  process.exit(1);
}
console.log('Hanya fungsi yang diizinkan yang terbuka.');
