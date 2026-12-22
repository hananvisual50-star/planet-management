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
  var bingkai = null, jam = null;
  function gagal(teks) { $('tunggu').hidden = false; $('tunggu-teks').textContent = teks; $('ulang').hidden = false; }
  function buka() {
    clearTimeout(jam);
    if (bingkai) { bingkai.remove(); bingkai = null; }
    $('tunggu').hidden = false; $('ulang').hidden = true; $('tunggu-teks').textContent = 'Membuka...';
    if (!navigator.onLine) return gagal('Tidak ada internet. Nyalakan data atau Wi-Fi, lalu coba lagi.');
    bingkai = document.createElement('iframe');
    bingkai.title = 'Planet Production';
    bingkai.allow = 'geolocation; clipboard-write';
    bingkai.src = ALAMAT;
    $('tempat').appendChild(bingkai);
    jam = setTimeout(function () { gagal('Web belum terbuka. Periksa internet Anda, lalu coba lagi.'); }, 30000);
  }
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
    } else if (d.pp === 'berkas' && d.isi instanceof Blob && /^(image\/jpeg|application\/pdf)$/.test(d.isi.type)) {
      berkas(new File([d.isi], String(d.nama).replace(/[^\w.-]/g, '-').slice(0, 80), { type: d.isi.type }));
    }
  });

  var IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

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
  var ajakan = null, terpasang = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function tawarkan(teks, tombol) { $('pasang-teks').textContent = teks; $('pasang-ya').hidden = !tombol; $('pasang').hidden = false; }
  if (!terpasang && !simpanan('pp_nanti')) {
    if (IPHONE) {
      tawarkan('Pasang di iPhone: tekan tombol Bagikan, lalu "Tambah ke Layar Utama".', false);
    } else window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ajakan = e; tawarkan('Pasang aplikasi Planet Production di perangkat ini.', true); });
  }
  $('pasang-ya').addEventListener('click', function () { $('pasang').hidden = true; if (ajakan) ajakan.prompt(); ajakan = null; });
  $('pasang-tutup').addEventListener('click', function () { $('pasang').hidden = true; simpanan('pp_nanti', '1'); });
  window.addEventListener('appinstalled', function () { $('pasang').hidden = true; });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn(e); });
  buka();
})();
