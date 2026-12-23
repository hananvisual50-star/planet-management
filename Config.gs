/**
 * Config.gs — konstanta aplikasi, skema tab Google Sheets, dan pembaca Script Properties.
 * Rahasia (SPREADSHEET_ID, NOTA_FOLDER_ID, PEPPER, BACKUP_FOLDER_ID) TIDAK ditulis di kode;
 * semuanya dibaca dari Script Properties lewat prop_().
 */

/** Error "aman ditampilkan" ke pengguna. Error lain disembunyikan (hanya masuk log server). */
function AppError(pesan, kode) {
  this.message = pesan;
  this.kode = kode || '';
}

var APP = {
  NAMA: 'Planet Production',
  TZ: 'Asia/Jakarta',
  SESI_JAM: 24 * 30,               // masa berlaku sesi login: 30 hari
  HASH_RONDE: 200,                 // jumlah putaran SHA-256 (JANGAN diubah setelah ada akun, password lama jadi tidak cocok)
  LOGIN_MAKS_GAGAL: 5,             // gagal login berturut-turut sebelum dikunci sementara
  LOGIN_KUNCI_DETIK: 900,          // lama kunci: 15 menit
  MAKS_FOTO: 5,                    // foto nota per booking
  MAKS_FOTO_BYTE: 2 * 1024 * 1024, // 2 MB per foto
  BACKUP_SIMPAN: 30,               // jumlah backup terakhir yang disimpan
  SKEMA: 9,                        // naikkan setiap menambah tab/kolom di SCHEMA (kolom baru dilengkapi otomatis)
  LOG_MAKS_BARIS: 5000             // log lama dipangkas saat backup harian
};

var ROLES = ['admin', 'editor_orkes', 'editor_vl', 'vj', 'crew']; // vj: jadwal videotron dan gajinya sendiri
var JADWAL_STATUS = ['pasti', 'tentatif', 'batal'];

/** Waktu acara dan perkiraan jamnya (dipakai cek bentrok bila jam tidak diisi). */
var WAKTU = { PAGI: ['08:00', '12:00'], SIANG: ['13:00', '17:00'], MALAM: ['19:00', '23:00'] };

/** Pembagian tugas orkes (disimpan di kolom "teknis" jadwal orkes). */
var LABEL_TUGAS = { pemain: 'Pemain', panggung: 'Rigging', sound: 'Sound', lighting: 'Lighting', pagar: 'Pagar', drum: 'Drum', shooting: 'Shooting', led: 'LED' };
var TUGAS = ['pemain', 'panggung', 'sound', 'lighting', 'pagar', 'drum', 'shooting', 'led'];

/** Layanan di jadwal vl: kode di kolom teknis dan namanya. */
var LAYANAN = [['videotron', 'Videotron'], ['lighting', 'Lighting'], ['sound', 'Sound']];
/** Isian kebutuhan jadwal vl (kolom "teknis"). ya = pilihan ya/tidak, teks = isian bebas. */
var KEBUTUHAN = {
  ya: ['videotron', 'lighting', 'sound', 'genset', 'rigging'],
  teks: ['ukuran', 'ket_lighting', 'ket_sound', 'ket_rigging', 'beam', 'parled', 'strobo', 'walwasher', 'fresnel', 'minibrute', 'hazer']
};

var PERAN_ARTIS = ['Artis', 'MC'];
var KOP = ['rd', 'pv', 'pp']; // bentuk kwitansi/invoice: RD Lighting, Planet Videotron, Planet Production
var UNTUK_BAYAR = ['dp', 'pelunasan', 'lainnya'];

/**
 * Jenis jadwal. Setiap jenis punya tab sendiri dengan kolom sama (KOLOM_JADWAL).
 * biaya = true: harganya adalah uang KELUAR (bayaran artis), jadi tidak ditagih, tidak dihitung uang masuk, tanpa invoice/kwitansi.
 * role = peran editor yang boleh mengelola jenis ini (admin selalu boleh).
 */
var JENIS = {
  orkes:  { sheet: 'jadwal_orkes',   label: 'Orkes',          warna: '#be185d', role: 'editor_orkes', prefix: 'JO', detail_label: 'Paket / keterangan', detail_wajib: false },
  vl:     { sheet: 'jadwal_vl',      label: 'Videotron, Lighting & Sound', warna: '#b45309', role: 'editor_vl',    prefix: 'JV', detail_label: 'Keterangan', detail_wajib: false },
  talent: { sheet: 'booking_talent', label: 'Artis & MC', warna: '#1d4ed8', role: 'editor_orkes', prefix: 'JT', detail_label: 'Nama artis / MC', detail_wajib: true, biaya: true }
};

