/**
 * Generator & Validator Kontrak Proyek PBD Kelas Enterprise (Mini Soccer Polinela - Tepat 15 Tabel)
 * Menghasilkan docs/pbd_enterprise/kontrak_pbd_polisoccer_15tabel.json yang siap dimuat ke
 * D:\SEMESTER 5\PM\Kontrak_Proyek\index.html ("Muat Cadangan") dan tervalidasi 10/10 aturan kontrak.
 */
const fs = require('fs');
const path = require('path');

// Katalog akurat dari Kontrak_Proyek/assets/catalog.js (170 fitur, 13 tab)
const CATEGORIES = [
  'login', 'hak', 'master', 'transaksi', 'laporan', 'audit',
  'logika', 'kinerja', 'ai', 'api', 'keamanan', 'pengalaman', 'operasi'
];
const WEEKS = [10, 11, 12, 13, 14, 15, 16];
const RULES = {
  tabPersenMin: 0.85, perAnggotaBagianMin: 0.7, perAnggotaKompleksMin: 1,
  mingguPoinMin: 25, mingguPoinMaks: 75, mingguPenuhMulai: 10, mingguPenuhAkhir: 15,
  mingguDemoPoinMaks: 30, catatanKataMin: 6, unggulanKataMin: 20, deskripsiWebKataMin: 15,
  halamanMin: 12, tabelMin: 14, kegiatanMin: 3, kegiatanDemoMin: 2,
  kegiatanUraianKataMin: 8, kegiatanKeluaranKataMin: 3,
  targetKataMin: 8, targetDemoKataMin: 10, risikoKataMin: 8, buktiKataMin: 6
};

