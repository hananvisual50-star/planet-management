'use strict';
/* Pembungkus PWA: menampilkan web Apps Script di dalam bingkai supaya bisa dipasang di Android dan iPhone.
   ALAMAT diisi otomatis saat pemasangan (.github/workflows/pwa.yml), jadi alamat web tidak tertulis di repo. */
(function () {
  var ALAMAT = '__ALAMAT_WEB__';
  var ASAL = /^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/;
  function $(id) { return document.getElementById(id); }
  function simpanan(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { /* mode samaran: tidak disimpan */ }
    return null;
  }

  // ---------- Buka web ----------
  var bingkai = null, jam = null, coba = 0;
  function gagal(teks) { $('tunggu').hidden = false; $('tunggu-teks').textContent = teks; $('ulang').hidden = false; $('langsung').hidden = false; }
  function pasangBingkai() {
    clearTimeout(jam);
    if (bingkai) { bingkai.remove(); bingkai = null; }
    $('tunggu').hidden = false; $('ulang').hidden = $('langsung').hidden = true; $('tunggu-teks').textContent = 'Membuka...';
    if (!navigator.onLine) { gagal('Tidak ada internet. Nyalakan data atau Wi-Fi, lalu coba lagi.'); $('langsung').hidden = true; return; }
    coba++;
    bingkai = document.createElement('iframe');
    bingkai.title = 'Planet Production';
    bingkai.allow = 'geolocation; clipboard-write';
    // Tanpa cookie Google: HP yang masuk ke beberapa akun Google sering ditolak Apps Script di dalam bingkai
    bingkai.credentialless = true;
    bingkai.src = ALAMAT;
    $('tempat').appendChild(bingkai);
    jam = setTimeout(function () {
      if (coba < 3) pasangBingkai(); // macet: coba lagi sendiri
      else gagal('Web belum terbuka. Periksa internet Anda, lalu coba lagi.');
    }, 12000);
  }
  function buka() { coba = 0; pasangBingkai(); }
  $('langsung').href = ALAMAT;
  $('ulang').addEventListener('click', buka);
  window.addEventListener('online', function () { if (!bingkai) buka(); });

  // ---------- Pesan dari web (hanya dari bingkai milik halaman ini) ----------
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || typeof d.pp !== 'string' || !ASAL.test(e.origin) || !e.source || e.source === window || e.source.top !== window) return;
    if (d.pp === 'siap') {
      clearTimeout(jam); $('tunggu').hidden = true;
      // iPhone menghapus simpanan di dalam bingkai saat aplikasi ditutup, jadi tanda masuk disimpan di sini
      e.source.postMessage({ pp: 'token', token: simpanan('pp_token') }, e.origin);
    } else if (d.pp === 'simpan') {
      simpanan('pp_token', typeof d.token === 'string' && /^[0-9a-f]{64}$/.test(d.token) ? d.token : null);
    } else if (d.pp === 'notif' && typeof d.kunci === 'string' && /^[\w-]{87}$/.test(d.kunci)) {
      e.source.postMessage({ pp: 'notif-terima' }, e.origin);
      mintaNotif(d.kunci, e.source, e.origin);
    } else if (d.pp === 'notif-cek') { // sudah pernah diizinkan: beri tahu web alamatnya, tanpa bertanya
      if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && Notification.permission === 'granted') {
        langganan().then(function (l) { if (l) kirimAlamat(l, false, e.source, e.origin); }).catch(function (x) { console.warn(x); });
      }
    } else if (d.pp === 'notif-lepas') {
      langganan().then(function (l) { if (l) return l.unsubscribe(); }).catch(function (x) { console.warn(x); });
    } else if (d.pp === 'berkas' && d.isi instanceof Blob && /^(image\/jpeg|application\/pdf)$/.test(d.isi.type)) {
      berkas(new File([d.isi], String(d.nama).replace(/[^\w.-]/g, '-').slice(0, 80), { type: d.isi.type }));
    }
  });

  var IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  // ---------- Pemberitahuan ----------
  // Izin harus diminta dari ketukan di halaman ini: iPhone menolaknya kalau ketukannya di dalam bingkai
  var notif = null;
  function langganan() { return navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); }); }
  function kirimAlamat(l, minta, tujuan, asal) {
    var k = l.toJSON().keys || {};
    tujuan.postMessage({ pp: 'notif', alamat: l.endpoint, p256dh: k.p256dh, auth: k.auth, minta: minta }, asal);
  }
  function pitaNotif(teks, tombol) { $('notif-teks').textContent = teks; $('notif-ya').hidden = !tombol; $('notif').hidden = false; }
  function mintaNotif(kunci, tujuan, asal) {
    notif = { kunci: kunci, tujuan: tujuan, asal: asal };
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      return pitaNotif(IPHONE ? 'Di iPhone, pasang dulu lewat Bagikan, lalu "Tambah ke Layar Utama", dan buka dari ikon Planet. Perlu iOS 16.4 atau lebih baru.' : 'Browser ini belum bisa menerima pemberitahuan. Pakai Chrome.');
    }
    if (Notification.permission === 'granted') daftarNotif();
    else if (Notification.permission === 'denied') pitaNotif(DITOLAK);
    else pitaNotif('Izinkan HP ini menerima pemberitahuan.', true);
  }
  var DITOLAK = 'Pemberitahuan sedang diblokir. Buka Pengaturan HP, pilih aplikasi Planet, lalu nyalakan Pemberitahuan.';
  function daftarNotif() {
    var n = notif, isi = Uint8Array.from(atob(n.kunci.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); });
    pitaNotif('Menyiapkan pemberitahuan...');
    navigator.serviceWorker.ready.then(function (r) {
      function daftar() { return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: isi }); }
      return daftar().catch(function (x) { // terdaftar dengan kunci lama: lepas dulu
        return r.pushManager.getSubscription().then(function (l) { if (!l) throw x; return l.unsubscribe().then(daftar); });
      });
    }).then(function (l) {
      $('notif').hidden = true;
      kirimAlamat(l, true, n.tujuan, n.asal);
    }).catch(function (x) { console.warn(x); pitaNotif('Pemberitahuan belum bisa dinyalakan. Matikan mode pesawat dan periksa internet, lalu coba lagi. Kode: ' + (x.name + ' ' + x.message).slice(0, 120)); });
  }
  $('notif-ya').addEventListener('click', function () {
    Notification.requestPermission().then(function (p) {
      if (p === 'granted') daftarNotif(); else if (p === 'denied') pitaNotif(DITOLAK);
    });
  });
  $('notif-tutup').addEventListener('click', function () { $('notif').hidden = true; });

  // ---------- Simpan / bagikan kwitansi dan invoice ----------
  var menunggu = null, HP = IPHONE || /Android/.test(navigator.userAgent);
  function unduh(f) {
    var u = URL.createObjectURL(f), a = document.createElement('a');
    a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 10000);
  }
  function berkas(f) {
    if (!HP || !navigator.canShare || !navigator.canShare({ files: [f] })) return unduh(f);
    navigator.share({ files: [f] }).then(function () { $('berkas').hidden = true; }).catch(function (x) {
      if (x.name === 'AbortError') return;
      menunggu = f; $('berkas-teks').textContent = f.name + ' sudah siap.'; $('berkas').hidden = false; // perlu satu ketukan lagi
    });
  }
  $('berkas-ya').addEventListener('click', function () { $('berkas').hidden = true; if (menunggu) berkas(menunggu); });
  $('berkas-tutup').addEventListener('click', function () { $('berkas').hidden = true; menunggu = null; });

  // ---------- Ajakan memasang ----------
  var ajakan = null, ANDROID = /Android/.test(navigator.userAgent), JEDA = 24 * 3600 * 1000;
  var terpasang = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var dalamAplikasi = /; wv\)|FBAN|FBAV|Instagram|Line\/|TikTok/i.test(navigator.userAgent); // browser bawaan aplikasi lain tidak bisa memasang
  var CARA = 'Pasang di Android: tekan titik tiga di pojok kanan atas Chrome, lalu "Instal aplikasi" atau "Tambahkan ke layar utama".';
  function tawarkan(teks, tombol) { $('pasang-teks').textContent = teks; $('pasang-ya').textContent = tombol || ''; $('pasang-ya').hidden = !tombol; $('pasang').hidden = false; }
  if (!terpasang && !(Date.now() - Number(simpanan('pp_nanti')) < JEDA)) {
    if (IPHONE) {
      tawarkan('Pasang di iPhone: tekan tombol Bagikan, lalu "Tambah ke Layar Utama".');
    } else if (ANDROID && dalamAplikasi) {
      tawarkan('Untuk memasang aplikasi, buka halaman ini di Chrome.', 'Buka Chrome');
    } else {
      window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ajakan = e; tawarkan('Pasang aplikasi Planet Production di perangkat ini.', 'Pasang'); });
      if (ANDROID) setTimeout(function () {
        if (ajakan) return;
        (navigator.getInstalledRelatedApps ? navigator.getInstalledRelatedApps() : Promise.resolve([])).catch(function () { return []; }).then(function (l) {
          if (!ajakan) tawarkan(l.length ? 'Aplikasi sudah terpasang. Buka lewat ikon Planet di HP Anda.' : CARA);
        });
      }, 5000);
    }
  }
  $('pasang-ya').addEventListener('click', function () {
    if (!ajakan) { location.href = 'intent://' + location.host + location.pathname + '#Intent;scheme=https;package=com.android.chrome;end'; return; }
    var a = ajakan; ajakan = null;
    a.prompt();
    a.userChoice.then(function (p) {
      if (p.outcome === 'accepted') tawarkan('Sedang dipasang. Ikon Planet muncul di layar utama atau daftar aplikasi, bisa sampai 1 menit.');
      else if (ANDROID) tawarkan(CARA); else $('pasang').hidden = true;
    });
  });
  $('pasang-tutup').addEventListener('click', function () { $('pasang').hidden = true; simpanan('pp_nanti', String(Date.now())); });
  window.addEventListener('appinstalled', function () { tawarkan('Aplikasi sudah terpasang. Buka lewat ikon Planet.'); });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn(e); });
  buka();
})();