var KOLOM_JADWAL = [
  'id', 'tanggal_mulai', 'tanggal_selesai', 'judul', 'klien', 'lokasi',
  'jam_mulai', 'jam_selesai', 'detail', 'crew', 'alat', 'harga', 'catatan',
  'nota_no', 'nota_foto', 'status', 'dibuat_oleh', 'dibuat', 'diubah',
  // skema 2: teknis = JSON pembagian/kebutuhan, sumber = id jadwal orkes yang diikuti, peran = Artis/MC
  'waktu', 'link_peta', 'teknis', 'sumber', 'peran',
  // skema 3: nomor WhatsApp pemesan (62...)
  'hp'
];

/** Skema semua tab: urutan kolom = urutan di sheet (baris 1 = header). */
var SCHEMA = {
  users: ['id', 'username', 'nama', 'role', 'hash', 'salt', 'wajib_ganti', 'aktif', 'cabut_ms', 'dibuat', 'login_terakhir'],
  sessions: ['token_hash', 'user_id', 'dibuat_ms', 'kadaluarsa_ms'],
  // tidak dipakai lagi, disimpan supaya data lamanya tidak hilang
  alat: ['id', 'nama', 'kategori', 'jumlah', 'satuan', 'status', 'catatan'],
  jadwal_orkes: KOLOM_JADWAL,
  jadwal_vl: KOLOM_JADWAL,
  rental_jadwal: KOLOM_JADWAL, // tidak dipakai lagi: isinya sudah disalin ke jadwal_vl (pindahkanSewa_)
  booking_talent: KOLOM_JADWAL,
  pembayaran: ['id', 'jenis', 'jadwal_id', 'kwitansi_no', 'tanggal', 'jumlah', 'untuk', 'terima_dari', 'alamat', 'kop', 'keterangan', 'dibuat_oleh', 'dibuat'],
  vj: ['id', 'nama', 'hp', 'luar', 'aktif'],
  gaji_vj: ['id', 'jadwal_id', 'vj', 'gaji', 'dibayar_tgl', 'catatan', 'dibuat_oleh', 'dibuat', 'diubah'],
  // tugas = ongkos untuk satu tugas di pembagian orkes (pemain, shooting, ...); kosong = biaya yang diketik bebas
  biaya: ['id', 'jadwal_id', 'nama', 'jumlah', 'dibuat_oleh', 'dibuat', 'tugas'],
  artis: ['id', 'nama', 'peran', 'aktif'],
  booking_artis: ['id', 'artis_id', 'bulan', 'hari', 'diubah_oleh', 'diubah'],
  // HP yang menerima pemberitahuan, dan keadaan jadwal terakhir yang sudah diberitahukan (Pengingat.gs)
  hp_notif: ['id', 'user_id', 'alamat', 'p256dh', 'auth', 'dibuat'],
  notif_jadwal: ['id', 'tanggal_mulai', 'tanggal_selesai', 'status', 'judul', 'label', 'vt', 'ingat24', 'ingat6'],
  counters: ['kunci', 'nilai'],
  app_config: ['kunci', 'isi'],
  activity_log: ['waktu', 'pengguna', 'aksi', 'tabel', 'id_data', 'ringkas']
};

/** Kolom bertipe angka. Kolom lain diformat teks ('@') supaya tanggal/jam tidak diubah Sheets. */
var KOLOM_ANGKA = {
  jumlah: 1, harga: 1, gaji: 1, nilai: 1, cabut_ms: 1, dibuat_ms: 1, kadaluarsa_ms: 1,
  wajib_ganti: 1, aktif: 1, luar: 1
};

var CONFIG_DEFAULT = {
  nama_usaha: 'Planet Production',
  alamat: '',
  telepon: '',
  catatan_nota: 'Terima kasih atas kepercayaan Anda.',
  rd_alamat: 'Desa Klunjukan RT 01 / RW 01, Kec. Sragi, Kab. Pekalongan',
  rd_kontak: 'WA 085702233419 / 085326993334',
  pv_alamat: 'Jl. Klunjukan RT 01 RW 01, Sragi, Kab. Pekalongan, Jawa Tengah',
  pv_kontak: 'WA 0853-2699-3334 / 0857-0223-3419'
};

/** Ambil Script Property; error jika belum diisi. */
function prop_(nama) {
  var v = PropertiesService.getScriptProperties().getProperty(nama);
  if (!v) {
    console.error('Script Property "' + nama + '" belum diisi.');
    throw new AppError('Konfigurasi server belum lengkap. Hubungi admin (lihat SETUP.md).');
  }
  return v;
}
