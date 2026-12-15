-- ============================================================================
-- MIGRATION 006: Triggers Audit Otomatis + Rantai Hash SHA-256 + Validasi Periode
-- + Scheduled Event Rekap Harian (Fitur 44, 54, 55, 66, 67, 68, 92, 109)
-- ============================================================================

DELIMITER $$

-- ----------------------------------------------------------------------------
-- TRIGGER 1 (Fitur 109): Rantai Hash SHA-256 Otomatis pada Setiap Baris `activity_logs`
-- Mengubah/menghapus baris lama langsung merusak rantai hash & terdeteksi!
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS `trg_activity_logs_hash_chain`$$
CREATE TRIGGER `trg_activity_logs_hash_chain`
BEFORE INSERT ON `activity_logs`
FOR EACH ROW
BEGIN
  DECLARE v_prev_hash CHAR(64) DEFAULT '0000000000000000000000000000000000000000000000000000000000000000';

  SELECT COALESCE(`row_hash`, v_prev_hash) INTO v_prev_hash
  FROM `activity_logs`
  ORDER BY `id` DESC
  LIMIT 1;

  SET NEW.`prev_hash` = v_prev_hash;
  SET NEW.`row_hash` = SHA2(
    CONCAT_WS('|',
      v_prev_hash,
      COALESCE(NEW.`actor_id`, 'SYSTEM'),
      COALESCE(NEW.`actor_role`, 'system'),
      COALESCE(NEW.`log_category`, 'activity'),
      COALESCE(NEW.`action`, ''),
      COALESCE(NEW.`entity_type`, ''),
      COALESCE(NEW.`entity_id`, ''),
      COALESCE(CAST(NEW.`old_values` AS CHAR), ''),
      COALESCE(CAST(NEW.`new_values` AS CHAR), ''),
      DATE_FORMAT(COALESCE(NEW.`created_at`, NOW()), '%Y-%m-%d %H:%i:%s')
    ),
    256
  );
END$$

-- ----------------------------------------------------------------------------
-- TRIGGER 2 (Fitur 44, 66, 92): Penjaga Validasi & Tutup Periode pada `bookings`
-- Tetap bekerja walaupun perintah dikirim langsung lewat phpMyAdmin/CLI!
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS `trg_bookings_before_update_guard`$$
CREATE TRIGGER `trg_bookings_before_update_guard`
BEFORE UPDATE ON `bookings`
FOR EACH ROW
BEGIN
  DECLARE v_locked INT DEFAULT 0;
  DECLARE v_period VARCHAR(20);

  IF NEW.`total_price` < 0 OR NEW.`paid_amount` < 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Trigger Guard: Nominal total_price dan paid_amount tidak boleh negatif.';
  END IF;

  IF NEW.`paid_amount` > NEW.`total_price` AND NEW.`total_price` > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Trigger Guard: Nominal paid_amount tidak boleh melebihi total_price.';
  END IF;

  -- Cegah perubahan dokumen pada periode buku yang sudah ditutup (Fitur 44)
  SET v_period = COALESCE(OLD.`period_code`, DATE_FORMAT(OLD.`booking_date`, '%Y-%m'));
  SELECT COUNT(*) INTO v_locked
  FROM `financial_ledger`
  WHERE `entry_type` = 'period_close' AND `period_code` = v_period AND `is_period_locked` = 1;

  IF v_locked > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Trigger Guard: Periode pembukuan terkunci, perubahan pada bookings ditolak.';
  END IF;

  -- Pemisahan tugas di level basis data (Fitur 92)
  IF NEW.`confirmed_by` IS NOT NULL AND OLD.`confirmed_by` IS NULL
     AND (NEW.`confirmed_by` = OLD.`user_id` OR NEW.`confirmed_by` = OLD.`created_by`) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Trigger Guard: Pembuat reservasi tidak diizinkan menyetujui dokumennya sendiri.';
  END IF;
END$$