// [id, kategori, poin, prasyarat, [wMin, wMax, wDef], nama]
const RAW_FEATURES = [
  ['01','login',1,[],[10,11,10],'Tabel pengguna dan pendaftaran akun'],
  ['02','login',2,['01'],[10,11,10],'Kata sandi disimpan dalam bentuk acak satu arah (hash berbumbu)'],
  ['03','login',1,['01','02'],[10,11,11],'Masuk dengan email atau nama pengguna'],
  ['04','login',2,['02'],[10,12,11],'Kebijakan kata sandi'],
  ['05','login',3,['03'],[11,12,12],'Batas percobaan masuk gagal dan penguncian sementara'],
  ['06','login',2,['03'],[11,13,12],'Riwayat masuk: waktu, alamat jaringan, perangkat, hasil'],
  ['07','login',3,['03'],[12,13,12],'Lupa kata sandi dengan token sekali pakai berbatas waktu'],
  ['08','login',1,['04'],[11,12,12],'Penggantian kata sandi dengan konfirmasi sandi lama'],
  ['09','login',3,['03'],[12,13,12],'Pengelolaan sesi: tabel sesi, kedaluwarsa, keluar dari semua perangkat'],
  ['10','login',3,['03'],[13,14,13],'Verifikasi dua langkah dengan kode sekali pakai'],
  ['11','login',2,['01'],[11,13,12],'Penonaktifan dan pengaktifan kembali akun dengan alasan tercatat'],
  ['12','login',2,['03'],[11,13,12],'Perlindungan masuk dari penyisipan perintah SQL dengan bukti uji'],
  ['82','login',2,['01'],[10,12,11],'Tabel identitas eksternal untuk akun sosial'],
  ['83','login',3,['03','82'],[11,13,12],'Masuk dengan Google'],
  ['84','login',2,['83'],[12,14,13],'Masuk dengan Facebook dan X'],
  ['85','login',2,['82'],[12,14,13],'Penautan dan pelepasan akun sosial di profil'],
  ['86','login',3,['83'],[13,14,14],'Penggabungan akun saat surel sudah terdaftar'],
  ['87','login',2,['03'],[12,14,13],'Masuk tanpa kata sandi lewat tautan sekali pakai'],
  ['88','login',2,['09'],[13,15,14],'Daftar perangkat tepercaya'],
  ['89','login',2,['01'],[11,12,11],'Verifikasi surel saat pendaftaran'],

  ['13','hak',2,['01'],[10,11,10],'Tabel peran dan izin'],
  ['14','hak',2,['13'],[10,12,11],'Penetapan peran pada pengguna'],
  ['15','hak',2,['14'],[11,13,12],'Pembatasan halaman dan tombol menurut izin'],
  ['16','hak',2,['15'],[11,13,12],'Pembatasan di sisi server untuk akses langsung ke alamat halaman'],
  ['17','hak',3,['13'],[12,13,12],'Peran bertingkat dengan pewarisan hak'],
  ['18','hak',3,['14'],[12,14,13],'Pembatasan data menurut kepemilikan atau unit kerja'],
  ['19','hak',3,['14'],[13,14,14],'Akun basis data berlapis menurut peran (hak minimum)'],
  ['20','hak',2,['19'],[13,15,14],'Matriks hak akses terdokumentasi dan diuji positif serta negatif'],
  ['21','hak',3,['14'],[13,14,14],'Pemberian hak sementara dengan tanggal berakhir'],
  ['22','hak',2,['14'],[13,15,14],'Persetujuan perubahan hak akses dan catatannya'],
  ['90','hak',3,['18'],[13,15,14],'Pemisahan data antarorganisasi (multi organisasi)'],
  ['91','hak',2,['20'],[14,15,15],'Tinjauan hak akses berkala'],
  ['92','hak',3,['38','14'],[13,15,14],'Pemisahan tugas pada dokumen penting'],

  ['23','master',2,[],[10,10,10],'Rancangan skema relasional dan diagram relasi'],
  ['24','master',1,['23'],[10,11,10],'Kamus data lengkap'],
  ['25','master',2,['23'],[10,12,10],'Skrip migrasi skema bernomor versi'],
  ['26','master',2,['23'],[10,11,10],'Kunci asing dengan aturan hapus dan ubah beralasan'],
  ['27','master',2,['23'],[10,12,11],'Aturan penjaga data (constraint) lanjutan: nilai unik, pemeriksaan nilai, nilai bawaan'],
  ['28','master',3,['23'],[10,11,10],'Normalisasi sampai bentuk normal ketiga dengan alasan'],
  ['29','master',1,['23'],[10,12,11],'Tabel acuan (status, kategori, satuan) menggantikan teks bebas'],
  ['30','master',2,['23'],[10,12,11],'Pengelolaan data induk lengkap: daftar, cari, tambah, ubah, hapus'],
  ['31','master',2,['30'],[11,13,12],'Hapus lembut: data ditandai terhapus dan bisa dipulihkan'],
  ['32','master',3,['30'],[12,14,13],'Riwayat versi data induk dengan nilai sebelumnya'],
  ['33','master',3,['30'],[12,14,13],'Impor data massal dengan validasi dan laporan kesalahan per baris'],
  ['93','master',3,['29'],[12,14,13],'Konversi satuan dan mata uang dengan tabel kurs berlaku'],
  ['94','master',3,['23'],[12,14,13],'Data bertingkat dengan kueri rekursif'],
  ['95','master',3,['30'],[13,15,14],'Penggabungan data ganda'],
  ['96','master',1,['30'],[12,14,13],'Ekspor data induk ke format terstruktur'],

  ['34','transaksi',3,['23'],[11,12,11],'Transaksi kepala dan rincian'],
  ['35','transaksi',2,['34'],[11,13,12],'Nomor dokumen otomatis tanpa bentrok'],
  ['36','transaksi',2,['34'],[11,13,12],'Stok atau saldo dengan mutasi tercatat'],
  ['37','transaksi',3,['34'],[12,14,13],'Alur status dokumen dengan aturan perpindahan'],
  ['38','transaksi',3,['37','14'],[13,14,14],'Persetujuan bertingkat berdasarkan nilai transaksi'],
  ['39','transaksi',3,['34','36'],[13,14,14],'Pembatalan yang membalik stok atau saldo'],
  ['40','transaksi',3,['34'],[12,14,13],'Proses atomik dengan pembatalan otomatis saat gagal'],
  ['41','transaksi',3,['34'],[13,14,14],'Pencegahan pengiriman ganda dengan kunci unik per permintaan (idempotensi)'],
  ['42','transaksi',2,['34'],[12,14,13],'Lampiran dokumen pada transaksi'],
  ['43','transaksi',2,['37'],[13,15,14],'Tenggat dan pengingat dokumen yang terlambat'],
  ['44','transaksi',3,['37'],[14,15,15],'Penutupan periode: data periode terkunci tidak bisa diubah'],
  ['97','transaksi',2,['34'],[12,14,13],'Cetak dokumen transaksi dengan templat'],
  ['98','transaksi',3,['37'],[13,15,14],'Simulasi pembayaran dengan penyedia pembayaran'],
  ['99','transaksi',3,['39'],[13,15,14],'Retur dan pengembalian dana sebagian'],
  ['100','transaksi',3,['34'],[14,15,15],'Transaksi berulang terjadwal'],
  ['101','transaksi',3,['36'],[13,15,14],'Penahanan stok sementara dengan batas waktu'],
  ['102','transaksi',2,['34'],[12,14,13],'Diskon dan promosi yang dapat dikonfigurasi'],

  ['45','laporan',2,['34'],[12,13,12],'Laporan gabungan beberapa tabel dengan penyaring tanggal'],
  ['46','laporan',2,['34'],[12,13,12],'Rekap dan peringkat dengan pengelompokan'],
  ['47','laporan',2,['46'],[12,14,13],'Dashboard ringkasan dari view'],
  ['48','laporan',3,['46'],[13,14,14],'Laporan perbandingan antarperiode'],
  ['49','laporan',3,['46'],[13,15,14],'Tabel silang per periode dan kategori'],
  ['50','laporan',3,['46'],[14,15,15],'Tabel ringkasan yang diperbarui terjadwal untuk laporan cepat'],
  ['51','laporan',2,['45'],[13,14,14],'Penyaring laporan dinamis yang aman dari penyisipan perintah'],
  ['52','laporan',1,['45'],[13,15,14],'Ekspor laporan ke berkas lembar kerja dan cetak'],
  ['53','laporan',2,['45','14'],[13,15,14],'Laporan menyesuaikan hak akses peran'],
  ['103','laporan',2,['47'],[13,15,14],'Grafik interaktif pada dashboard'],
  ['104','laporan',3,['45'],[14,15,15],'Laporan terjadwal dikirim lewat surel'],
  ['105','laporan',1,['45'],[13,15,14],'Penyimpanan laporan favorit per pengguna'],
  ['106','laporan',3,['46'],[13,15,14],'Analitik tren dengan fungsi jendela'],
  ['107','laporan',2,['106'],[14,15,15],'Perkiraan sederhana dari data riwayat'],

  ['54','audit',2,['01'],[11,13,12],'Tabel audit perubahan dengan nilai lama dan baru'],
  ['55','audit',3,['54'],[12,14,13],'Trigger audit otomatis pada tabel penting'],
  ['56','audit',2,['01'],[11,13,12],'Log aktivitas pengguna: halaman, aksi, waktu'],
  ['57','audit',2,[],[11,13,12],'Log kesalahan aplikasi dan basis data terstruktur'],
  ['58','audit',3,['54','19'],[14,15,15],'Log yang tidak bisa diubah: akun aplikasi hanya boleh menambah'],
  ['59','audit',2,['54'],[13,15,14],'Laporan audit: siapa mengubah apa pada rentang waktu'],
  ['60','audit',3,['06','56'],[14,15,15],'Deteksi aktivitas mencurigakan'],
  ['61','audit',2,['54'],[14,15,15],'Retensi dan pengarsipan log lama'],
  ['62','audit',2,['37','54'],[13,15,14],'Jejak persetujuan dan keputusan pada dokumen penting'],
  ['108','audit',2,['06'],[12,14,13],'Pemberitahuan keamanan kepada pengguna'],
  ['109','audit',3,['58'],[14,15,15],'Rantai hash pada log untuk membuktikan keutuhan'],
  ['110','audit',2,['62'],[14,15,15],'Penelusuran riwayat satu dokumen dari awal sampai akhir'],

  ['63','logika',2,['34'],[12,13,12],'Fungsi tersimpan di basis data (stored function) untuk perhitungan aturan bisnis'],
  ['64','logika',3,['34'],[12,14,13],'Prosedur tersimpan di basis data (stored procedure) untuk proses utama'],
  ['65','logika',3,['64'],[13,14,13],'Parameter keluaran dan penanganan kesalahan terstruktur'],
  ['66','logika',3,['36'],[13,14,14],'Trigger validasi dan penjaga stok'],
  ['67','logika',2,['34'],[12,14,13],'Trigger penghitung otomatis: total, saldo, dan nomor'],
  ['68','logika',3,['46'],[14,15,15],'Event terjadwal untuk rekap harian'],
  ['69','logika',3,['64','43'],[14,15,15],'Prosedur batch dengan kursor'],
  ['70','logika',2,[],[11,13,12],'Function validasi data: nomor identitas dan format kode'],
  ['71','logika',2,['64'],[14,15,15],'Pustaka prosedur terdokumentasi dan diuji'],
  ['111','logika',2,['19'],[13,14,14],'View berlapis untuk membatasi kolom dan baris per peran'],
  ['112','logika',3,['40'],[13,14,14],'Transaksi bersarang dengan savepoint'],
  ['113','logika',3,['64'],[14,15,15],'Prosedur anonimisasi dan penghapusan data pribadi'],

  ['72','kinerja',2,['23'],[12,13,12],'Pembangkit data uji puluhan ribu baris'],
  ['73','kinerja',3,['72'],[13,15,14],'Analisis EXPLAIN dan indeks dengan bukti sebelum dan sesudah'],
  ['74','kinerja',2,['72'],[13,15,14],'Pemantauan query lambat dan daftar tindak lanjut'],
  ['75','kinerja',3,['23'],[14,16,15],'Backup terjadwal dan restore yang terbukti'],
  ['76','kinerja',3,['75'],[15,16,15],'Pemulihan ke titik waktu tertentu dengan catatan perubahan biner'],
  ['77','kinerja',3,['40'],[14,15,15],'Pengujian dua sesi serentak (konkurensi)'],
  ['78','kinerja',2,['72'],[14,15,15],'Pengujian beban sederhana pada halaman utama'],
  ['79','kinerja',2,[],[14,16,15],'Rencana pengujian dan hasil uji tiap fitur'],
  ['80','kinerja',1,[],[15,16,16],'Dokumentasi arsitektur dan panduan pemasangan'],
  ['81','kinerja',2,['75'],[15,16,16],'Rencana pemulihan bencana dan uji simulasinya'],
  ['114','kinerja',3,['72'],[14,15,15],'Partisi tabel besar'],
  ['115','kinerja',2,['73'],[14,15,15],'Penyimpanan sementara hasil kueri berat'],
  ['116','kinerja',3,['75'],[15,16,15],'Salinan baca (replikasi) pada dua instans basis data'],
  ['117','kinerja',2,[],[14,16,15],'Halaman status dan pemeriksaan kesehatan'],

  ['118','ai',2,['01'],[10,12,11],'Pencatatan setiap pemanggilan kecerdasan buatan'],
  ['119','ai',3,['118'],[12,14,13],'Asisten tanya jawab dengan konteks data pengguna'],
  ['120','ai',3,['118','19'],[13,15,14],'Pertanyaan bahasa sehari-hari diubah menjadi kueri aman'],
  ['121','ai',2,['118'],[12,14,13],'Ringkasan otomatis dokumen atau laporan'],
  ['122','ai',3,['118'],[13,15,14],'Pelabelan otomatis dengan koreksi manusia'],
  ['123','ai',3,['118'],[13,15,14],'Pencarian makna (semantik) dengan vektor tersimpan'],
  ['124','ai',2,['118','15'],[12,14,13],'Kuota dan batas penggunaan per pengguna'],
  ['125','ai',3,['118'],[12,14,13],'Penyamaran data sensitif sebelum dikirim'],
  ['126','ai',3,['119'],[14,15,15],'Persetujuan manusia untuk keluaran berisiko'],
  ['127','ai',3,['119'],[14,15,15],'Evaluasi mutu jawaban dengan kumpulan uji'],
  ['128','ai',3,['119','16'],[14,15,15],'Pemanggilan fungsi terdaftar oleh asisten'],

  ['129','api',3,['30'],[11,13,12],'API REST untuk entitas utama'],
  ['130','api',3,['129','02'],[12,14,13],'Kunci API per pengguna'],
  ['131','api',1,['129'],[13,15,14],'Dokumentasi API dengan contoh pemanggilan'],
  ['132','api',3,['129'],[13,15,14],'Webhook keluar bertanda tangan dengan percobaan ulang'],
  ['133','api',3,['01'],[12,14,13],'Surel keluar lewat antrean tabel'],
  ['134','api',2,[],[12,14,13],'Integrasi layanan publik dengan cache'],
  ['135','api',3,['33'],[13,15,14],'Impor data dari API luar terjadwal'],
  ['136','api',3,['01'],[12,14,13],'Antrean pekerjaan latar'],
  ['137','api',2,['129'],[13,15,14],'Pembatasan laju permintaan'],
  ['138','api',2,['129'],[14,15,15],'Pengujian kontrak API otomatis'],
  ['139','api',3,['129'],[14,15,15],'Versi API tanpa merusak klien lama'],

  ['140','keamanan',2,['01'],[10,12,11],'Perlindungan pemalsuan permintaan lintas situs'],
  ['141','keamanan',2,[],[10,12,11],'Pencegahan penyisipan skrip pada tampilan'],
  ['142','keamanan',2,[],[10,11,10],'Kueri berparameter di seluruh aplikasi'],
  ['143','keamanan',3,['01'],[12,14,13],'Enkripsi kolom data pribadi'],
  ['144','keamanan',2,['01'],[11,13,12],'Unggah berkas aman'],
  ['145','keamanan',1,[],[10,12,11],'Header keamanan dan cookie aman'],
  ['146','keamanan',1,[],[10,11,10],'Pengelolaan rahasia di luar kode'],
  ['147','keamanan',3,['140','141','142'],[14,15,15],'Pemeriksaan kerentanan mandiri dan perbaikan'],
  ['148','keamanan',2,['01'],[13,15,14],'Persetujuan dan hak hapus data pengguna'],
  ['149','keamanan',2,['143'],[13,15,14],'Penyamaran data pada tampilan dan ekspor'],
  ['150','keamanan',3,['143'],[14,15,15],'Rotasi kunci enkripsi'],

  ['151','pengalaman',2,['01'],[11,13,12],'Notifikasi di dalam aplikasi dengan status baca'],
  ['152','pengalaman',1,['151'],[12,14,13],'Preferensi notifikasi per pengguna'],
  ['153','pengalaman',2,[],[11,13,12],'Pencarian teks penuh dengan peringkat'],
  ['154','pengalaman',2,[],[11,13,12],'Penyaringan lanjutan dan halaman di sisi server'],
  ['155','pengalaman',3,['144'],[13,15,14],'Pengelolaan berkas dengan versi dan kuota'],
  ['156','pengalaman',2,['148'],[14,15,15],'Ekspor data pribadi pengguna'],
  ['157','pengalaman',2,[],[12,15,14],'Halaman responsif dan aksesibilitas dasar'],
  ['158','pengalaman',3,['01'],[13,15,14],'Antarmuka dua bahasa dengan teks di basis data'],
  ['159','pengalaman',2,['34'],[13,15,14],'Komentar pada dokumen dengan penyebutan pengguna'],
  ['160','pengalaman',2,['56'],[13,15,14],'Aktivitas terbaru pengguna'],

  ['161','operasi',2,['25'],[11,13,12],'Skrip pemasangan sekali jalan'],
  ['162','operasi',2,[],[11,13,12],'Lingkungan pengembangan, uji, dan produksi terpisah'],
  ['163','operasi',3,['64'],[14,15,15],'Uji otomatis prosedur dan fungsi basis data'],
  ['164','operasi',3,['79'],[14,15,15],'Uji otomatis alur utama web'],
  ['165','operasi',3,['163','164'],[15,16,16],'Satu perintah untuk seluruh uji'],
  ['166','operasi',1,[],[10,16,14],'Versi rilis dan catatan perubahan di Git'],
  ['167','operasi',2,['57'],[14,16,15],'Pemantauan galat dan pemberitahuan pengelola'],
  ['168','operasi',1,[],[14,16,15],'Panduan pengguna per peran'],
  ['169','operasi',2,[],[13,16,15],'Tinjauan kode silang dengan daftar periksa'],
  ['170','operasi',1,[],[15,16,16],'Skenario demonstrasi akhir yang dilatih']
].map(([id, kategori, poin, prasyarat, minggu, nama]) => ({ id, kategori, poin, prasyarat, minggu, nama }));

