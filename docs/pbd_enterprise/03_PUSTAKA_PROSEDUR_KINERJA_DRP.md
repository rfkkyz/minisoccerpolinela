# 03. Pustaka Prosedur Tersimpan, Optimasi Kinerja (50 Ribu Baris & EXPLAIN), dan Rencana Pemulihan Bencana (DRP)
**Cakupan Fitur Kontrak:** Fitur `63-75, 77, 78, 81, 113, 114, 115, 117`

---

## 1. Pustaka Objek Logika di Dalam Basis Data (Migrasi 004, 005, 006)

### A. 5 SQL Views (`004_views_and_security_layers.sql`)
1. `vw_dashboard_summary`: Ringkasan total reservasi aktif, lunas, pendapatan terverifikasi, dan jumlah pengguna aktif untuk dashboard eksekutif.
2. `vw_laporan_keuangan`: Rekap bulanan per kategori (`mahasiswa`, `karyawan`, `umum`) dan kanal bayar.
3. `vw_booking_public_safe`: Tampilan jadwal reservasi aman tanpa memaparkan data sensitif (nomor WA/email/identitas disamarkan).
4. `vw_laporan_window_tren`: Analitik tren bulanan memakai fungsi jendela SQL (`SUM() OVER`, `LAG()`, `RANK()`) untuk akumulasi pendapatan, selisih Month-over-Month (MoM), dan peringkat bulan terbaik.
5. `vw_ai_readonly`: View baca-saja khusus koneksi `polisoccer_readonly` untuk fitur AI Text-to-SQL tanpa kolom PII sensitif.

### B. Stored Functions (`005_stored_functions_and_procedures.sql`)
- `fn_hitung_tarif_booking(p_field_id, p_category, p_start_hour, p_end_hour)`: Menghitung total tarif siang/malam secara konsisten di tingkat basis data, termasuk pemotongan diskon aktif bila berada dalam periode promo dan kuota belum habis.
- `fn_validasi_identitas(p_identity, p_category)`: Memvalidasi format NPM mahasiswa (8-12 digit angka) atau NIP/NIDN karyawan (8-18 digit angka).

### C. Stored Procedures (`005_stored_functions_and_procedures.sql`)
- `sp_buat_reservasi_atomik(...)`: Membungkus pengecekan periode tertutup, idempotensi, penguncian baris (`SELECT ... FOR UPDATE`), pembuatan kepala `bookings`, penyisipan rincian `booking_slots`, dan pencatatan mutasi awal dalam satu transaksi atomik (`START TRANSACTION / COMMIT / ROLLBACK`) dengan parameter `OUT` dan kode kesalahan `SIGNAL SQLSTATE`.
- `sp_verifikasi_atau_batal_booking(...)`: Memvalidasi transisi status resmi, menegakkan pemisahan tugas (maker tidak boleh menyetujui sendiri), menerapkan persetujuan 2 lapis untuk transaksi bernilai besar (>= Rp500.000), serta menulis mutasi kredit atau jurnal pembalik (`reversal`) otomatis pada `financial_ledger`.
- `sp_proses_keterlambatan_cursor(OUT p_processed_count)`: Prosedur batch memakai `CURSOR` yang menelusuri seluruh reservasi melewati tenggat (`due_at < NOW()`) secara idempoten tanpa menggandakan penandaan bila dijalankan ulang.
- `sp_anonimisasi_user(p_user_id, p_reason)`: Mengacak permanen identitas pribadi pengguna di `users` dan membersihkan sesi aktif sambil tetap menjaga integritas angka agregat laporan keuangan pada `bookings` dan `financial_ledger`.

