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
  SESI_JAM: 12,                    // masa berlaku sesi login
  HASH_RONDE: 200,                 // jumlah putaran SHA-256 (JANGAN diubah setelah ada akun, password lama jadi tidak cocok)
  LOGIN_MAKS_GAGAL: 5,             // gagal login berturut-turut sebelum dikunci sementara
  LOGIN_KUNCI_DETIK: 900,          // lama kunci: 15 menit
  MAKS_FOTO: 5,                    // foto nota per booking
  MAKS_FOTO_BYTE: 2 * 1024 * 1024, // 2 MB per foto
  BACKUP_SIMPAN: 30,               // jumlah backup terakhir yang disimpan
  LOG_MAKS_BARIS: 5000             // log lama dipangkas saat backup harian
};

var ROLES = ['admin', 'editor_orkes', 'editor_vl', 'crew'];
var JADWAL_STATUS = ['pasti', 'tentatif', 'batal'];

/**
 * Jenis jadwal. Setiap jenis punya tab sendiri dengan kolom sama (KOLOM_JADWAL).
 * role = peran editor yang boleh mengelola jenis ini (admin selalu boleh).
 */
var JENIS = {
  orkes:  { sheet: 'jadwal_orkes',   label: 'Orkes',          warna: '#7c3aed', role: 'editor_orkes', prefix: 'JO', detail_label: 'Formasi / paket', detail_wajib: false, pakai_alat: true },
  vl:     { sheet: 'jadwal_vl',      label: 'VL / Videotron', warna: '#2563eb', role: 'editor_vl',    prefix: 'JV', detail_label: 'Ukuran layar / paket', detail_wajib: false, pakai_alat: true },
  rental: { sheet: 'rental_jadwal',  label: 'Sewa Alat',      warna: '#15803d', role: 'editor_vl',    prefix: 'JR', detail_label: 'Keterangan paket', detail_wajib: false, pakai_alat: true },
  talent: { sheet: 'booking_talent', label: 'Booking Talent', warna: '#c2410c', role: 'editor_orkes', prefix: 'JT', detail_label: 'Nama talent', detail_wajib: true, pakai_alat: false }
};

var KOLOM_JADWAL = [
  'id', 'tanggal_mulai', 'tanggal_selesai', 'judul', 'klien', 'lokasi',
  'jam_mulai', 'jam_selesai', 'detail', 'crew', 'alat', 'harga', 'catatan',
  'nota_no', 'nota_foto', 'status', 'dibuat_oleh', 'dibuat', 'diubah'
];

/** Skema semua tab: urutan kolom = urutan di sheet (baris 1 = header). */
var SCHEMA = {
  users: ['id', 'username', 'nama', 'role', 'hash', 'salt', 'wajib_ganti', 'aktif', 'cabut_ms', 'dibuat', 'login_terakhir'],
  sessions: ['token_hash', 'user_id', 'dibuat_ms', 'kadaluarsa_ms'],
  alat: ['id', 'nama', 'kategori', 'jumlah', 'satuan', 'status', 'catatan'],
  jadwal_orkes: KOLOM_JADWAL,
  jadwal_vl: KOLOM_JADWAL,
  rental_jadwal: KOLOM_JADWAL,
  booking_talent: KOLOM_JADWAL,
  counters: ['kunci', 'nilai'],
  app_config: ['kunci', 'isi'],
  activity_log: ['waktu', 'pengguna', 'aksi', 'tabel', 'id_data', 'ringkas']
};

/** Kolom bertipe angka. Kolom lain diformat teks ('@') supaya tanggal/jam tidak diubah Sheets. */
var KOLOM_ANGKA = {
  jumlah: 1, harga: 1, nilai: 1, cabut_ms: 1, dibuat_ms: 1, kadaluarsa_ms: 1,
  wajib_ganti: 1, aktif: 1
};

var CONFIG_DEFAULT = {
  nama_usaha: 'Planet Production',
  alamat: '',
  telepon: '',
  catatan_nota: 'Terima kasih atas kepercayaan Anda.'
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