const BY_ID = Object.fromEntries(RAW_FEATURES.map((f) => [f.id, f]));
const SKIPPED = new Set([
  '84', '86', '87', '90', '93', '95', '99', '100', '104', '107',
  '61', '112', '76', '116', '123', '135', '150', '158', '169'
]);

const SELECTED_LIST = RAW_FEATURES.filter((f) => !SKIPPED.has(f.id));

// Penjadwalan minggu yang seimbang pada batas [25..75] untuk Minggu 10..15 & <=30 untuk Minggu 16
const weekAssign = {};
for (const f of SELECTED_LIST) {
  weekAssign[f.id] = f.minggu[2];
}
function getWeekPoints() {
  const map = Object.fromEntries(WEEKS.map((w) => [w, 0]));
  for (const f of SELECTED_LIST) map[weekAssign[f.id]] += f.poin;
  return map;
}

// Fase 1: Pastikan Minggu 10 & 11 terisi >= 30 poin dari fitur yang jendelanya mengizinkan 10 atau 11
for (const targetW of [10, 11]) {
  for (const f of SELECTED_LIST) {
    const wp = getWeekPoints();
    if (wp[targetW] >= 36) break;
    if (weekAssign[f.id] !== targetW && f.minggu[0] <= targetW && f.minggu[1] >= targetW) {
      weekAssign[f.id] = targetW;
    }
  }
}

