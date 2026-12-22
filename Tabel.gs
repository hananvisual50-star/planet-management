/**
 * Tabel.gs — tabel pembagian orkes per bulan dan tabel booking artis, MC, dan pemain per bulan.
 * Daftar nama ada di tab "artis". Booking (tab "booking_artis") = satu baris per orang per bulan, hari = "11,12,13".
 * Booking hanya menandai tanggal yang sudah disepakati: tidak tampil di kalender, tidak dihitung uangnya, dan
 * tidak dianggap bentrok. Setelah orangnya dipasang di orkes, tandanya di tabel mengikuti jadwal itu.
 */

var PERAN_TABEL = ['Artis', 'MC', 'Pemain'];
/** Satu nama tidak bisa di dua tempat pada waktu yang sama. Vendor lain sering punya beberapa set, jadi tidak dicek. */
var TUGAS_BENTROK = { pemain: 'Pemain', sound: 'Sound', shooting: 'Shooting' };

function cekBulan_(b) {
  b = String(b || '');
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(b)) throw new AppError('Bulan tidak valid.');
  return b;
}
function jumlahHari_(bulan) { return new Date(+bulan.slice(0, 4), +bulan.slice(5), 0).getDate(); }
function hariArr_(s) { return String(s || '').split(',').map(Number).filter(function (n) { return n > 0 && n < 32; }); }
/** Pemain (grup orkes) dipisah dari artis/MC, supaya nama yang sama tidak tercampur. */
function kunciOrang_(peran, nama) { return (peran === 'Pemain' ? 'p:' : 'a:') + String(nama).trim().toLowerCase(); }

/** p = { bulan }. Semua orkes yang tidak batal di bulan itu, artisnya, nama yang bentrok, dan (admin saja) biayanya. */
function aksiTabelOrkes(user, p) {
  var bulan = cekBulan_(p.bulan), awal = bulan + '-01', akhir = bulan + '-' + jumlahHari_(bulan);
  var semua = semuaJadwal_().filter(function (r) { return r.status !== 'batal'; });
  var orkes = semua.filter(function (r) { return r._jenis === 'orkes'; }), talent = semua.filter(function (r) { return r._jenis === 'talent'; });
  orkes.forEach(function (r) { r._t = parseJson_(r.teknis, {}); });
  var tampil = orkes.filter(function (r) { return r.tanggal_mulai <= akhir && r.tanggal_selesai >= awal; }).sort(urutWaktu_), ada = {}, bentrok = {};
  function tabrakan(a, b) { return a.id !== b.id && tanggalIrisan_(a, b) && jamBertabrakan_(a, b); }
  tampil.forEach(function (o) {
    ada[o.id] = 1;
    Object.keys(TUGAS_BENTROK).forEach(function (k) {
      if (terisi_(o._t[k]) && orkes.some(function (x) { return samaNama_(x._t[k], o._t[k]) && tabrakan(o, x); })) (bentrok[o.id] = bentrok[o.id] || []).push(k);
    });
  });
  var artis = talent.filter(function (r) { return ada[r.sumber]; });
  artis.forEach(function (a) {
    if (talent.some(function (x) { return samaNama_(x.detail, a.detail) && tabrakan(a, x); })) bentrok[a.id] = ['artis'];
  });
  var am = petaAlat_(), bm = petaBayar_(), out = {
    bulan: bulan, bentrok: bentrok, booking: bookingBulan_(bulan),
    events: tampil.concat(artis).map(function (r) { return keEvent_(r, user, am, bm); })
  };
  if (user.role === 'admin') {
    out.biaya = {};
    bacaTabel('biaya').forEach(function (b) { if (ada[b.jadwal_id]) (out.biaya[b.jadwal_id] = out.biaya[b.jadwal_id] || []).push(keBiaya_(b)); });
  }
  return out;
}

function samaNama_(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }

/** [{ nama, peran, hari: [11, 12] }] */
function bookingBulan_(bulan) {
  var orang = {};
  bacaTabel('artis').forEach(function (a) { orang[a.id] = a; });
  return bacaTabel('booking_artis').filter(function (b) { return b.bulan === bulan && orang[b.artis_id]; }).map(function (b) {
    return { nama: orang[b.artis_id].nama, peran: orang[b.artis_id].peran, hari: hariArr_(b.hari) };
  });
}

