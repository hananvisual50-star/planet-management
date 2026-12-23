/**
 * Ringkasan.gs — pilihan bulan/tahun yang dipakai semua halaman, dan ringkasan pengingat di halaman utama.
 */

/** Periode yang dipilih di layar: 'YYYY-MM' = satu bulan, 'YYYY' = satu tahun, '' = semua. */
function cekPeriode_(v) {
  if (typeof v !== 'string' || !/^(20\d{2}(-(0[1-9]|1[0-2]))?)?$/.test(v)) throw new AppError('Bulan tidak valid.');
  return v;
}
function diPeriode_(tgl, periode) { return tgl.indexOf(periode) === 0; }
/** Jadwal beberapa hari ikut di setiap bulan yang dilewatinya. */
function lewatPeriode_(r, periode) {
  var n = periode.length;
  return r.tanggal_mulai.slice(0, n) <= periode && r.tanggal_selesai.slice(0, n) >= periode;
}

function hariIni_() { return Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd'); }

function besok_(tgl) {
  var p = tgl.split('-');
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + 1)).toISOString().slice(0, 10);
}

/** Pengingat di halaman utama: acara hari ini dan acara besok. */
function ringkasan_(user, jadwal, bayar) {
  var ini = hariIni_(), besok = besok_(ini);
  function pada(tgl) {
    return jadwal.filter(function (r) { return r.status !== 'batal' && r.tanggal_mulai <= tgl && r.tanggal_selesai >= tgl; })
      .sort(urutWaktu_).map(function (r) { return keEvent_(r, user, bayar); });
  }
  var hasil = { hariIni: pada(ini), besok: pada(besok) };
  if (user.role === 'admin') hasil.umurSalinan = umurSalinan_();
  return hasil;
}