// Fase 2: Seimbangkan seluruh minggu (M10..M15 di [25..75], M16 <= 30) menggunakan quadratic variance descent
for (let iter = 0; iter < 2000; iter++) {
  const wp = getWeekPoints();
  const penalty = (m) => WEEKS.reduce((sum, w) => {
    const pt = m[w];
    if (w <= 15) {
      let pen = pt * pt; // meminimalkan varians sehingga M13/M15 mengalir ke M12/M16 dan membuka ruang bagi M14
      if (pt < 25) pen += (25 - pt) * (25 - pt) * 500;
      if (pt > 75) pen += (pt - 75) * (pt - 75) * 500;
      return sum + pen;
    }
    let pen = (pt - 24) * (pt - 24);
    if (pt > 30) pen += (pt - 30) * (pt - 30) * 500;
    return sum + pen;
  }, 0);

  const baseScore = penalty(wp);
  let bestMove = null;
  let bestScore = baseScore;

  for (const f of SELECTED_LIST) {
    const curW = weekAssign[f.id];
    for (let tw = f.minggu[0]; tw <= f.minggu[1]; tw++) {
      if (tw === curW) continue;
      const nextWp = { ...wp, [curW]: wp[curW] - f.poin, [tw]: wp[tw] + f.poin };
      const sc = penalty(nextWp);
      if (sc < bestScore) {
        bestScore = sc;
        bestMove = { id: f.id, tw };
      }
    }
  }
  if (!bestMove) break;
  weekAssign[bestMove.id] = bestMove.tw;
}

// Pembagian beban merata antar 3 anggota (Ketua 0, Anggota 1, Anggota 2)
const ownerAssign = {};
const memberPoints = [0, 0, 0];
const memberComplex = [0, 0, 0];
const sortedForAssign = [...SELECTED_LIST].sort((a, b) => b.poin - a.poin || Number(a.id) - Number(b.id));
for (const f of sortedForAssign) {
  let chosenIdx = 0;
  for (let i = 1; i < 3; i++) {
    if (memberPoints[i] < memberPoints[chosenIdx]) chosenIdx = i;
  }
  ownerAssign[f.id] = chosenIdx;
  memberPoints[chosenIdx] += f.poin;
  if (f.poin >= 3) memberComplex[chosenIdx] += 1;
}

