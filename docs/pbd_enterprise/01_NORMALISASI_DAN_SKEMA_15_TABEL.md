# 01. Normalisasi, Rasionalisasi 15 Tabel, Aturan Kunci Asing, dan Kamus Data
**Proyek:** Sistem Informasi Reservasi dan Pengelolaan Lapangan Mini Soccer Politeknik Negeri Lampung (PoliSoccer Enterprise)  
**Cakupan Fitur Kontrak:** Fitur `23, 24, 25, 26, 27, 28, 29, 94`

---

## 1. Proses Normalisasi (1NF -> 2NF -> 3NF)

### Kondisi Sebelum Normalisasi (Unnormalized Form / 0NF)
Pada pencatatan konvensional via WhatsApp atau spreadsheet manual, satu baris catatan memuat:
`booking_code, tanggal, jam_list ("08:00, 09:00"), nama_penyewa, wa_penyewa, email_kampus, npm, kategori_tarif, daftar_anggota ("Andi|2478001; Budi|2478002"), nama_lapangan, harga_siang, harga_malam, total_harga, status_bayar, riwayat_ubah`.

Masalah anomali pada bentuk 0NF:
1. **Multivalued attributes:** kolom `jam_list` dan `daftar_anggota` memuat banyak nilai dalam satu sel sehingga mustahil mencegah jadwal bentrok di level indeks unik basis data.
2. **Partial & Transitive Dependency:** tarif lapangan (`harga_siang`, `harga_malam`) bergantung pada `field_id`, sedangkan profil penyewa (`email_kampus`, `npm`) bergantung pada `user_id`, bukan pada `booking_id`.

### Bentuk Normal Pertama (1NF)
Memecah atribut bernilai jamak menjadi baris atomik:
- Setiap jam pemakaian dipecah menjadi satu baris per slot jam (`booking_slots`).
- Setiap anggota tim civitas (maksimal 5 orang) dipecah menjadi satu baris per anggota (`booking_members`).

### Bentuk Normal Kedua (2NF)
Menghilangkan ketergantungan parsial dengan memisahkan entitas induk:
- Entitas `users` menyimpan identitas akun civitas & pengelola.
- Entitas `fields` menyimpan spesifikasi lapangan, jam operasional, dan 6 tarif resmi.
- Entitas `bookings` menyimpan kepala transaksi reservasi yang merujuk `user_id` dan `field_id`.

### Bentuk Normal Ketiga (3NF) dan Rasionalisasi Tepat 15 Tabel Dasar
Menghilangkan ketergantungan transitif serta mengonsolidasikan objek operasional enterprise agar jumlah tabel dasar **tepat 15 tabel** (memenuhi batas minimal 14 tabel kontrak tanpa memecah skema menjadi puluhan tabel mikro yang sulit dipelihara):

| No | Nama Tabel Dasar | Kategori | Fungsi Utama & Alasan Desain |
|---|---|---|---|
| 1 | `users` | Inti (PM) | Akun penyewa civitas, admin, dan super admin; memuat lockout, 2FA, enkripsi PII AES-256 (`identity_encrypted`, `phone_encrypted`), consent privasi, soft-delete. |
| 2 | `fields` | Inti (PM) | Data induk lapangan, 6 tarif siang/malam, diskon berperiode & kuota, serta riwayat versi tarif (`version_no`, `version_history`). |
| 3 | `bookings` | Inti (PM) | Kepala transaksi reservasi, `idempotency_key`, tenggat (`due_at`), persetujuan 2 lapis (`approved_by_1`, `approved_by_2`), status & nilai terbayar. |
| 4 | `booking_slots` | Inti (PM) | Rincian slot per jam (1:N dari `bookings`) dengan indeks unik komposit `(field_id, booking_date, hour, active_flag)` anti-bentrok atomik. |
| 5 | `booking_members` | Inti (PM) | Rincian 5 anggota tim penyewa civitas (1:N dari `bookings`) untuk penegakan subsidi tarif kampus. |
| 6 | `lock_timers` | Inti (PM) | Penahanan slot sementara 5 menit sebelum pembayaran QRIS selesai (`expires_at`), otomatis dilepas cron/prosedur. |
| 7 | `blocked_slots` | Inti (PM) | Pemblokiran slot internal kampus oleh admin (perawatan/turnamen) agar tidak dapat dipesan publik. |
| 8 | `email_verifications` | Inti (PM) | Token OTP 6 digit ter-hash (`code_hash`) berbatas waktu & sekali pakai untuk registrasi, reset sandi, dan 2FA login. |
| 9 | `news` | Inti (PM) | Berita, agenda kegiatan, dan turnamen dengan indeks `FULLTEXT(title, content)` untuk pencarian berperingkat relevansi. |
| 10 | `gallery_images` | Inti (PM) | Lampiran berkas gambar dokumentasi lapangan/berita dengan nama acak dan rujukan jalur aman. |
| 11 | `activity_logs` | Inti + Audit | Audit perubahan (`old_values`, `new_values`), log galat (`error`), peringatan keamanan (`security_alert`), dan rantai hash SHA-256 (`prev_hash`, `row_hash`). |
| 12 | `settings` | Inti + Acuan | Parameter global, tabel acuan kode (status, kanal bayar, kuota AI), serta hierarki unit kampus (`parent_key`) untuk kueri rekursif CTE. |
| 13 | `rbac_access` | Baru (Enterprise) | Konsolidasi pola tabel peran dinamis (`parent_code` untuk CTE pewarisan), izin atomik, pemetaan peran-izin, hak sementara (`expires_at`), persetujuan Maker-Checker (`CHECK approved_by <> requested_by`), dan tinjauan akses berkala. |
| 14 | `financial_ledger` | Baru (Enterprise) | Buku besar mutasi kas, jurnal pembalik anti-ganda (`UNIQUE entry_type, reference_ledger_id`), rekap harian dari Event Scheduler, serta penguncian tutup periode (`period_close`). |
| 15 | `enterprise_records` | Baru (Enterprise) | Konsolidasi terindeks (`domain`, `user_id`, `ref_key`, `status`) untuk sesi perangkat & trusted device, riwayat login, identitas eksternal Google OAuth, kunci API ter-hash, log/ringkasan/label/approval/evaluasi AI, antrean email outbox, webhook HMAC, background job, cache cuaca publik, notifikasi, filter laporan tersimpan, dan permintaan privasi. |

