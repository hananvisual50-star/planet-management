/**
 * Impor.gs — memasukkan banyak jadwal sekaligus dari daftar teks (catatan lama). Hanya admin.
 * Satu baris: tanggal ; sampai ; waktu ; jenis (orkes/vl/sewa) ; nama acara ; pakai ; alamat ; nomor WA ; tulisan asli
 * pakai = video, lampu, rigging dipisah +, boleh dengan keterangan: video(4x2)+lampu(6 beam)+rigging
 * Baris kosong dan baris berawalan # dilewati. Jadwal yang sudah ada tidak dimasukkan dua kali.
 * Data pelanggan TIDAK ditulis di repo: daftarnya ditempel admin di halaman Pengaturan.
 */

var TANDA_IMPOR = 'catatan lama'; // isi kolom dibuat_oleh, dipakai untuk membatalkan

function bacaImpor_(teks) {
  if (typeof teks !== 'string' || !teks.trim()) throw new AppError('Daftarnya masih kosong.');
  if (teks.length > 200000) throw new AppError('Daftarnya terlalu panjang. Bagi menjadi beberapa bagian.');
  var JENISNYA = { orkes: 'orkes', vl: 'vl', sewa: 'rental' };
  var hasil = [], salah = [];
  teks.split(/\r?\n/).forEach(function (baris, i) {
    if (!baris.trim() || baris.trim().charAt(0) === '#') return;
    try {
      var k = baris.split(';').map(function (x) { return x.trim(); });
      if (k.length !== 9) throw new AppError('Harus ada 9 bagian yang dipisah tanda titik koma (;).');
      var jenis = JENISNYA[k[3].toLowerCase()];
      if (!jenis) throw new AppError('Jenis harus orkes, vl, atau sewa.');
      var pakai = {}, ket = {};
      k[5].toLowerCase().split('+').forEach(function (x) {
        x = x.trim();
        if (!x) return;
        var m = /^(video|lampu|rigging)(?:\(([^()]*)\))?$/.exec(x);
        if (!m) throw new AppError('Bagian "pakai" hanya boleh video, lampu, atau rigging.');
        pakai[m[1]] = true;
        ket[m[1]] = (m[2] || '').trim();
      });
      var d = bersihkanJadwal_(jenis, {
        tanggal_mulai: k[0], tanggal_selesai: k[1], waktu: k[2].toUpperCase(), judul: k[4], lokasi: k[6],
        catatan: ('Catatan lama: ' + k[8]).slice(0, 500), teknis: { videotron: !!pakai.video, lighting: !!pakai.lampu, rigging: !!pakai.rigging, ukuran: ket.video, ket_lighting: ket.lampu, ket_rigging: ket.rigging }
      });
      d.hp = hp_(k[7]);
      hasil.push({ jenis: jenis, data: d, pakai: pakai, ket: ket });
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      salah.push('Baris ' + (i + 1) + ': ' + e.message);
    }
  });
  if (!hasil.length && !salah.length) throw new AppError('Tidak ada jadwal di daftar itu.');
  return { jadwal: hasil, salah: salah };
}

function kunciImpor_(jenis, r) { return [jenis, r.tanggal_mulai, r.waktu, r.judul.toLowerCase()].join('|'); }

/** Pisahkan yang baru dari yang sudah ada di web (atau dobel di daftar). */
function pilahImpor_(daftar) {
  var ada = {};
  semuaJadwal_().forEach(function (r) { ada[kunciImpor_(r._jenis, r)] = true; });
  return daftar.filter(function (x) {
    var k = kunciImpor_(x.jenis, x.data);
    if (ada[k]) return false;
    return (ada[k] = true);
  });
}

/** Tulis banyak baris sekaligus. Di dalam kunci. */
function tambahBanyak_(nama, daftar) {
  if (!daftar.length) return;
  var sh = tab_(nama), awal = sh.getLastRow() + 1, kurang = awal + daftar.length - 1 - sh.getMaxRows();
  if (kurang > 0) sh.insertRowsAfter(sh.getMaxRows(), kurang);
  sh.getRange(awal, 1, daftar.length, SCHEMA[nama].length).setValues(daftar.map(function (o) { return baris_(nama, o); }));
}