-- ----------------------------------------------------------------------------
-- TRIGGER 3 & 4 (Fitur 55): Audit Otomatis INSERT & UPDATE pada `bookings`
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS `trg_bookings_after_insert_audit`$$
CREATE TRIGGER `trg_bookings_after_insert_audit`
AFTER INSERT ON `bookings`
FOR EACH ROW
BEGIN
  INSERT INTO `activity_logs` (
    `actor_id`, `actor_role`, `log_category`, `action`, `entity_type`, `entity_id`, `old_values`, `new_values`, `detail`
  ) VALUES (
    NEW.`user_id`,
    IF(NEW.`is_manual` = 1, 'admin', 'user'),
    'audit_change',
    'TRG_BOOKING_INSERT',
    'booking',
    NEW.`id`,
    NULL,
    JSON_OBJECT('booking_code', NEW.`booking_code`, 'payment_status', NEW.`payment_status`, 'total_price', NEW.`total_price`, 'paid_amount', NEW.`paid_amount`, 'booking_date', NEW.`booking_date`),
    JSON_OBJECT('source', 'db_trigger')
  );
END$$

DROP TRIGGER IF EXISTS `trg_bookings_after_update_audit`$$
CREATE TRIGGER `trg_bookings_after_update_audit`
AFTER UPDATE ON `bookings`
FOR EACH ROW
BEGIN
  IF OLD.`payment_status` <> NEW.`payment_status`
     OR OLD.`paid_amount` <> NEW.`paid_amount`
     OR OLD.`total_price` <> NEW.`total_price`
     OR OLD.`booking_date` <> NEW.`booking_date`
     OR OLD.`start_hour` <> NEW.`start_hour`
     OR OLD.`is_checked_in` <> NEW.`is_checked_in` THEN
    INSERT INTO `activity_logs` (
      `actor_id`, `actor_role`, `log_category`, `action`, `entity_type`, `entity_id`, `old_values`, `new_values`, `detail`
    ) VALUES (
      COALESCE(NEW.`confirmed_by`, NEW.`settled_by`, NEW.`cancelled_by`, NEW.`user_id`),
      'system',
      'audit_change',
      'TRG_BOOKING_UPDATE',
      'booking',
      NEW.`id`,
      JSON_OBJECT('payment_status', OLD.`payment_status`, 'paid_amount', OLD.`paid_amount`, 'total_price', OLD.`total_price`, 'booking_date', OLD.`booking_date`, 'start_hour', OLD.`start_hour`, 'is_checked_in', OLD.`is_checked_in`),
      JSON_OBJECT('payment_status', NEW.`payment_status`, 'paid_amount', NEW.`paid_amount`, 'total_price', NEW.`total_price`, 'booking_date', NEW.`booking_date`, 'start_hour', NEW.`start_hour`, 'is_checked_in', NEW.`is_checked_in`),
      JSON_OBJECT('booking_code', NEW.`booking_code`, 'source', 'db_trigger')
    );
  END IF;
END$$

-- ----------------------------------------------------------------------------
-- TRIGGER 5 (Fitur 55): Audit Otomatis Perubahan Tarif / Pengaturan pada `fields`
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS `trg_fields_after_update_audit`$$
CREATE TRIGGER `trg_fields_after_update_audit`
AFTER UPDATE ON `fields`
FOR EACH ROW
BEGIN
  INSERT INTO `activity_logs` (
    `actor_role`, `log_category`, `action`, `entity_type`, `entity_id`, `old_values`, `new_values`, `detail`
  ) VALUES (
    'admin',
    'audit_change',
    'TRG_FIELD_UPDATE',
    'field',
    CAST(NEW.`id` AS CHAR),
    JSON_OBJECT('price_umum', OLD.`price_umum`, 'price_mahasiswa', OLD.`price_mahasiswa`, 'price_karyawan', OLD.`price_karyawan`, 'price_umum_malam', OLD.`price_umum_malam`, 'version_no', OLD.`version_no`),
    JSON_OBJECT('price_umum', NEW.`price_umum`, 'price_mahasiswa', NEW.`price_mahasiswa`, 'price_karyawan', NEW.`price_karyawan`, 'price_umum_malam', NEW.`price_umum_malam`, 'version_no', NEW.`version_no`),
    JSON_OBJECT('source', 'db_trigger')
  );
END$$