**Keputusan Denormalisasi Terkendali (Terdokumentasi):**
1. Kolom `customer_name`, `whatsapp`, dan `total_price` disimpan pula pada `bookings` sebagai *snapshot historis transaksi*. Alasan: meskipun nama penyewa atau tarif lapangan di tabel `users`/`fields` berubah di masa depan (atau akun dianonimisasi), nilai tagihan dan bukti transaksi lama tetap sah secara akuntansi.
2. Tabel `rbac_access` dan `enterprise_records` menggunakan kolom diskriminator (`record_type` / `domain`) dengan indeks komposit agar seluruh kebutuhan enterprise terpenuhi secara rapi dalam tepat 15 tabel dasar.

---

## 2. Aturan Kunci Asing (`ON DELETE` / `ON UPDATE`) dan Alasannya

| Tabel Anak | Kolom FK | Tabel Induk | Aturan ON DELETE | Aturan ON UPDATE | Alasan Bisnis |
|---|---|---|---|---|---|
| `bookings` | `user_id` | `users(id)` | `SET NULL` | `CASCADE` | Jika akun pengguna dihapus/dianonimisasi, catatan transaksi keuangan tetap utuh untuk pembukuan. |
| `bookings` | `field_id` | `fields(id)` | `RESTRICT` | `CASCADE` | Lapangan yang sudah memiliki riwayat transaksi dilarang dihapus fisik; gunakan hapus lunak (`deleted_at`). |
| `booking_slots` | `booking_id` | `bookings(id)` | `CASCADE` | `CASCADE` | Rincian slot merupakan entitas lemah yang bergantung penuh pada kepala reservasi. |
| `booking_members` | `booking_id` | `bookings(id)` | `CASCADE` | `CASCADE` | Daftar anggota tim hanya bermakna bersama dokumen reservasi induknya. |
| `lock_timers` | `field_id` | `fields(id)` | `CASCADE` | `CASCADE` | Kunci sementara 5 menit aman dilepas jika entitas lapangan uji dibersihkan. |
| `gallery_images` | `news_id` | `news(id)` | `CASCADE` | `CASCADE` | Lampiran gambar berita ikut terhapus ketika berita induknya dibersihkan. |
| `financial_ledger` | `booking_id` | `bookings(id)` | `SET NULL` | `CASCADE` | Baris mutasi buku besar tidak boleh hilang meskipun data referensi diarsipkan. |

---

## 3. Kamus Data Ringkas & Aturan Penjaga Data (`CHECK` / `UNIQUE`)

Aturan penjaga data utama pada tingkat MariaDB (diuji langsung di migrasi `001` dan `002`):
1. `bookings`: `CHECK (start_hour >= 6 AND end_hour <= 24 AND end_hour > start_hour)` dan `CHECK (total_price >= 0 AND paid_amount >= 0)` serta `UNIQUE(idempotency_key)`.
2. `booking_slots`: `UNIQUE(field_id, booking_date, hour, active_flag)` menjamin mustahil terjadi double-booking pada sesi konkuren.
3. `fields`: `CHECK (price_umum >= 0 AND price_mahasiswa >= 0 AND price_karyawan >= 0)`.
4. `rbac_access`: `CHECK (approved_by IS NULL OR requested_by IS NULL OR approved_by <> requested_by)` menjamin pemisahan tugas Maker-Checker langsung di basis data.
5. `financial_ledger`: `UNIQUE(entry_type, reference_ledger_id)` menjamin jurnal pembalik pembatalan tidak pernah terjadi dua kali.