/** p = { bulan }. Satu baris per orang; hari[tanggal] = { b: 1 kalau dibooking, a: [acara], x: 1 kalau acaranya bentrok }. */
function aksiArtisTabel(user, p) {
  var bulan = cekBulan_(p.bulan), n = jumlahHari_(bulan), peta = {}, urut = [];
  function orang(peran, nama, id, aktif) {
    var k = kunciOrang_(peran, nama);
    if (!peta[k]) { peta[k] = { id: id || '', nama: String(nama).trim(), peran: peran, aktif: aktif !== false, hari: {} }; urut.push(peta[k]); }
    return peta[k];
  }
  function kotak(o, h) { return o.hari[h] = o.hari[h] || {}; }
  bacaTabel('artis').forEach(function (a) { orang(a.peran, a.nama, a.id, a.aktif === 1); });
  bookingBulan_(bulan).forEach(function (b) { b.hari.forEach(function (h) { kotak(orang(b.peran, b.nama), h).b = 1; }); });
  semuaJadwal_().forEach(function (r) {
    if (r.status === 'batal' || r.tanggal_mulai > bulan + '-31' || r.tanggal_selesai < bulan + '-01') return;
    var o = null;
    if (r._jenis === 'talent') o = orang(r.peran || 'Artis', r.detail);
    else if (r._jenis === 'orkes') { var t = parseJson_(r.teknis, {}); if (terisi_(t.pemain)) o = orang('Pemain', t.pemain); }
    if (!o) return;
    for (var h = 1; h <= n; h++) {
      var tgl = bulan + '-' + ('0' + h).slice(-2);
      if (r.tanggal_mulai > tgl || r.tanggal_selesai < tgl) continue;
      var s = kotak(o, h);
      if ((s.a || []).some(function (x) { return jamBertabrakan_(x._r, r); })) s.x = 1;
      (s.a = s.a || []).push({ id: r.id, jenis: r._jenis, judul: r.judul, waktu: r.waktu, lokasi: r.lokasi, _r: r });
    }
  });
  urut.forEach(function (o) { Object.keys(o.hari).forEach(function (h) { (o.hari[h].a || []).forEach(function (x) { delete x._r; }); }); });
  return {
    bulan: bulan, jumlahHari: n,
    orang: urut.filter(function (o) { return o.aktif || Object.keys(o.hari).length; }).sort(function (a, b) {
      return PERAN_TABEL.indexOf(a.peran) - PERAN_TABEL.indexOf(b.peran) || a.nama.localeCompare(b.nama);
    })
  };
}

function peranTabel_(v) {
  if (PERAN_TABEL.indexOf(v) < 0) throw new AppError('Pilih Artis, MC, atau Pemain.');
  return v;
}

/** Cari orang di daftar; yang belum ada didaftarkan, yang pernah dihapus dipakai lagi. Di dalam kunci. */
function pastikanOrang_(peran, nama) {
  var a = bacaTabel('artis').filter(function (x) { return kunciOrang_(x.peran, x.nama) === kunciOrang_(peran, nama); })[0];
  if (a && a.aktif === 1) return { id: a.id, baru: false };
  if (a) { a.aktif = 1; a.peran = peran; ubahBaris('artis', a._baris, a); return { id: a.id, baru: true }; }
  var id = idBaru('AR');
  tambahBaris('artis', { id: id, nama: nama, peran: peran, aktif: 1 });
  return { id: id, baru: true };
}

/** p = { peran, nama: [..] }. Mendaftarkan banyak nama sekaligus; yang sudah ada dilewati. */
function aksiArtisTambah(user, p) {
  var peran = peranTabel_(p.peran), sudah = {}, nama = [], baru = 0;
  if (!Array.isArray(p.nama) || p.nama.length > 100) throw new AppError('Maksimal 100 nama sekaligus.');
  p.nama.forEach(function (x) {
    var s = teks_(x, 'Nama', 80, false).replace(/\s+/g, ' ');
    if (s && !sudah[s.toLowerCase()]) { sudah[s.toLowerCase()] = 1; nama.push(s); }
  });
  if (!nama.length) throw new AppError('Nama wajib diisi.');
  denganKunci(function () { nama.forEach(function (s) { if (pastikanOrang_(peran, s).baru) baru++; }); });
  catatLog(user.username, 'tambah_artis', 'artis', '', 'Tambah ' + baru + ' nama ' + peran);
  return { baru: baru, sudahAda: nama.length - baru };
}