// Rancangan 16 halaman web nyata PoliSoccer Enterprise
const HALAMAN = [
  { nama: 'Beranda Publik & Widget Cuaca', fungsi: 'Menampilkan informasi lapangan, 6 tarif resmi, prakiraan cuaca real-time Open-Meteo bercache, dan asisten AI.', peran: 'Pengunjung, Civitas' },
  { nama: 'Kalender Jadwal Real-Time 18 Slot', fungsi: 'Memeriksa ketersediaan slot harian (06.00-24.00) dan kalender bulanan secara langsung dari basis data.', peran: 'Semua Peran' },
  { nama: 'Registrasi 4-Tahap OTP Surel Kampus', fungsi: 'Pendaftaran akun mahasiswa dan karyawan dengan verifikasi kode OTP 6 digit ke surel kampus.', peran: 'Pengunjung (Civitas)' },
  { nama: 'Login, Lockout 5x, 2FA & Google OAuth', fungsi: 'Autentikasi sesi HttpOnly, penguncian 15 menit saat 5x gagal, opsi 2FA OTP, dan tautan masuk Google.', peran: 'Semua Akun Terdaftar' },
  { nama: 'Pemulihan Kata Sandi (Token Hash)', fungsi: 'Reset kata sandi melalui kode OTP sekali pakai berbatas waktu yang tersimpan sebagai hash.', peran: 'Semua Akun Terdaftar' },
  { nama: 'Wizard Reservasi & Kunci Slot 5 Menit', fungsi: 'Pemesanan tamu tanpa login maupun civitas 5 anggota dengan kunci slot atomik, idempotensi, dan QRIS.', peran: 'Tamu, Civitas' },
  { nama: 'Cek Status & Cetak Struk QR HD', fungsi: 'Pelacakan status reservasi publik serta pengunduhan struk transaksi ber-QR resmi.', peran: 'Tamu, Civitas' },
  { nama: 'Dasbor, Pesanan Aktif & Riwayat Penyewa', fungsi: 'Ringkasan reservasi, pembatalan mandiri, komentar transaksi @mention, dan riwayat pembayaran civitas.', peran: 'Penyewa Civitas' },
  { nama: 'Keamanan Akun, Sesi & Hak Privasi', fungsi: 'Kelola sesi perangkat aktif, perangkat tepercaya, 2FA, preferensi notifikasi, ekspor JSON, dan anonimisasi.', peran: 'Civitas, Admin' },
  { nama: 'Dasbor & Kelola Reservasi Admin', fungsi: 'Verifikasi bukti transfer QRIS (DP 50%/Lunas), penolakan bukti, dan penyesuaian tarif.', peran: 'Admin, Super Admin' },
  { nama: 'Booking Langsung (Walk-In) & Scan QR', fungsi: 'Pencatatan penyewa datang langsung di lapangan serta pemindaian kamera QR untuk pelunasan sisa bayar.', peran: 'Admin, Super Admin' },
  { nama: 'Kelola Jadwal, Blokir Slot & Tarif Versi', fungsi: 'Pemblokiran slot internal, pengaturan 6 tarif siang/malam, diskon berkuota, dan riwayat versi tarif.', peran: 'Admin, Super Admin' },
  { nama: 'Publikasi Berita FULLTEXT & Galeri', fungsi: 'CRUD berita, agenda turnamen, pencarian teks penuh berperingkat relevansi, dan galeri foto.', peran: 'Admin, Super Admin' },
  { nama: 'Laporan Keuangan, Window Trend & Pivot', fungsi: 'Dashboard SQL View, perbandingan antarperiode, pivot kategori, tren fungsi jendela, dan ekspor CSV.', peran: 'Super Admin' },
  { nama: 'Pusat Tata Kelola Enterprise & AI', fungsi: 'Verifikasi SHA-256 hash chain, RBAC CTE, Maker-Checker, tutup periode, API Key, outbox, dan Text-to-SQL AI.', peran: 'Super Admin' },
  { nama: 'Dokumentasi OpenAPI 3.0 (/api-docs)', fungsi: 'Spesifikasi endpoint REST API v1/v2 lengkap dengan contoh pemanggilan dan pemeriksaan kesehatan sistem.', peran: 'Pengembang, Super Admin' }
];

// Rancangan TEPAT 15 Tabel Dasar sesuai migrasi SQL enterprise
const TABEL = [
  { nama: 'users', deskripsi: 'Data akun civitas, admin, dan super admin dilengkapi lockout, 2FA, enkripsi AES-256 PII, consent privasi, dan soft-delete.', kolom: 'id (PK), email (UQ), phone (UQ), password, role, category, identity_encrypted, phone_encrypted, two_factor_enabled, locked_until, deleted_at' },
  { nama: 'fields', deskripsi: 'Data induk lapangan mini soccer, 6 tarif siang/malam, diskon berperiode/kuota, QRIS, dan riwayat versi tarif JSON.', kolom: 'id (PK), name, price_umum..karyawan_malam, discount_start_date, discount_quota, version_no, version_history, deleted_at' },
  { nama: 'bookings', deskripsi: 'Kepala transaksi reservasi dengan kunci idempotensi, tenggat bayar, persetujuan 2 lapis, dan status pembayaran.', kolom: 'id (PK), booking_code (UQ), idempotency_key (UQ), user_id (FK), field_id (FK), total_price, paid_amount, payment_status, due_at, approved_by_1, approved_by_2' },
  { nama: 'booking_slots', deskripsi: 'Rincian slot jam per reservasi (1:N) dengan indeks unik komposit anti jadwal bentrok pada konkurensi tinggi.', kolom: 'id (PK), booking_id (FK), field_id (FK), booking_date, hour, is_active, active_flag, UQ(field_id, booking_date, hour, active_flag)' },
  { nama: 'booking_members', deskripsi: 'Rincian hingga 5 anggota tim penyewa civitas untuk validasi hak tarif subsidi mahasiswa atau karyawan.', kolom: 'id (PK), booking_id (FK), user_id (FK), member_name, identity_number, role_in_team' },
  { nama: 'lock_timers', deskripsi: 'Penahanan slot sementara 5 menit selama proses checkout QRIS yang otomatis dilepas bila kedaluwarsa.', kolom: 'id (PK), field_id (FK), booking_date, hour, locked_by_session, user_id (FK), expires_at' },
  { nama: 'blocked_slots', deskripsi: 'Pemblokiran jam operasional tertentu oleh admin untuk kegiatan resmi kampus atau perawatan lapangan.', kolom: 'id (PK), field_id (FK), booking_date, hour, reason, created_by (FK)' },
  { nama: 'email_verifications', deskripsi: 'Token OTP 6 digit ter-hash sekali pakai berbatas waktu untuk registrasi surel kampus, lupa sandi, dan 2FA.', kolom: 'id (PK), email, purpose, code_hash, attempts, expires_at, verified_at, consumed_at, ip_address' },
  { nama: 'news', deskripsi: 'Artikel berita, kegiatan, dan pengumuman dengan indeks FULLTEXT untuk pencarian berperingkat relevansi.', kolom: 'id (PK), title, content, type, event_date, is_published, created_by (FK), deleted_at, FULLTEXT(title, content)' },
  { nama: 'gallery_images', deskripsi: 'Lampiran berkas gambar dokumentasi berita dan fasilitas dengan validasi jenis, ukuran, dan nama acak.', kolom: 'id (PK), news_id (FK), image_path, caption, is_cover, file_size_bytes, mime_type' },
  { nama: 'activity_logs', deskripsi: 'Audit perubahan nilai lama/baru, log aktivitas, log galat, peringatan keamanan, serta rantai hash SHA-256 tak terubah.', kolom: 'id (PK), actor_id (FK), log_category, action, entity_type, entity_id, old_values, new_values, prev_hash, row_hash, ip_address' },
  { nama: 'settings', deskripsi: 'Parameter global, tabel acuan status/tarif/kuota, serta hierarki unit kampus (parent_key) untuk kueri rekursif CTE.', kolom: 'key (PK), parent_key (FK self), category, value, is_active, updated_by (FK)' },
  { nama: 'rbac_access', deskripsi: 'Peran dinamis berhierarki (parent_code CTE), izin atomik, hak sementara (expires_at), persetujuan Maker-Checker, dan tinjauan akses.', kolom: 'id (PK), record_type, code, parent_code, target_user_id (FK), role_code, permission_code, status, expires_at, requested_by, approved_by' },
  { nama: 'financial_ledger', deskripsi: 'Buku besar mutasi kas, jurnal pembalik anti-ganda saat batal, rekap harian Event Scheduler, dan kunci tutup periode.', kolom: 'id (PK), entry_type, booking_id (FK), period_code, payment_channel, tariff_tier, direction, amount, running_balance, is_period_locked, reference_ledger_id' },
  { nama: 'enterprise_records', deskripsi: 'Catatan terindeks sesi perangkat, riwayat login, Google OAuth, API Key ter-hash, log/ringkasan/label/approval/evaluasi AI, outbox email, webhook, job, cache cuaca, notifikasi, filter favorit, dan privasi.', kolom: 'id (PK), domain, user_id (FK), ref_key, title, status, payload (JSON), numeric_metric, retry_count, is_read, is_trusted, expires_at' }
];

