# 02. Matriks Hak Akses (Positif & Negatif), Hak Minimum Basis Data, dan Pemeriksaan OWASP Top 10
**Cakupan Fitur Kontrak:** Fitur `13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 58, 91, 92, 111, 140-149`

---

## 1. Akun Basis Data Hak Minimum (Least Privilege)
Dikonfigurasi melalui `database/migrations_enterprise/008_least_privilege_db_users.sql`:

| Akun MariaDB | Hak yang Diberikan | Hak yang Ditolak (Bukti Negatif) | Tujuan |
|---|---|---|---|
| `polisoccer_app` | `SELECT, INSERT, UPDATE, DELETE` pada 14 tabel operasional; **HANYA `SELECT, INSERT`** pada `activity_logs`; `EXECUTE` pada fungsi/prosedur tersimpan. | `UPDATE` / `DELETE` pada `activity_logs` ditolak MariaDB (`ERROR 1142`), `DROP/ALTER` ditolak. | Mencegah modifikasi atau penghapusan log audit meskipun aplikasi diretas (Fitur `19` & `58`). |
| `polisoccer_readonly` | **HANYA `SELECT`** pada 5 SQL View (`vw_dashboard_summary`, `vw_laporan_keuangan`, `vw_booking_public_safe`, `vw_laporan_window_tren`, `vw_ai_readonly`). | Membaca langsung tabel `users`, `bookings`, atau menjalankan `INSERT/UPDATE/DELETE` ditolak MariaDB. | Pagar keamanan koneksi Text-to-SQL AI dan laporan baca-saja (Fitur `19, 111, 120`). |

---

## 2. Matriks Hak Akses Peran & Pengujian Positif/Negatif (Fitur 20)

| Endpoint / Aksi | Tamu | User (Civitas) | Admin (Pengelola) | Super Admin | Hasil Uji Negatif yang Diverifikasi |
|---|---|---|---|---|---|
| `GET /api/v2/public/fields`, `/enterprise/weather` | IZIN (200) | IZIN (200) | IZIN (200) | IZIN (200) | - |
| `POST /api/v2/bookings/reserve` | IZIN (201) | IZIN (201) | IZIN (201) | IZIN (201) | Duplikat `Idempotency-Key` mengembalikan replay tanpa menggandakan booking. |
| `GET /api/v2/me/bookings` | TOLAK (401) | IZIN (data sendiri) | IZIN | IZIN | User A mencoba membuka ID booking milik User B -> ditolak 403/404. |
| `GET /api/v2/enterprise/sessions` & `privacy/export` | TOLAK (401) | IZIN (milik sendiri) | IZIN (milik sendiri) | IZIN | Akses tanpa JWT/cookie ditolak 401. |
| `POST /api/v2/admin/bookings/manual` | TOLAK (401) | TOLAK (403) | IZIN (201) | IZIN (201) | User civitas mengetik alamat langsung `/admin` atau `POST /api/admin/*` -> ditolak 403 sisi server. |
| `POST /api/v2/ai/text-to-sql` | TOLAK (401) | TOLAK (403) | IZIN (`vw_ai_readonly`) | IZIN (`vw_ai_readonly`) | Perintah `DELETE/DROP/SELECT users` ditolak 400 (`AI_SQL_BLOCKED`). |
| `GET /api/v2/enterprise/rbac` | TOLAK (401) | TOLAK (403) | TOLAK (403) | IZIN (200) | Diperiksa lewat CTE rekursif `requirePermission('rbac.manage')`. |
| `PATCH /api/v2/enterprise/rbac/approval-request/:id` | TOLAK (401) | TOLAK (403) | TOLAK (403) | IZIN (bukan pengaju) | Pengaju mencoba menyetujui permintaannya sendiri -> ditolak 403 (`SEGREGATION_OF_DUTIES`) + `CHECK` constraint DB. |
| `POST /api/v2/enterprise/period/close` | TOLAK (401) | TOLAK (403) | TOLAK (403) | IZIN (200) | Mutasi booking pada periode terkunci ditolak langsung oleh Trigger `trg_bookings_before_update_guard`. |
| `GET /api/v2/enterprise/audit/verify-chain` | TOLAK (401) | TOLAK (403) | TOLAK (403) | IZIN (200) | Mendeteksi baris yang hash-nya tidak cocok dengan `prev_hash`. |

---

## 3. Daftar Periksa Kerentanan Mandiri OWASP Top 10 (Fitur 147)

| No | Kategori OWASP | Risiko Temuan Awal | Perbaikan yang Diterapkan | Status Uji Ulang |
|---|---|---|---|---|
| A01 | Broken Access Control | Otorisasi sebelumnya masih statis pada enum `role`. | Ditambahkan tabel `rbac_access` + CTE rekursif `requirePermission()`, Maker-Checker SoD, dan akun DB least-privilege. | TERTUTUP |
| A02 | Cryptographic Failures | Nomor identitas & WA sebelumnya tersimpan plaintext. | Enkripsi kolom PII AES-256-GCM (`identity_encrypted`, `phone_encrypted`) dengan kunci terpisah di `.env` + penyamaran tampilan/ekspor. | TERTUTUP |
| A03 | Injection (SQLi & AI SQL) | Risiko kueri dinamis laporan & prompt AI Text-to-SQL. | Seluruh kueri menggunakan prepared statements (`replacements: [...]`), pemindaian statis nol temuan, dan AI SQL dibatasi whitelist `SELECT` pada `vw_ai_readonly`. | TERTUTUP |
| A04 | Insecure Design | Risiko klik ganda reservasi & ubah data periode lalu. | Ditambahkan `Idempotency-Key`, transaksi atomik `SELECT ... FOR UPDATE`, dan Trigger kunci tutup periode akuntansi. | TERTUTUP |
| A05 | Security Misconfiguration | Header CSP belum ditetapkan ketat dan cookie CSRF belum aktif. | Konfigurasi `helmet` CSP ketat, `x-powered-by` nonaktif, cookie `HttpOnly` + `SameSite=lax`, dan token CSRF double-submit (`X-CSRF-Token`). | TERTUTUP |
| A07 | Auth & Session Failures | Belum ada penguncian akun 5x gagal, 2FA, dan manajemen sesi perangkat. | Lockout 15 menit setelah 5 gagal + `security_alert`, 2FA OTP opsional, daftar sesi perangkat aktif + `revoke-all`. | TERTUTUP |
| A08 | Software & Data Integrity | Webhook belum bertanda tangan & log audit belum berantai hash. | Verifikasi tanda tangan HMAC-SHA256 (`timingSafeEqual`) pada webhook + Trigger SHA-256 hash chain pada `activity_logs`. | TERTUTUP |
| A09 | Logging & Monitoring | Galat server tidak terstruktur di tabel dan belum ada notifikasi admin. | `errorHandler` mencatat galat terstruktur ke `activity_logs(log_category='error')` dan membuat notifikasi admin otomatis untuk HTTP 500+. | TERTUTUP |
| A10 | Unrestricted File Upload | Risiko file berbahaya menyamar ekstensi gambar. | Validasi magic bytes (`magicBytesGuard`), batas ukuran, nama acak, dan penyimpanan bukti bayar privat di luar folder publik. | TERTUTUP |