/** p = { id, nama, peran }. Ganti nama ikut mengganti nama di jadwalnya. */
function aksiArtisUbah(user, p) {
  var nama = teks_(p.nama, 'Nama', 80, true).replace(/\s+/g, ' '), peran = peranTabel_(p.peran), lama;
  denganKunci(function () {
    var a = cariId('artis', 'id', String(p.id || ''));
    if (!a) throw new AppError('Nama tidak ditemukan.');
    if ((a.peran === 'Pemain') !== (peran === 'Pemain')) throw new AppError('Pemain tidak bisa diubah menjadi artis atau MC. Tambahkan sebagai nama baru.');
    var kunciBaru = kunciOrang_(peran, nama);
    if (bacaTabel('artis').some(function (x) { return x.id !== a.id && kunciOrang_(x.peran, x.nama) === kunciBaru; })) throw new AppError('Nama ini sudah ada di daftar.');
    lama = a.nama;
    a.nama = nama; a.peran = peran;
    ubahBaris('artis', a._baris, a);
    if (peran === 'Pemain') bacaTabel(JENIS.orkes.sheet).forEach(function (r) {
      var t = parseJson_(r.teknis, {});
      if (samaNama_(t.pemain, lama) && t.pemain !== nama) { t.pemain = nama; r.teknis = JSON.stringify(t); ubahBaris(JENIS.orkes.sheet, r._baris, r); }
    });
    else bacaTabel(JENIS.talent.sheet).forEach(function (r) {
      if (samaNama_(r.detail, lama) && (r.detail !== nama || r.peran !== peran)) { r.detail = nama; r.peran = peran; ubahBaris(JENIS.talent.sheet, r._baris, r); }
    });
  });
  catatLog(user.username, 'ubah_artis', 'artis', String(p.id), lama + ' menjadi ' + nama + ' (' + peran + ')');
  return { ok: true };
}

/** p = { id }. Nama disembunyikan dari daftar; booking lama tetap tersimpan. */
function aksiArtisHapus(user, p) {
  var nama = denganKunci(function () {
    var a = cariId('artis', 'id', String(p.id || '')), ini = hariIni_();
    if (!a) throw new AppError('Nama tidak ditemukan.');
    if (bacaTabel('booking_artis').some(function (b) {
      return b.artis_id === a.id && hariArr_(b.hari).some(function (h) { return b.bulan + '-' + ('0' + h).slice(-2) >= ini; });
    })) throw new AppError(a.nama + ' masih punya tanggal booking. Hapus tandanya dulu di tabel.');
    a.aktif = 0;
    ubahBaris('artis', a._baris, a);
    return a.nama;
  });
  catatLog(user.username, 'hapus_artis', 'artis', String(p.id), nama);
  return { ok: true };
}

/** p = { bulan, ubah: [{ nama, peran, hari, isi: true/false }] }. Hanya kotak yang berubah, supaya dua orang tidak saling menimpa. */
function aksiBookingSimpan(user, p) {
  var bulan = cekBulan_(p.bulan), n = jumlahHari_(bulan), per = {}, isi = 0, kosong = 0;
  if (!Array.isArray(p.ubah) || !p.ubah.length) throw new AppError('Belum ada tanggal yang diubah.');
  if (p.ubah.length > 1000) throw new AppError('Terlalu banyak perubahan sekaligus.');
  p.ubah.forEach(function (x) {
    x = x || {};
    var nama = teks_(x.nama, 'Nama', 80, true), peran = peranTabel_(x.peran), h = Number(x.hari), k = kunciOrang_(peran, nama);
    if (Math.floor(h) !== h || h < 1 || h > n) throw new AppError('Tanggal tidak valid.');
    per[k] = per[k] || { nama: nama, peran: peran, hari: {} };
    per[k].hari[h] = x.isi === true;
    if (x.isi === true) isi++; else kosong++;
  });
  denganKunci(function () {
    Object.keys(per).forEach(function (k) {
      var id = pastikanOrang_(per[k].peran, per[k].nama).id, ada = {};
      var b = bacaTabel('booking_artis').filter(function (x) { return x.artis_id === id && x.bulan === bulan; })[0];
      if (b) hariArr_(b.hari).forEach(function (h) { ada[h] = 1; });
      Object.keys(per[k].hari).forEach(function (h) { if (per[k].hari[h]) ada[h] = 1; else delete ada[h]; });
      var baris = { id: b ? b.id : idBaru('BA'), artis_id: id, bulan: bulan, hari: Object.keys(ada).map(Number).sort(function (x, y) { return x - y; }).join(','), diubah_oleh: user.username, diubah: sekarang_() };
      if (b) ubahBaris('booking_artis', b._baris, baris); else if (baris.hari) tambahBaris('booking_artis', baris);
    });
  });
  catatLog(user.username, 'booking_artis', 'booking_artis', bulan, 'Booking ' + bulan + ' untuk ' + Object.keys(per).map(function (k) { return per[k].nama; }).join(', ') + ' (+' + isi + ', -' + kosong + ')');
  return { ok: true };
}