-- ----------------------------------------------------------------------------
-- TRIGGER 6 (Fitur 67): Penghitung Otomatis `hours_count` saat Rincian `booking_slots` Berubah
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS `trg_booking_slots_recalc_after_insert`$$
CREATE TRIGGER `trg_booking_slots_recalc_after_insert`
AFTER INSERT ON `booking_slots`
FOR EACH ROW
BEGIN
  DECLARE v_cnt INT DEFAULT 1;
  SELECT COUNT(*) INTO v_cnt
  FROM `booking_slots`
  WHERE `booking_id` = NEW.`booking_id` AND `is_active` = 1;

  IF v_cnt > 0 THEN
    UPDATE `bookings`
    SET `hours_count` = v_cnt
    WHERE `id` = NEW.`booking_id` AND `hours_count` <> v_cnt;
  END IF;
END$$

-- ----------------------------------------------------------------------------
-- TRIGGER 7 & 8 (Fitur 22 & 92): Penjaga Maker-Checker pada `rbac_access`
-- Pengganti CHECK pada kolom FK (MariaDB melarang CHECK pada kolom ber-ON DELETE SET NULL)
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS `trg_rbac_maker_checker_ins`$$
CREATE TRIGGER `trg_rbac_maker_checker_ins`
BEFORE INSERT ON `rbac_access`
FOR EACH ROW
BEGIN
  IF NEW.`approved_by` IS NOT NULL AND NEW.`requested_by` IS NOT NULL AND NEW.`approved_by` = NEW.`requested_by` THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Maker-Checker Guard: Pengaju perubahan hak akses tidak boleh menyetujui permintaannya sendiri.';
  END IF;
END$$

DROP TRIGGER IF EXISTS `trg_rbac_maker_checker_upd`$$
CREATE TRIGGER `trg_rbac_maker_checker_upd`
BEFORE UPDATE ON `rbac_access`
FOR EACH ROW
BEGIN
  IF NEW.`approved_by` IS NOT NULL AND NEW.`requested_by` IS NOT NULL AND NEW.`approved_by` = NEW.`requested_by` THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Maker-Checker Guard: Pengaju perubahan hak akses tidak boleh menyetujui permintaannya sendiri.';
  END IF;
END$$

-- ----------------------------------------------------------------------------
-- EVENT TERJADWAL (Fitur 50 & 68): Rekap Ringkasan Harian Otomatis (Idempoten)
-- ----------------------------------------------------------------------------
DROP EVENT IF EXISTS `ev_rekap_harian_keuangan`$$
CREATE EVENT `ev_rekap_harian_keuangan`
ON SCHEDULE EVERY 1 DAY
STARTS (TIMESTAMP(CURRENT_DATE) + INTERVAL 1 DAY + INTERVAL 5 MINUTE)
DO
BEGIN
  DECLARE v_target_date DATE DEFAULT DATE_SUB(CURDATE(), INTERVAL 1 DAY);
  DECLARE v_period_key VARCHAR(20);
  DECLARE v_sum_rev DECIMAL(14,2) DEFAULT 0.00;
  DECLARE v_sum_hrs INT DEFAULT 0;
  DECLARE v_cnt_tx INT DEFAULT 0;

  SET v_period_key = DATE_FORMAT(v_target_date, '%Y-%m-%d');

  SELECT
    COALESCE(SUM(`paid_amount`), 0),
    COALESCE(SUM(`hours_count`), 0),
    COUNT(*)
  INTO v_sum_rev, v_sum_hrs, v_cnt_tx
  FROM `bookings`
  WHERE `booking_date` = v_target_date
    AND `payment_status` IN ('dp_paid_50', 'fully_paid')
    AND `deleted_at` IS NULL;

  -- Idempoten: hapus ringkasan tanggal yang sama jika event dijalankan ulang
  DELETE FROM `financial_ledger`
  WHERE `entry_type` = 'daily_summary' AND `period_code` = v_period_key;

  INSERT INTO `financial_ledger` (
    `entry_type`, `period_code`, `payment_channel`, `tariff_tier`,
    `direction`, `amount`, `hours_total`, `tx_count`, `note`
  ) VALUES (
    'daily_summary', v_period_key, 'system', 'all',
    'summary', v_sum_rev, v_sum_hrs, v_cnt_tx,
    'Rekap harian otomatis MariaDB Event Scheduler'
  );
END$$

DELIMITER ;
