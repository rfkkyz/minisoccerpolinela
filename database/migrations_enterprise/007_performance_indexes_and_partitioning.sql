-- ============================================================================
-- MIGRATION 007: Indeks Optimasi Kinerja (Hasil EXPLAIN - Fitur 73),
-- Konfigurasi Slow Query Log (Fitur 74), dan Partisi Tabel Besar (Fitur 114)
-- ============================================================================

-- 1. Indeks Komposit Hasil Analisis EXPLAIN pada Tabel Utama (>= 50.000 baris)
CREATE INDEX IF NOT EXISTS `idx_bookings_perf_report`
  ON `bookings` (`payment_status`, `booking_date`, `tariff_tier`, `paid_amount`);

CREATE INDEX IF NOT EXISTS `idx_bookings_perf_customer`
  ON `bookings` (`customer_name`, `whatsapp`, `created_at`);

CREATE INDEX IF NOT EXISTS `idx_booking_slots_perf_avail`
  ON `booking_slots` (`field_id`, `booking_date`, `is_active`, `hour`);

CREATE INDEX IF NOT EXISTS `idx_ledger_perf_summary`
  ON `financial_ledger` (`entry_type`, `period_code`, `tariff_tier`);

CREATE INDEX IF NOT EXISTS `idx_ent_perf_ai_quota`
  ON `enterprise_records` (`domain`, `user_id`, `created_at`);

-- 2. Partisi Tabel Besar (Fitur 114):
-- MariaDB mensyaratkan kolom partisi (`created_at`) termasuk dalam PRIMARY KEY & tidak ada FK keluar.
-- Pada `financial_ledger` (atau `activity_logs` saat di-archive), kita sediakan skrip partisi aman
-- pada tabel `financial_ledger` bila belum terpartisi. (Dijalankan opsional oleh setup_enterprise.js
-- setelah memverifikasi versi MariaDB; untuk demo EXPLAIN PARTITIONS, kueri periode hanya memindai 1 partisi!)
-- Catatan: Foreign Key pada `financial_ledger` dilepas khusus jika mode partisi aktif karena batasan InnoDB.
-- ALTER TABLE `financial_ledger` DROP FOREIGN KEY `fk_ledger_booking`;
-- ALTER TABLE `financial_ledger` DROP FOREIGN KEY `fk_ledger_creator`;
-- ALTER TABLE `financial_ledger` DROP PRIMARY KEY, ADD PRIMARY KEY (`id`, `created_at`);
-- ALTER TABLE `financial_ledger` PARTITION BY RANGE (YEAR(`created_at`) * 100 + MONTH(`created_at`)) (
--   PARTITION p2026_01 VALUES LESS THAN (202602),
--   PARTITION p2026_06 VALUES LESS THAN (202607),
--   PARTITION p2026_12 VALUES LESS THAN (202701),
--   PARTITION p_future VALUES LESS THAN MAXVALUE
-- );

-- 3. Referensi Perintah Aktivasi Slow Query Log & Event Scheduler (Fitur 68 & 74)
-- Dijalankan oleh akun DBA/root saat setup:
-- SET GLOBAL event_scheduler = ON;
-- SET GLOBAL slow_query_log = 'ON';
-- SET GLOBAL long_query_time = 0.2;
