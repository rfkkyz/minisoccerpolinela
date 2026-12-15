# 04. Panduan Pemasangan dari Nol (INSTALL), Panduan Pengguna 4 Peran, Catatan Perubahan, dan Naskah Demo Akhir
**Cakupan Fitur Kontrak:** Fitur `80, 161, 162, 166, 168, 170`

---

## 1. Panduan Pemasangan dari Nol (INSTALL.md)

### Prasyarat Lingkungan
- Node.js v18+ (disarankan v20/v22+)
- MariaDB 10.4+ / MySQL 8.0+ (mis. XAMPP Control Panel)
- Git

### Langkah Pemasangan Sekali Jalan
1. **Salin konfigurasi lingkungan:**
   - Salin `backend/.env.example` menjadi `backend/.env` dan sesuaikan `DB_HOST`, `DB_USER`, `DB_PASS`, `DB_NAME=polisoccer_db`, `JWT_SECRET`, `DATA_ENCRYPTION_KEY`, `WEBHOOK_HMAC_SECRET`.
   - Untuk lingkungan uji terpisah, gunakan `DB_NAME_TEST=polisoccer_test_db` (`NODE_ENV=test`).
2. **Instal dependensi:**
   ```powershell
   cd backend; npm install
   cd ..\frontend; npm install
   ```
3. **Bangun seluruh skema 15 tabel, 5 view, fungsi, prosedur, trigger, event, dan akun least-privilege dalam 1 perintah:**
   ```powershell
   node database/setup_enterprise.js --with-grants
   ```
   *(Skrip bersifat idempoten: aman dijalankan ulang tanpa merusak data yang sudah ada.)*
4. **Jalankan pengujian otomatis terpadu (1 perintah):**
   ```powershell
   cd backend; npm run test:all
   ```
5. **Jalankan aplikasi:**
   ```powershell
   # Terminal 1 (Backend API v1/v2 + OpenAPI di http://localhost:5000/api-docs)
   cd backend; npm start
   # Terminal 2 (Frontend SPA di http://localhost:3000)
   cd frontend; npm run dev
   ```

---

## 2. Panduan Singkat Pengguna per Peran (Fitur 168)

1. **Pengunjung / Tamu Tanpa Login (`/` & `/booking` & `/cek-status`)**
   - Melihat profil lapangan, 6 tarif resmi, prakiraan cuaca lapangan real-time (`WeatherWidget`), dan ketersediaan 18 slot jam.
   - Memesan langsung tanpa akun dengan tarif Umum (`/booking`), memindai QRIS dalam 5 menit, mengunggah bukti bayar, serta melacak status dan mengunduh struk QR di `/cek-status`.
   - Dapat bertanya kepada **Asisten AI Polinela** di pojok kanan bawah mengenai tarif, slot kosong, dan status booking.
2. **Penyewa Terdaftar Civitas Polinela (`/daftar`, `/login`, `/dashboard/*`)**
   - Mendaftar 4 tahap dengan OTP surel kampus (`@student.polinela.ac.id` / `@polinela.ac.id`), lalu menikmati tarif subsidi Mahasiswa/Karyawan.
   - Mengelola pesanan aktif, riwayat transaksi, dan halaman baru **Keamanan & Privasi (`/dashboard/keamanan`)**: aktifkan 2FA OTP, tautkan akun Google, tinjau riwayat login, cabut sesi perangkat lain, atur preferensi notifikasi, unduh salinan data pribadi JSON, atau ajukan anonimisasi akun.
3. **Admin Pengelola Lapangan (`/admin/*`)**
   - Memverifikasi bukti bayar QRIS (DP 50% / Lunas), mencatat reservasi langsung di lapangan (**Walk-In**), memindai struk QR via kamera (**Scan QR & Pelunasan**), memblokir jadwal internal, mengelola tarif/diskon, serta mempublikasikan berita & galeri.