// Susun objek plan.fitur dengan rencana singkat (>= 6 kata) untuk setiap fitur kompleks (poin >= 3)
const fiturObj = {};
for (const f of SELECTED_LIST) {
  const catatan = f.poin >= 3
    ? `Implementasi ${f.nama.toLowerCase()} pada skema 15 tabel Mini Soccer Polinela beserta uji penerimaan otomatis.`
    : `Terintegrasi pada modul ${f.kategori} Mini Soccer Polinela.`;
  fiturObj[f.id] = {
    on: true,
    owner: ownerAssign[f.id],
    minggu: weekAssign[f.id],
    catatan: catatan.slice(0, 290)
  };
}

// Susun timeline rinci Minggu 10..16, memastikan SEMUA fitur kompleks di minggu w memiliki kegiatan!
const WEEK_META = {
  10: {
    target: 'Menyelesaikan rancangan skema relasional tepat 15 tabel tervalidasi 3NF, kamus data, migrasi versi awal, autentikasi dasar, dan peran dinamis.',
    risiko: 'Perubahan kolom berisiko merusak modul reservasi lama; mitigasi memakai migrasi ADD COLUMN IF NOT EXISTS non-breaking dan backup awal.',
    bukti: 'Diagram relasi 15 tabel, berkas migrasi 001 sampai 003, kamus data lengkap, dan uji akun hash berbumbu.'
  },
  11: {
    target: 'Membangun inti transaksi kepala dan rincian reservasi slot, verifikasi OTP surel kampus, pengamanan CSRF, CSP, serta kueri berparameter.',
    risiko: 'Kegagalan SMTP lokal dapat menghambat uji registrasi OTP; mitigasi memakai fallback mode pengembangan aman dan verifikasi hash token.',
    bukti: 'Demo pendaftaran 4 tahap OTP, transaksi reservasi multi-slot, pemeriksaan header keamanan HTTP, dan uji daftar larangan sandi.'
  },
  12: {
    target: 'Mengimplementasikan penguncian akun 5x gagal, pengelolaan sesi perangkat, Google OAuth, CTE hierarki peran, audit awal, dan REST API utama.',
    risiko: 'Kueri rekursif CTE berpotensi siklus tak berujung; mitigasi membatasi kedalaman dan menolak penetapan induk melingkar.',
    bukti: 'Demo lockout 5x gagal, pencabutan sesi perangkat, keluaran CTE hierarki peran, pembangkit 50 ribu baris, dan koleksi API.'
  },
  13: {
    target: 'Menerapkan transaksi atomik ROLLBACK, stored procedure verifikasi, trigger audit otomatis, enkripsi AES-256 PII, antrean outbox, dan Asisten AI dasar.',
    risiko: 'Kebocoran data pribadi ke layanan AI luar; mitigasi menerapkan modul penyamaran PII otomatis sebelum prompt dikirim ke model.',
    bukti: 'Simulasi kegagalan atomik ROLLBACK, isi tabel PII terenkripsi, log pemanggilan AI tersamarkan, dan widget cuaca bercache.'
  },
  14: {
    target: 'Menyelesaikan akun DB hak minimum, persetujuan bertingkat dan pemisahan tugas, idempotensi, webhook HMAC, analitik Window Function, dan Text-to-SQL baca-saja.',
    risiko: 'Kueri AI Text-to-SQL berpotensi memanipulasi data; mitigasi memaksa koneksi polisoccer_readonly dan daftar putih SELECT pada vw_ai_readonly.',
    bukti: 'Penolakan DELETE oleh polisoccer_app, laporan EXPLAIN sebelum dan sesudah indeks, uji webhook HMAC, dan hasil Text-to-SQL.'
  },
  15: {
    target: 'Menuntaskan tutup periode akuntansi, rantai hash SHA-256 log audit, Event Scheduler harian, prosedur kursor keterlambatan, anonimisasi, uji konkurensi, dan evaluasi 20 pertanyaan AI.',
    risiko: 'Uji konkurensi dua sesi dapat mengalami deadlock tak tertangani; mitigasi memakai SELECT FOR UPDATE terurut dan pengulangan terkontrol.',
    bukti: 'Verifikasi rantai hash SHA-256 utuh, penolakan ubah periode terkunci, skor evaluasi 20 pertanyaan AI, dan simulasi backup restore.'
  },
  16: {
    target: 'Menjalankan skrip uji otomatis satu perintah untuk seluruh modul, menyelesaikan dokumentasi pemasangan dan panduan peran, serta melatih demonstrasi akhir sistem 15 menit.',
    risiko: 'Kendala jaringan atau layanan saat demonstrasi langsung; mitigasi menyiapkan basis data lokal teruji, mode offline AI, dan naskah cadangan.',
    bukti: 'Laporan hasil uji satu perintah lulus penuh, dokumen DRP dan instalasi dari nol, serta rekaman gladi bersih demo.'
  }
};

