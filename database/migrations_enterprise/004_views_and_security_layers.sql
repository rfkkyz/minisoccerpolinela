-- ============================================================================
-- MIGRATION 004: SQL Views Berlapis untuk Dashboard, Laporan, Keamanan Baris,
-- Analitik Window Function, dan Text-to-SQL AI (Fitur 18, 47, 106, 111, 120)
-- ============================================================================

-- VIEW 1: Ringkasan Dashboard Operasional (dipakai Dashboard Admin & Super Admin - Fitur 47)
CREATE OR REPLACE VIEW `vw_dashboard_summary` AS
SELECT
  COUNT(*) AS total_bookings,
  SUM(CASE WHEN payment_status = 'pending_hold' THEN 1 ELSE 0 END) AS pending_verification_count,
  SUM(CASE WHEN payment_status = 'dp_paid_50' THEN 1 ELSE 0 END) AS dp_active_count,
  SUM(CASE WHEN payment_status = 'fully_paid' THEN 1 ELSE 0 END) AS fully_paid_count,
  SUM(CASE WHEN payment_status = 'expired_cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
  COALESCE(SUM(CASE WHEN payment_status IN ('dp_paid_50', 'fully_paid') THEN paid_amount ELSE 0 END), 0) AS total_revenue_collected,
  COALESCE(SUM(CASE WHEN payment_status = 'dp_paid_50' THEN GREATEST(total_price - paid_amount, 0) ELSE 0 END), 0) AS total_remaining_receivable,
  COALESCE(SUM(CASE WHEN payment_status IN ('dp_paid_50', 'fully_paid') THEN hours_count ELSE 0 END), 0) AS total_hours_booked,
  SUM(CASE WHEN is_manual = 1 AND payment_status IN ('dp_paid_50', 'fully_paid') THEN 1 ELSE 0 END) AS walkin_count,
  SUM(CASE WHEN booking_date = CURDATE() AND payment_status IN ('dp_paid_50', 'fully_paid') THEN 1 ELSE 0 END) AS today_playing_count
FROM `bookings`
WHERE `deleted_at` IS NULL;

-- VIEW 2: Laporan Keuangan Gabungan >=3 Tabel (bookings + fields + users) (Fitur 45 & 47)
CREATE OR REPLACE VIEW `vw_laporan_keuangan` AS
SELECT
  b.`id` AS booking_id,
  b.`booking_code`,
  b.`booking_date`,
  DATE_FORMAT(b.`booking_date`, '%Y-%m') AS period_month,
  b.`start_hour`,
  b.`end_hour`,
  b.`hours_count`,
  b.`tariff_tier`,
  b.`payment_status`,
  b.`payment_type`,
  b.`is_manual`,
  COALESCE(b.`settlement_method`, CASE WHEN b.`is_manual` = 1 THEN 'tunai' ELSE 'qris' END) AS payment_channel,
  b.`total_price`,
  b.`paid_amount`,
  GREATEST(b.`total_price` - b.`paid_amount`, 0) AS remaining_amount,
  b.`is_checked_in`,
  f.`id` AS field_id,
  COALESCE(f.`name`, f.`nama`) AS field_name,
  u.`id` AS user_id,
  COALESCE(u.`unit_code`, 'UNIT-UMUM') AS unit_code,
  b.`created_at`
FROM `bookings` b
INNER JOIN `fields` f ON f.`id` = b.`field_id`
LEFT JOIN `users` u ON u.`id` = b.`user_id`
WHERE b.`deleted_at` IS NULL;

-- VIEW 3: Pagar Keamanan Kolom & Baris per Peran (Menyembunyikan PII sensitif - Fitur 18 & 111)
CREATE OR REPLACE VIEW `vw_booking_public_safe` AS
SELECT
  b.`id`,
  b.`booking_code`,
  b.`user_id`,
  b.`field_id`,
  b.`booking_date`,
  b.`start_hour`,
  b.`end_hour`,
  b.`hours_count`,
  b.`tariff_tier`,
  b.`total_price`,
  b.`paid_amount`,
  b.`payment_status`,
  b.`is_checked_in`,
  CONCAT(LEFT(b.`customer_name`, 2), '***') AS masked_customer_name,
  CONCAT(LEFT(b.`whatsapp`, 4), '****', RIGHT(b.`whatsapp`, 3)) AS masked_whatsapp,
  b.`created_at`
FROM `bookings` b
WHERE b.`deleted_at` IS NULL;

-- VIEW 4: Analitik Tren Pendapatan Bulanan dengan SQL Window Function (Fitur 106)
CREATE OR REPLACE VIEW `vw_laporan_window_tren` AS
SELECT
  m.`period_month`,
  m.`tariff_tier`,
  m.`tx_count`,
  m.`hours_total`,
  m.`revenue`,
  SUM(m.`revenue`) OVER (PARTITION BY m.`tariff_tier` ORDER BY m.`period_month` ASC) AS running_total_revenue,
  COALESCE(LAG(m.`revenue`, 1) OVER (PARTITION BY m.`tariff_tier` ORDER BY m.`period_month` ASC), 0) AS prev_month_revenue,
  m.`revenue` - COALESCE(LAG(m.`revenue`, 1) OVER (PARTITION BY m.`tariff_tier` ORDER BY m.`period_month` ASC), 0) AS revenue_diff,
  RANK() OVER (PARTITION BY m.`period_month` ORDER BY m.`revenue` DESC) AS tier_rank_in_month
FROM (
  SELECT
    DATE_FORMAT(`booking_date`, '%Y-%m') AS period_month,
    `tariff_tier`,
    COUNT(*) AS tx_count,
    SUM(`hours_count`) AS hours_total,
    SUM(`paid_amount`) AS revenue
  FROM `bookings`
  WHERE `deleted_at` IS NULL
    AND `payment_status` IN ('dp_paid_50', 'fully_paid')
  GROUP BY DATE_FORMAT(`booking_date`, '%Y-%m'), `tariff_tier`
) m;

-- VIEW 5: View Khusus Baca-Saja untuk Text-to-SQL Kecerdasan Buatan (Tanpa PII/Password - Fitur 120)
CREATE OR REPLACE VIEW `vw_ai_readonly` AS
SELECT
  b.`booking_code`,
  b.`booking_date`,
  DATE_FORMAT(b.`booking_date`, '%Y-%m') AS bulan,
  b.`start_hour` AS jam_mulai,
  b.`end_hour` AS jam_selesai,
  b.`hours_count` AS durasi_jam,
  b.`tariff_tier` AS kategori_penyewa,
  b.`payment_status` AS status_bayar,
  b.`total_price` AS total_harga,
  b.`paid_amount` AS nominal_dibayar,
  b.`is_manual` AS apakah_walkin,
  b.`is_checked_in` AS sudah_checkin,
  COALESCE(f.`name`, f.`nama`) AS nama_lapangan
FROM `bookings` b
INNER JOIN `fields` f ON f.`id` = b.`field_id`
WHERE b.`deleted_at` IS NULL;