4. **Super Admin / Pimpinan Unit (`/superadmin/*` & `/superadmin/enterprise`)**
   - Memantau ringkasan eksekutif, mengelola akun pengelola, dan menggunakan **Pusat Enterprise & AI (`/superadmin/enterprise`)**:
     - Verifikasi integritas rantai hash SHA-256 log audit dan kesehatan sistem (15 tabel & 5 view).
     - Mengelola RBAC dinamis, hierarki peran CTE, dan persetujuan Maker-Checker.
     - Menutup/membuka periode akuntansi, melihat tren Window Function & Pivot, serta menjalankan batch cursor keterlambatan.
     - Mengimpor CSV unit kampus, memulihkan data soft-delete, menerbitkan/mencabut Kunci API ter-hash, memproses antrean outbox/webhook, serta menjalankan Text-to-SQL AI baca-saja dan evaluasi 20 pertanyaan AI.

---

## 3. Catatan Perubahan Rilis (CHANGELOG)

- **v1.0.0 (Proyek Mandiri):** 12 tabel dasar, reservasi online anti-bentrok, OTP email kampus 4 tahap, QRIS + struk QR + kamera scan pelunasan, walk-in admin, laporan & ekspor.
- **v2.0.0 (Upgrade Enterprise PBD - Tepat 15 Tabel):**
  - Penambahan 3 tabel enterprise (`rbac_access`, `financial_ledger`, `enterprise_records`), 5 SQL Views, 2 Stored Functions, 4 Stored Procedures, 6 Triggers (termasuk SHA-256 hash chain & guard tutup periode), 1 Event Scheduler, dan 2 akun DB least-privilege.
  - Penambahan 2FA, lockout 5x, manajemen sesi & perangkat terpercaya, OAuth Google link, CSRF, CSP, AES-256-GCM PII encryption, API v1/v2 + OpenAPI `/api-docs`, HMAC webhook, outbox worker, Open-Meteo weather cache, dan 10 fitur Asisten AI baca-saja dengan evaluasi 20 pertanyaan.

---

## 4. Naskah Skenario Demonstrasi Akhir (15 Menit - Fitur 170)

| Menit | Presenter | Skenario Demonstrasi | Bukti yang Ditampilkan |
|---|---|---|---|
| 00-03 | Anggota 1 (Ketua) | Arsitektur 15 tabel, instalasi 1 perintah (`setup_enterprise.js`), akun least-privilege (`polisoccer_app` ditolak `DELETE activity_logs`). | Output terminal 15 Base Tables & 5 Views + error penolakan `DELETE`. |
| 03-06 | Anggota 2 | Alur utama reservasi & **uji kegagalan sengaja**: (1) 2 sesi pesan slot sama bersamaan -> 1 sukses, 1 ditolak atomik; (2) Kirim ulang `Idempotency-Key` sama -> tidak ganda; (3) Ubah booking pada periode tertutup -> ditolak Trigger DB. | Respons HTTP 409, idempotent replay, dan penolakan Trigger MariaDB. |
| 06-09 | Anggota 3 | Keamanan & Audit: 5x gagal login memicu lockout + peringatan keamanan, halaman `/dashboard/keamanan` (2FA, sesi, ekspor JSON), lalu **simulasi tamper audit** yang langsung terdeteksi tombol Verifikasi Rantai Hash SHA-256 di `/superadmin/enterprise`. | Kartu status `RANTAI LOG AUDIT UTUH` vs deteksi anomali. |
| 09-12 | Anggota 1 & 2 | Analitik & AI Aman: Tren `vw_laporan_window_tren`, Pivot kategori, Asisten AI dengan penyamaran PII (`0858...` -> `[WA_1]`), Text-to-SQL baca-saja (uji tolak `DROP TABLE`), dan benchmark 20 pertanyaan AI (100% lulus). | Konsol AI & `/api-docs` OpenAPI 3.0. |
| 12-15 | Semua Anggota | Kinerja & Pemulihan: Benchmark 50.000 baris + perbandingan `EXPLAIN`, simulasi restore database dari backup, dan eksekusi 1 perintah `npm run test:all` (semua uji lulus). | Output `TEST_REPORT.md` dan tanya jawab penguji. |