const timelineMinggu = {};
for (const w of WEEKS) {
  const weekComplex = SELECTED_LIST.filter((f) => weekAssign[f.id] === w && f.poin >= 3);
  const weekOthers = SELECTED_LIST.filter((f) => weekAssign[f.id] === w && f.poin < 3);
  const kegiatan = [];

  for (const f of weekComplex) {
    kegiatan.push({
      fitur: f.id,
      pj: ownerAssign[f.id],
      uraian: `Merancang, mengimplementasikan, dan menguji fitur kompleks ${f.id} (${f.nama}) pada skema 15 tabel serta memverifikasi skenario gagal dan berhasil.`.slice(0, 290),
      keluaran: `Kode, skrip SQL, dan bukti uji Fitur ${f.id} lulus.`.slice(0, 145)
    });
  }

  // Pastikan jumlah kegiatan minimal 3 (minggu 10..15) atau minimal 2 (minggu 16)
  const minKeg = w === 16 ? 2 : 3;
  let idx = 0;
  while (kegiatan.length < minKeg) {
    const f = weekOthers[idx % Math.max(1, weekOthers.length)];
    if (f) {
      kegiatan.push({
        fitur: f.id,
        pj: ownerAssign[f.id],
        uraian: `Menyelesaikan implementasi dan pengujian fitur ${f.id} (${f.nama}) beserta dokumentasi hasil verifikasi pada lingkungan uji terpisah.`.slice(0, 290),
        keluaran: `Implementasi dan bukti verifikasi Fitur ${f.id} terdokumentasi.`.slice(0, 145)
      });
    } else {
      kegiatan.push({
        fitur: '',
        pj: idx % 3,
        uraian: 'Melaksanakan integrasi menyeluruh, gladi bersih demonstrasi akhir, serta pemeriksaan ulang kelengkapan seluruh bukti kontrak proyek.',
        keluaran: 'Laporan pengujian akhir dan naskah demo siap presentasi.'
      });
    }
    idx++;
  }

  timelineMinggu[w] = {
    target: WEEK_META[w].target,
    risiko: WEEK_META[w].risiko,
    bukti: WEEK_META[w].bukti,
    kegiatan
  };
}

const plan = {
  identitas: {
    kelompok: 'Kelompok PoliSoccer Enterprise',
    kelas: 'MI 4A',
    dosen: 'Muhammad Reza Redo Islami, S.Kom., M.T.I.',
    judulWeb: 'Sistem Informasi Reservasi dan Pengelolaan Lapangan Mini Soccer Politeknik Negeri Lampung (PoliSoccer Enterprise)',
    deskripsiWeb: 'Aplikasi web kelas enterprise berbasis React, Express, dan MariaDB tepat 15 tabel dasar untuk reservasi lapangan Mini Soccer Polinela secara real-time anti bentrok, mendukung 3 jenjang tarif resmi (Mahasiswa, Karyawan, Umum), pembayaran QRIS dan pelunasan Scan QR, RBAC hierarkis, buku besar tutup periode, audit rantai hash SHA-256, serta asisten AI baca-saja yang aman.',
    tujuanWeb: 'Menyediakan platform digital transparan dan terpadu untuk mencegah bentrok jadwal, menertibkan validasi subsidi sivitas lewat OTP surel kampus, menjamin keutuhan pembukuan dan jejak audit tak terubah, serta memudahkan pengambilan keputusan berbasis analitik SQL dan AI.',
    pengguna: 'Pengunjung Tamu (tanpa login), Penyewa Civitas Polinela (Mahasiswa dan Karyawan), Admin Pengelola Lapangan, dan Super Admin Pimpinan Unit.',
    versi: 'awal',
    tempat: 'Bandar Lampung',
    tanggal: '2026-12-15',
    anggota: [
      { nama: 'Rifki Rangga Saputra', nim: '24781023' },
      { nama: 'Heidy Putri Shafira', nim: '24781012' },
      { nama: 'Rendy Dwi Prayoga', nim: '24781022' }
    ]
  },
  rancangan: {
    halaman: HALAMAN,
    tabel: TABEL
  },
  fitur: fiturObj,
  timeline: {
    mulai: '2026-10-19',
    minggu: timelineMinggu
  },
  unggulan: {
    fitur: '109',
    deskripsi: 'Rantai hash SHA-256 pada tabel audit dipadukan akun basis data hak minimum (polisoccer_app hanya boleh INSERT pada activity_logs) membuktikan keutuhan jejak seluruh reservasi, verifikasi pembayaran, dan perubahan tarif secara kriptografis. Bila satu baris log lama dimodifikasi langsung di MariaDB, halaman Pusat Enterprise langsung mendeteksi baris anomali dan memutus rantai hash secara otomatis.'
  },
  deklarasi: true
};

// ============================================================================
// VALIDATOR IDENTIK 100% DENGAN Kontrak_Proyek/assets/rules.js
// ============================================================================
const words = (s) => String(s == null ? '' : s).trim().split(/\s+/).filter(Boolean).length;
const filled = (s) => String(s == null ? '' : s).trim().length > 0;
const minPerTab = (catId) => Math.ceil(RAW_FEATURES.filter((f) => f.kategori === catId).length * RULES.tabPersenMin - 1e-9);