### D. Triggers & Event Scheduler (`006_triggers_audit_hash_and_events.sql`)
- `trg_activity_logs_hash_chain` (`BEFORE INSERT`): Membentuk rantai hash SHA-256 (`prev_hash`, `row_hash`) otomatis pada setiap baris log baru.
- `trg_bookings_before_update_guard` (`BEFORE UPDATE`): Menolak nominal negatif, menolak perubahan pada periode yang sudah ditutup (`period_close`), dan menolak pelanggaran pemisahan tugas langsung di level MariaDB.
- `trg_bookings_after_insert_audit`, `trg_bookings_after_update_audit`, `trg_fields_after_update_audit`: Mencatat otomatis nilai lama (`old_values`) dan baru (`new_values`) ke `activity_logs`.
- `trg_booking_slots_recalc_after_insert`: Menjaga konsistensi jumlah jam/slot pada transaksi.
- `ev_rekap_harian_keuangan`: MariaDB Event Scheduler harian (`EVERY 1 DAY`) yang mengisi baris `daily_summary` pada `financial_ledger` secara idempoten.

---

## 2. Pengujian Kinerja 50.000 Baris, Analisis EXPLAIN, dan Slow Query Log
1. Jalankan skrip pembangkit data uji dan benchmark:
   ```powershell
   node database/seed_50k_benchmark.js
   ```
2. Skrip mengisi 50.000 baris mutasi realistis pada `financial_ledger`, lalu menjalankan `EXPLAIN` dan perbandingan waktu eksekusi pada 2 kueri utama:
   - Kueri 1 (Rekap kas per periode & kanal): memanfaatkan indeks komposit `idx_ledger_period_type_channel (period_code, entry_type, payment_channel)` sehingga `type` turun dari `ALL` (Full Table Scan ~50.000 baris) menjadi `ref`/`range` (< 2.500 baris, waktu < 15 ms).
   - Kueri 2 (Riwayat reservasi per tanggal & status): memanfaatkan indeks komposit `idx_bookings_date_status (booking_date, payment_status, deleted_at)`.
3. Pengaktifan log kueri lambat pada MariaDB (`007_performance_indexes_and_partitioning.sql`):
   ```sql
   SET GLOBAL slow_query_log = 'ON';
   SET GLOBAL long_query_time = 0.5;
   ```
4. **Pengujian Konkurensi (2 Sesi Serentak):**
   - Sesi A dan Sesi B sama-sama memesan Lapangan 1 tanggal `2026-12-25` jam `19:00-20:00`.
   - Karena `sp_buat_reservasi_atomik` memakai `SELECT ... FOR UPDATE` dan `booking_slots` memiliki `UNIQUE KEY uq_slot_active (field_id, booking_date, hour, active_flag)`, hanya satu sesi yang `COMMIT` (201) dan sesi kedua otomatis `ROLLBACK` dengan pesan bentrok jadwal (409).

---

## 3. Rencana Pemulihan Bencana (Disaster Recovery Plan / DRP)

| Parameter | Target / Prosedur |
|---|---|
| **RPO (Recovery Point Objective)** | Maksimal 24 jam (backup harian otomatis pukul 02.00 WIB via cron `mysqldump --single-transaction --routines --triggers --events`). |
| **RTO (Recovery Time Objective)** | Maksimal 30 menit untuk pemulihan penuh ke server pengganti atau basis data baru. |
| **Penanggung Jawab** | Ketua Tim / Administrator Basis Data (`Rifki Rangga Saputra`) dibantu tim pengembang backend. |
| **Lokasi Cadangan** | `/root/backups/polisoccer/polisoccer_db_YYYY-MM-DD_HHMM.sql.gz` (retensi 14 hari + salinan lokal terenkripsi). |

### Prosedur Simulasi Pemulihan (Restore Verification)
```bash
# 1. Buat backup logis lengkap beserta routines, triggers, dan events
mysqldump -u root --single-transaction --routines --triggers --events polisoccer_db > backup_uji.sql

# 2. Pulihkan ke basis data baru untuk pembuktian utuh
mysql -u root -e "CREATE DATABASE IF NOT EXISTS polisoccer_restore_test;"
mysql -u root polisoccer_restore_test < backup_uji.sql

# 3. Verifikasi jumlah tabel dasar (15), view (5), dan jumlah baris cocok 100%
mysql -u root -e "SELECT TABLE_NAME, TABLE_TYPE FROM information_schema.TABLES WHERE TABLE_SCHEMA='polisoccer_restore_test';"
```