function aksiImporPeriksa(user, p) {
  var b = bacaImpor_(p.teks), baru = pilahImpor_(b.jadwal), jumlah = {};
  baru.forEach(function (x) { jumlah[x.jenis] = (jumlah[x.jenis] || 0) + 1; });
  return { terbaca: b.jadwal.length, baru: baru.length, sudahAda: b.jadwal.length - baru.length, jumlah: jumlah, salah: b.salah.slice(0, 20), jumlahSalah: b.salah.length };
}

function aksiImporSimpan(user, p) {
  var b = bacaImpor_(p.teks);
  if (b.salah.length) throw new AppError('Masih ada baris yang salah. Perbaiki dulu, lalu periksa lagi.');
  var jumlah = denganKunci(function () {
    var baru = pilahImpor_(b.jadwal), per = {};
    function baris(jenis, d, teknis, sumber) {
      var r = {
        id: idBaru(JENIS[jenis].prefix), tanggal_mulai: d.tanggal_mulai, tanggal_selesai: d.tanggal_selesai, judul: d.judul, klien: '', lokasi: d.lokasi,
        jam_mulai: '', jam_selesai: '', detail: d.detail || '', crew: '', alat: '[]', harga: 0, catatan: d.catatan, nota_no: '', nota_foto: '[]', status: 'pasti',
        dibuat_oleh: TANDA_IMPOR, dibuat: sekarang_(), waktu: d.waktu, link_peta: '', teknis: JSON.stringify(teknis), sumber: sumber, peran: '', hp: d.hp
      };
      r.diubah = r.dibuat;
      (per[jenis] = per[jenis] || []).push(r);
      return r;
    }
    baru.forEach(function (x) {
      var d = x.data, v = x.pakai, k = x.ket, led = v.video ? k.video || 'Ya' : '', lampu = v.lampu ? k.lampu || 'Ya' : '';
      if (x.jenis !== 'orkes') { baris(x.jenis, d, d.teknis, ''); return; }
      // Orkes yang memakai videotron/lighting: sama seperti mengisi Pembagian, jadwal videotronnya ikut dibuat (untuk VJ)
      var o = baris('orkes', d, { pemain: '', led: led, lighting: lampu }, '');
      if (!v.video && !v.lampu) return;
      var t = bersihkanKebutuhan_({ videotron: !!v.video, lighting: !!v.lampu, rigging: !!v.rigging, ukuran: k.video, ket_lighting: k.lampu, ket_rigging: k.rigging });
      var vl = ikutOrkes_({ status: 'pasti', catatan: d.catatan, hp: '' }, o);
      vl.judul = judulVl_(o, t);
      vl.detail = [led ? 'LED: ' + led : '', lampu ? 'Lighting: ' + lampu : ''].filter(Boolean).join(', ').slice(0, 150);
      baris('vl', vl, t, o.id);
    });
    Object.keys(per).forEach(function (j) { tambahBanyak_(JENIS[j].sheet, per[j]); });
    return baru.length;
  });
  catatLog(user.username, 'masukkan_catatan_lama', '', '', jumlah + ' jadwal dimasukkan');
  return { jumlah: jumlah };
}

/** Hapus lagi jadwal hasil impor yang belum disentuh: belum diubah, belum ada pembayaran, belum ada gaji VJ. */
function aksiImporBatal(user) {
  var jumlah = denganKunci(function () {
    var bayar = petaBayar_(), gaji = petaGaji_(), semua = semuaJadwal_(), dipakai = {};
    function utuh(r) { return r.dibuat_oleh === TANDA_IMPOR && r.diubah === r.dibuat && !bayar[r.id] && !gaji[r.id] && parseJson_(r.nota_foto, []).length === 0; }
    // Orkes dan jadwal yang menempel kepadanya dihapus bersama atau tidak sama sekali
    semua.forEach(function (r) { if (!utuh(r)) dipakai[r.sumber || r.id] = true; });
    var hapus = semua.filter(function (r) { return utuh(r) && !dipakai[r.sumber || r.id]; });
    Object.keys(JENIS).forEach(function (j) {
      hapus.filter(function (r) { return r._jenis === j; }).sort(function (a, b) { return b._baris - a._baris; })
        .forEach(function (r) { hapusBaris(JENIS[j].sheet, r._baris); });
    });
    return hapus.length;
  });
  catatLog(user.username, 'batalkan_catatan_lama', '', '', jumlah + ' jadwal dihapus lagi');
  return { jumlah: jumlah };
}