function validatePlan(p) {
  const id = p.identitas;
  const mem = id.anggota.map((m, i) => ({ idx: i, nama: String(m.nama || '').trim(), nim: String(m.nim || '').trim() })).filter((m) => m.nama || m.nim);
  const sel = RAW_FEATURES.filter((f) => p.fitur[f.id] && p.fitur[f.id].on).map((f) => ({ f, st: p.fitur[f.id] }));
  const totalPoin = sel.reduce((a, x) => a + x.f.poin, 0);

  const perKategori = Object.fromEntries(CATEGORIES.map((c) => {
    const all = RAW_FEATURES.filter((f) => f.kategori === c);
    const pick = sel.filter((x) => x.f.kategori === c);
    return [c, { dipilih: pick.length, jumlah: all.length, minimal: minPerTab(c), poin: pick.reduce((a, x) => a + x.f.poin, 0) }];
  }));
  const perMinggu = Object.fromEntries(WEEKS.map((w) => [w, sel.filter((x) => Number(x.st.minggu) === w).reduce((a, x) => a + x.f.poin, 0)]));
  const perAnggota = mem.map((m) => {
    const own = sel.filter((x) => Number(x.st.owner) === m.idx);
    const pt = own.reduce((a, x) => a + x.f.poin, 0);
    return { ...m, fitur: own.length, kompleks: own.filter((x) => x.f.poin >= 3).length, poin: pt, bagian: totalPoin ? pt / totalPoin : 0 };
  });

  const checks = [];
  const push = (cid, ok, detail) => checks.push({ cid, ok: Boolean(ok), detail });

  // 1 identitas
  const nimOk = (m) => /^\d{6,15}$/.test(m.nim || '');
  const idOk = filled(id.kelompok) && filled(id.kelas) && filled(id.judulWeb)
    && words(id.deskripsiWeb) >= RULES.deskripsiWebKataMin
    && mem.length >= 2 && mem.every((m) => m.nama && nimOk(m))
    && new Set(mem.map((m) => m.nim)).size === mem.length;
  push('1.identitas', idOk, `${mem.length} anggota, deskripsi ${words(id.deskripsiWeb)} kata`);

  // 2 rancangan
  const halCount = p.rancangan.halaman.filter((h) => filled(h.nama) && filled(h.fungsi)).length;
  const tabCount = p.rancangan.tabel.filter((t) => filled(t.nama) && filled(t.deskripsi)).length;
  push('2.rancangan', halCount >= RULES.halamanMin && tabCount >= RULES.tabelMin, `${halCount} halaman, ${tabCount} tabel`);

  // 3 tab >= 85%
  const lack = CATEGORIES.filter((c) => perKategori[c].dipilih < perKategori[c].minimal);
  push('3.tab85pct', lack.length === 0, lack.length ? lack.join(',') : `13/13 tab lulus (${sel.length}/170 fitur)`);

  // 4 prasyarat
  const missReq = [];
  sel.forEach(({ f }) => f.prasyarat.forEach((pr) => { if (!p.fitur[pr]?.on) missReq.push(`${f.id}->${pr}`); }));
  push('4.prasyarat', missReq.length === 0, missReq.length ? missReq.join(',') : '0 prasyarat hilang');

  // 5 kelengkapan
  const badFit = [];
  sel.forEach(({ f, st }) => {
    if (!mem.some((m) => m.idx === Number(st.owner))) badFit.push(`owner:${f.id}`);
    const w = Number(st.minggu);
    if (!(w >= f.minggu[0] && w <= f.minggu[1])) badFit.push(`week:${f.id}`);
    if (f.poin >= 3 && words(st.catatan) < RULES.catatanKataMin) badFit.push(`cat:${f.id}`);
  });
  push('5.kelengkapan', badFit.length === 0, badFit.length ? badFit.slice(0, 5).join(',') : 'Semua fitur lengkap');

  // 6 beban anggota
  const minShare = RULES.perAnggotaBagianMin / mem.length;
  const badMem = perAnggota.filter((a) => a.bagian < minShare || a.kompleks < RULES.perAnggotaKompleksMin);
  push('6.anggota', badMem.length === 0, perAnggota.map((a) => `${a.nama.split(' ')[0]}:${a.poin}pt(${Math.round(a.bagian * 100)}%,${a.kompleks}K)`).join(' | '));

  // 7 beban mingguan
  const badWeek = WEEKS.filter((w) => {
    const pt = perMinggu[w];
    return w <= 15 ? (pt < RULES.mingguPoinMin || pt > RULES.mingguPoinMaks) : pt > RULES.mingguDemoPoinMaks;
  });
  push('7.minggu', badWeek.length === 0, WEEKS.map((w) => `M${w}:${perMinggu[w]}`).join(', '));

  // 8 timeline
  const tlBad = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.timeline.mulai)) tlBad.push('mulai');
  for (const w of WEEKS) {
    const t = p.timeline.minggu[w];
    if (words(t.target) < (w === 16 ? RULES.targetDemoKataMin : RULES.targetKataMin)) tlBad.push(`M${w}:target`);
    if (words(t.risiko) < RULES.risikoKataMin) tlBad.push(`M${w}:risiko`);
    if (words(t.bukti) < RULES.buktiKataMin) tlBad.push(`M${w}:bukti`);
    if (t.kegiatan.length < (w === 16 ? RULES.kegiatanDemoMin : RULES.kegiatanMin)) tlBad.push(`M${w}:kegCount`);
    for (const k of t.kegiatan) {
      if (words(k.uraian) < RULES.kegiatanUraianKataMin || words(k.keluaran) < RULES.kegiatanKeluaranKataMin) tlBad.push(`M${w}:kegDetail`);
    }
    const ungCov = sel.filter((x) => x.f.poin >= 3 && Number(x.st.minggu) === w && !t.kegiatan.some((k) => k.fitur === x.f.id));
    if (ungCov.length) tlBad.push(`M${w}:uncovered(${ungCov.map((x) => x.f.id).join(',')})`);
  }
  push('8.timeline', tlBad.length === 0, tlBad.length ? tlBad.slice(0, 5).join(',') : '7 minggu lengkap & semua fitur kompleks tercakup');

  // 9 unggulan
  const uf = BY_ID[p.unggulan.fitur];
  const uOk = uf && uf.poin >= 3 && p.fitur[uf.id]?.on && words(p.unggulan.deskripsi) >= RULES.unggulanKataMin;
  push('9.unggulan', uOk, `Fitur ${p.unggulan.fitur} (${words(p.unggulan.deskripsi)} kata)`);

  // 10 deklarasi
  push('10.deklarasi', p.deklarasi === true, p.deklarasi ? 'Dicentang' : 'Belum');

  const passed = checks.filter((c) => c.ok).length;
  return { checks, passed, total: checks.length, final: passed === checks.length, totalPoin, totalFitur: sel.length };
}

const validation = validatePlan(plan);
console.log('==============================================================');
console.log(`VALIDASI KONTRAK PBD ENTERPRISE: ${validation.passed}/${validation.total} (${validation.final ? 'FINAL - LULUS PENUH' : 'DRAF'})`);
console.log(`Total Fitur: ${validation.totalFitur}/170 | Total Poin: ${validation.totalPoin}`);
console.log('==============================================================');
for (const c of validation.checks) {
  console.log(`  [${c.ok ? 'PASS' : 'FAIL'}] ${c.cid}: ${c.detail}`);
}

if (!validation.final) {
  console.error('Kontrak belum lolos 10/10!');
  process.exit(1);
}

const outDir = path.join(__dirname, '..', 'docs', 'pbd_enterprise');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'kontrak_pbd_polisoccer_15tabel.json');
const backupObject = {
  plan,
  activeTab: 'ringkasan'
};
fs.writeFileSync(outPath, JSON.stringify(backupObject, null, 2), 'utf8');
console.log(`\nBerhasil ditulis ke: ${outPath}`);
