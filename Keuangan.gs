/**
 * Keuangan.gs — tagihan yang belum lunas, rekap bulanan, dan ringkasan pengingat di halaman utama.
 * Bayaran artis (JENIS.biaya) adalah uang keluar: tidak masuk tagihan, di rekap dihitung terpisah.
 * Hanya menghitung jenis jadwal yang boleh diurus akun tersebut. Jadwal berstatus "batal" tidak ditagih.
 */

function hariIni_() { return Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd'); }

function besok_(tgl) {
  var p = tgl.split('-');
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + 1)).toISOString().slice(0, 10);
}

/** Jadwal yang belum lunas, acara paling lama lebih dulu. */
function belumLunas_(user, jadwal, bayar) {
  return jadwal.filter(function (r) {
    return !JENIS[r._jenis].biaya && bisaEdit_(user, r._jenis) && r.status !== 'batal' && r.harga > (bayar[r.id] || 0);
  }).sort(urutWaktu_);
}

/** Pengingat di halaman utama: acara hari ini, acara besok, dan jumlah tagihan (kru tidak menerima tagihan). */
function ringkasan_(user, jadwal, alatMap, bayar) {
  var ini = hariIni_(), besok = besok_(ini);
  function pada(tgl) {
    return jadwal.filter(function (r) { return r.status !== 'batal' && r.tanggal_mulai <= tgl && r.tanggal_selesai >= tgl; })
      .sort(urutWaktu_).map(function (r) { return keEvent_(r, user, alatMap, bayar); });
  }
  var hasil = { hariIni: pada(ini), besok: pada(besok) };
  if (user.role !== 'crew') {
    var l = belumLunas_(user, jadwal, bayar);
    hasil.tagihan = {
      jumlah: l.length,
      sisa: l.reduce(function (n, r) { return n + r.harga - (bayar[r.id] || 0); }, 0),
      lewat: l.filter(function (r) { return r.tanggal_selesai < ini; }).length
    };
  }
  if (user.role === 'admin') hasil.umurSalinan = umurSalinan_();
  return hasil;
}

/** Semua jadwal yang belum lunas, termasuk yang acaranya sudah lewat. */
function aksiTagihanList(user) {
  var am = petaAlat_(), bm = petaBayar_(), semua = semuaJadwal_();
  return {
    hariIni: hariIni_(),
    events: belumLunas_(user, semua, bm).map(function (r) { return keEvent_(r, user, am, bm); }),
    // Jadwal yang menempel ke orkes tidak dihitung: harganya sering sudah masuk harga orkes
    tanpaHarga: semua.filter(function (r) { return !JENIS[r._jenis].biaya && bisaEdit_(user, r._jenis) && r.status !== 'batal' && !r.harga && !r.sumber; }).length
  };
}

/**
 * p = { bulan: 'YYYY-MM' }. jenis & pembayaran = uang masuk, artis = uang keluar (null kalau tidak mengurus artis). Uang dihitung dari tanggal bayar;
 * jumlah acara, nilai, dan sisa dihitung dari acara yang mulai di bulan itu.
 */
function aksiRekap(user, p) {
  var bulan = String(p.bulan || '');
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(bulan)) throw new AppError('Bulan tidak valid.');
  var bm = petaBayar_(), per = {}, judul = {};
  Object.keys(JENIS).forEach(function (j) { if (bisaEdit_(user, j)) per[j] = { jenis: j, acara: 0, nilai: 0, sisa: 0, masuk: 0 }; }); // untuk artis, masuk = uang yang sudah diberikan
  semuaJadwal_().forEach(function (r) {
    var x = per[r._jenis];
    if (!x) return;
    judul[r.id] = r._jenis === 'talent' ? r.detail : r.judul;
    if (r.status === 'batal' || r.tanggal_mulai.slice(0, 7) !== bulan) return;
    x.acara++;
    x.nilai += r.harga;
    x.sisa += Math.max(0, r.harga - (bm[r.id] || 0));
  });
  var bayar = bacaTabel('pembayaran').filter(function (b) { return per[b.jenis] && b.tanggal.slice(0, 7) === bulan; });
  bayar.forEach(function (b) { per[b.jenis].masuk += b.jumlah; });
  bayar.sort(function (a, b) { return (b.tanggal + b.kwitansi_no).localeCompare(a.tanggal + a.kwitansi_no); });
  return {
    bulan: bulan,
    jenis: Object.keys(per).filter(function (j) { return !JENIS[j].biaya; }).map(function (j) { return per[j]; }),
    artis: per.talent || null,
    pembayaran: baris(false),
    bayaran: baris(true)
  };
  function baris(biaya) {
    return bayar.filter(function (b) { return !!JENIS[b.jenis].biaya === biaya; }).map(function (b) {
      return { tanggal: b.tanggal, jumlah: b.jumlah, untuk: b.untuk, terima_dari: b.terima_dari, kwitansi_no: b.kwitansi_no, judul: judul[b.jadwal_id] || '' };
    });
  }
}
