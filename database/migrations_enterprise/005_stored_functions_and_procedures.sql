-- ============================================================================
-- MIGRATION 005: Stored Functions & Stored Procedures (Tab Logika Basis Data)
-- Mencakup Fitur 63, 64, 65 (OUT & SIGNAL), 69 (Kursor), 70 (Validasi), 113 (Anonimisasi)
-- ============================================================================

DELIMITER $$

-- ----------------------------------------------------------------------------
-- FUNCTION 1 (Fitur 63): Perhitungan Tarif & Diskon Resmi di Dalam Basis Data
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS `fn_hitung_tarif_booking`$$
CREATE FUNCTION `fn_hitung_tarif_booking`(
  p_field_id INT,
  p_tier VARCHAR(20),
  p_start_hour INT,
  p_end_hour INT
) RETURNS DECIMAL(14,2)
DETERMINISTIC
READS SQL DATA
BEGIN
  DECLARE v_hour INT DEFAULT 0;
  DECLARE v_total DECIMAL(14,2) DEFAULT 0.00;
  DECLARE v_night_start INT DEFAULT 15;
  DECLARE v_p_umum DECIMAL(12,0) DEFAULT 150000;
  DECLARE v_p_mhs DECIMAL(12,0) DEFAULT 100000;
  DECLARE v_p_kry DECIMAL(12,0) DEFAULT 120000;
  DECLARE v_p_umum_m DECIMAL(12,0) DEFAULT 200000;
  DECLARE v_p_mhs_m DECIMAL(12,0) DEFAULT 135000;
  DECLARE v_p_kry_m DECIMAL(12,0) DEFAULT 160000;
  DECLARE v_disc_active TINYINT(1) DEFAULT 0;
  DECLARE v_disc_pct INT DEFAULT 0;
  DECLARE v_disc_amt DECIMAL(12,0) DEFAULT 0;
  DECLARE v_promo_start DATE DEFAULT NULL;
  DECLARE v_promo_end DATE DEFAULT NULL;
  DECLARE v_promo_quota INT DEFAULT NULL;
  DECLARE v_promo_used INT DEFAULT 0;
  DECLARE v_rate DECIMAL(12,0) DEFAULT 150000;

  IF p_end_hour <= p_start_hour OR p_start_hour < 0 OR p_end_hour > 24 THEN
    RETURN -1.00;
  END IF;

  SELECT
    night_start_hour, price_umum, price_mahasiswa, price_karyawan,
    price_umum_malam, price_mahasiswa_malam, price_karyawan_malam,
    discount_active, discount_percent, discount_amount,
    promo_start_date, promo_end_date, promo_quota, promo_used
  INTO
    v_night_start, v_p_umum, v_p_mhs, v_p_kry,
    v_p_umum_m, v_p_mhs_m, v_p_kry_m,
    v_disc_active, v_disc_pct, v_disc_amt,
    v_promo_start, v_promo_end, v_promo_quota, v_promo_used
  FROM `fields`
  WHERE `id` = p_field_id AND `deleted_at` IS NULL
  LIMIT 1;

  SET v_hour = p_start_hour;
  WHILE v_hour < p_end_hour DO
    IF v_hour >= v_night_start THEN
      SET v_rate = CASE LOWER(p_tier)
        WHEN 'mahasiswa' THEN v_p_mhs_m
        WHEN 'karyawan' THEN v_p_kry_m
        ELSE v_p_umum_m
      END;
    ELSE
      SET v_rate = CASE LOWER(p_tier)
        WHEN 'mahasiswa' THEN v_p_mhs
        WHEN 'karyawan' THEN v_p_kry
        ELSE v_p_umum
      END;
    END IF;
    SET v_total = v_total + v_rate;
    SET v_hour = v_hour + 1;
  END WHILE;

  -- Terapkan promo aktif bila masih dalam periode dan kuota belum habis (Fitur 102)
  IF v_disc_active = 1
     AND (v_promo_start IS NULL OR CURDATE() >= v_promo_start)
     AND (v_promo_end IS NULL OR CURDATE() <= v_promo_end)
     AND (v_promo_quota IS NULL OR v_promo_used < v_promo_quota) THEN
    IF v_disc_pct > 0 THEN
      SET v_total = ROUND(v_total * (100 - v_disc_pct) / 100, 0);
    ELSEIF v_disc_amt > 0 THEN
      SET v_total = GREATEST(0, v_total - v_disc_amt);
    END IF;
  END IF;

  RETURN v_total;
END$$

-- ----------------------------------------------------------------------------
-- FUNCTION 2 (Fitur 70): Validasi Format Nomor Identitas (NPM, NIP, WA, Kode Booking)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS `fn_validasi_identitas`$$
CREATE FUNCTION `fn_validasi_identitas`(
  p_jenis VARCHAR(20),
  p_nilai VARCHAR(100)
) RETURNS TINYINT(1)
DETERMINISTIC
NO SQL
BEGIN
  DECLARE v_clean VARCHAR(100);
  SET v_clean = TRIM(COALESCE(p_nilai, ''));
  IF v_clean = '' THEN
    RETURN 0;
  END IF;

  IF LOWER(p_jenis) = 'npm' THEN
    RETURN IF(v_clean REGEXP '^[0-9]{8,12}$', 1, 0);
  ELSEIF LOWER(p_jenis) = 'nip' THEN
    RETURN IF(v_clean REGEXP '^[0-9]{10,18}$', 1, 0);
  ELSEIF LOWER(p_jenis) = 'whatsapp' THEN
    RETURN IF(v_clean REGEXP '^(08|628)[0-9]{8,12}$', 1, 0);
  ELSEIF LOWER(p_jenis) = 'booking_code' THEN
    RETURN IF(v_clean REGEXP '^POLI-[A-Z0-9-]{4,30}$', 1, 0);
  ELSE
    RETURN 0;
  END IF;
END$$

-- ----------------------------------------------------------------------------
-- PROCEDURE 1 (Fitur 64 & 65): Pembuatan Reservasi Atomik + OUT + SIGNAL + Idempotensi
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `sp_buat_reservasi_atomik`$$
CREATE PROCEDURE `sp_buat_reservasi_atomik`(
  IN  p_booking_id VARCHAR(36),
  IN  p_booking_code VARCHAR(50),
  IN  p_user_id VARCHAR(36),
  IN  p_field_id INT,
  IN  p_customer_name VARCHAR(150),
  IN  p_whatsapp VARCHAR(30),
  IN  p_tariff_tier VARCHAR(20),
  IN  p_booking_date DATE,
  IN  p_start_hour INT,
  IN  p_end_hour INT,
  IN  p_payment_type VARCHAR(20),
  IN  p_idempotency_key VARCHAR(100),
  IN  p_is_manual TINYINT(1),
  OUT p_status_code VARCHAR(40),
  OUT p_total_price DECIMAL(14,2),
  OUT p_out_booking_id VARCHAR(36)
)
sp_end_block: BEGIN
  DECLARE v_existing_id VARCHAR(36) DEFAULT NULL;
  DECLARE v_existing_total DECIMAL(14,2) DEFAULT 0.00;
  DECLARE v_conflict_cnt INT DEFAULT 0;
  DECLARE v_blocked_cnt INT DEFAULT 0;
  DECLARE v_period_locked INT DEFAULT 0;
  DECLARE v_period_code VARCHAR(20);
  DECLARE v_hour INT;
  DECLARE v_hours_count INT;
  DECLARE v_status_init VARCHAR(30);
  DECLARE v_paid_init DECIMAL(14,2) DEFAULT 0.00;
  DECLARE v_last_balance DECIMAL(14,2) DEFAULT 0.00;

  SET v_period_code = DATE_FORMAT(p_booking_date, '%Y-%m');
  SET v_hours_count = p_end_hour - p_start_hour;

  -- Validasi dasar menggunakan fn_validasi_identitas (Fitur 70)
  IF fn_validasi_identitas('whatsapp', p_whatsapp) = 0 THEN
    SET p_status_code = 'ERR_INVALID_WHATSAPP';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Format nomor WhatsApp tidak sah (gunakan 08xx atau 628xx).';
  END IF;

  IF v_hours_count < 1 OR v_hours_count > 3 THEN
    SET p_status_code = 'ERR_INVALID_DURATION';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Durasi reservasi harus antara 1 sampai 3 jam berurutan.';
  END IF;

  -- Cek penutupan periode (Fitur 44)
  SELECT COUNT(*) INTO v_period_locked
  FROM `financial_ledger`
  WHERE `entry_type` = 'period_close' AND `period_code` = v_period_code AND `is_period_locked` = 1;

  IF v_period_locked > 0 THEN
    SET p_status_code = 'ERR_PERIOD_CLOSED';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Periode pembukuan bulan tersebut sudah ditutup dan terkunci.';
  END IF;

  -- Cek Idempotensi (Fitur 41)
  IF p_idempotency_key IS NOT NULL AND TRIM(p_idempotency_key) <> '' THEN
    SELECT `id`, `total_price` INTO v_existing_id, v_existing_total
    FROM `bookings`
    WHERE `idempotency_key` = p_idempotency_key
    LIMIT 1;

    IF v_existing_id IS NOT NULL THEN
      SET p_status_code = 'OK_IDEMPOTENT_REPLAY';
      SET p_total_price = v_existing_total;
      SET p_out_booking_id = v_existing_id;
      LEAVE sp_end_block;
    END IF;
  END IF;

  START TRANSACTION;

  -- Kunci & cek bentrok slot secara atomik (SELECT ... FOR UPDATE - Fitur 40 & 77)
  SELECT COUNT(*) INTO v_conflict_cnt
  FROM `booking_slots`
  WHERE `field_id` = p_field_id
    AND `booking_date` = p_booking_date
    AND `hour` >= p_start_hour AND `hour` < p_end_hour
    AND `active_flag` = 1
  FOR UPDATE;

  IF v_conflict_cnt > 0 THEN
    ROLLBACK;
    SET p_status_code = 'ERR_SLOT_CONFLICT';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Satu atau lebih slot jam sudah terisi oleh pemesanan lain.';
  END IF;

  SELECT COUNT(*) INTO v_blocked_cnt
  FROM `blocked_slots`
  WHERE `field_id` = p_field_id
    AND `booking_date` = p_booking_date
    AND `hour` >= p_start_hour AND `hour` < p_end_hour
  FOR UPDATE;

  IF v_blocked_cnt > 0 THEN
    ROLLBACK;
    SET p_status_code = 'ERR_SLOT_BLOCKED';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Slot jam yang dipilih sedang diblokir oleh pengelola.';
  END IF;

  -- Hitung tarif resmi via Stored Function (Fitur 63)
  SET p_total_price = fn_hitung_tarif_booking(p_field_id, p_tariff_tier, p_start_hour, p_end_hour);
  IF p_total_price < 0 THEN
    ROLLBACK;
    SET p_status_code = 'ERR_TARIFF_CALC';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Gagal menghitung tarif lapangan untuk rentang jam tersebut.';
  END IF;

  IF p_is_manual = 1 THEN
    SET v_status_init = IF(p_payment_type = 'full_100', 'fully_paid', 'dp_paid_50');
    SET v_paid_init = IF(p_payment_type = 'full_100', p_total_price, ROUND(p_total_price * 0.5, 0));
  ELSE
    SET v_status_init = 'pending_hold';
    SET v_paid_init = 0.00;
  END IF;

  INSERT INTO `bookings` (
    `id`, `booking_code`, `user_id`, `created_by`, `field_id`, `customer_name`, `whatsapp`,
    `tariff_tier`, `price_per_hour`, `hours_count`, `booking_date`, `start_hour`, `end_hour`,
    `total_price`, `paid_amount`, `payment_status`, `status_code`, `payment_type`,
    `is_manual`, `hold_expires_at`, `due_at`, `period_code`, `idempotency_key`
  ) VALUES (
    p_booking_id, p_booking_code, p_user_id, p_user_id, p_field_id, p_customer_name, p_whatsapp,
    p_tariff_tier, ROUND(p_total_price / v_hours_count, 0), v_hours_count, p_booking_date, p_start_hour, p_end_hour,
    p_total_price, v_paid_init, v_status_init,
    CASE v_status_init
      WHEN 'fully_paid' THEN 'STATUS_FULLY_PAID'
      WHEN 'dp_paid_50' THEN 'STATUS_DP_PAID_50'
      ELSE 'STATUS_PENDING_HOLD'
    END,
    p_payment_type, p_is_manual,
    DATE_ADD(NOW(), INTERVAL 30 MINUTE),
    TIMESTAMP(p_booking_date, MAKETIME(p_start_hour, 0, 0)),
    v_period_code,
    NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '')
  );

  -- Insert rincian slot (1..3 jam)
  SET v_hour = p_start_hour;
  WHILE v_hour < p_end_hour DO
    INSERT INTO `booking_slots` (`booking_id`, `field_id`, `booking_date`, `hour`, `is_active`, `active_flag`, `status`)
    VALUES (p_booking_id, p_field_id, p_booking_date, v_hour, 1, 1, v_status_init);
    SET v_hour = v_hour + 1;
  END WHILE;

  -- Hapus lock_timers yang dipakai
  DELETE FROM `lock_timers`
  WHERE `field_id` = p_field_id
    AND `booking_date` = p_booking_date
    AND `hour` >= p_start_hour AND `hour` < p_end_hour;

  -- Jika Walk-In langsung bayar, catat mutasi kas di financial_ledger (Fitur 36)
  IF p_is_manual = 1 AND v_paid_init > 0 THEN
    SELECT COALESCE(`running_balance`, 0) INTO v_last_balance
    FROM `financial_ledger`
    WHERE `entry_type` IN ('mutation', 'reversal')
    ORDER BY `id` DESC LIMIT 1;

    INSERT INTO `financial_ledger` (
      `entry_type`, `booking_id`, `booking_code`, `period_code`, `payment_channel`,
      `tariff_tier`, `direction`, `amount`, `running_balance`, `hours_total`, `note`, `created_by`
    ) VALUES (
      'mutation', p_booking_id, p_booking_code, v_period_code, 'tunai',
      p_tariff_tier, 'credit', v_paid_init, v_last_balance + v_paid_init, v_hours_count,
      'Pembayaran pemesanan langsung (Walk-In)', p_user_id
    );
  END IF;

  COMMIT;
  SET p_status_code = 'OK_CREATED';
  SET p_out_booking_id = p_booking_id;
END sp_end_block$$

-- ----------------------------------------------------------------------------
-- PROCEDURE 2 (Fitur 37, 38, 39, 64, 65, 92): Verifikasi / Pembatalan + Mutasi Kas + SoD
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `sp_verifikasi_atau_batal_booking`$$
CREATE PROCEDURE `sp_verifikasi_atau_batal_booking`(
  IN  p_booking_id VARCHAR(36),
  IN  p_actor_id VARCHAR(36),
  IN  p_action VARCHAR(30), -- 'confirm_dp', 'confirm_full', 'cancel'
  IN  p_reason VARCHAR(255),
  OUT p_status_code VARCHAR(40),
  OUT p_new_status VARCHAR(30)
)
BEGIN
  DECLARE v_owner_id VARCHAR(36);
  DECLARE v_created_by VARCHAR(36);
  DECLARE v_cur_status VARCHAR(30);
  DECLARE v_booking_code VARCHAR(50);
  DECLARE v_period_code VARCHAR(20);
  DECLARE v_tier VARCHAR(20);
  DECLARE v_total DECIMAL(14,2);
  DECLARE v_paid DECIMAL(14,2);
  DECLARE v_hours INT;
  DECLARE v_target_paid DECIMAL(14,2);
  DECLARE v_delta DECIMAL(14,2);
  DECLARE v_last_balance DECIMAL(14,2) DEFAULT 0.00;
  DECLARE v_last_mut_id BIGINT DEFAULT NULL;
  DECLARE v_threshold DECIMAL(14,2) DEFAULT 500000.00;
  DECLARE v_period_locked INT DEFAULT 0;

  SELECT `user_id`, `created_by`, `payment_status`, `booking_code`, COALESCE(`period_code`, DATE_FORMAT(`booking_date`, '%Y-%m')),
         `tariff_tier`, `total_price`, `paid_amount`, `hours_count`
  INTO v_owner_id, v_created_by, v_cur_status, v_booking_code, v_period_code, v_tier, v_total, v_paid, v_hours
  FROM `bookings`
  WHERE `id` = p_booking_id AND `deleted_at` IS NULL
  FOR UPDATE;

  IF v_booking_code IS NULL THEN
    SET p_status_code = 'ERR_NOT_FOUND';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Data reservasi tidak ditemukan.';
  END IF;

  -- Cek tutup periode (Fitur 44)
  SELECT COUNT(*) INTO v_period_locked
  FROM `financial_ledger`
  WHERE `entry_type` = 'period_close' AND `period_code` = v_period_code AND `is_period_locked` = 1;

  IF v_period_locked > 0 THEN
    SET p_status_code = 'ERR_PERIOD_CLOSED';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Periode pembukuan sudah ditutup; transaksi tidak dapat diubah.';
  END IF;

  -- Pemisahan Tugas / Segregation of Duties (Fitur 38 & 92): pembuat dokumen tidak boleh menyetujui sendiri!
  IF p_action IN ('confirm_dp', 'confirm_full') AND (p_actor_id = v_owner_id OR p_actor_id = v_created_by) THEN
    SET p_status_code = 'ERR_SOD_SELF_APPROVAL';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Pelanggaran pemisahan tugas: pembuat reservasi tidak boleh menyetujui dokumennya sendiri.';
  END IF;

  -- Cek aturan transisi status terlarang (Fitur 37)
  IF v_cur_status = 'expired_cancelled' THEN
    SET p_status_code = 'ERR_INVALID_TRANSITION';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Reservasi yang sudah dibatalkan tidak dapat diubah atau dibatalkan ulang.';
  END IF;

  IF v_cur_status = 'fully_paid' AND p_action = 'confirm_dp' THEN
    SET p_status_code = 'ERR_INVALID_TRANSITION';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Reservasi yang sudah lunas tidak dapat diturunkan ke DP 50%.';
  END IF;

  SELECT CAST(COALESCE(`value`, '500000') AS DECIMAL(14,2)) INTO v_threshold
  FROM `settings` WHERE `key` = 'APPROVAL_HIGH_VALUE_THRESHOLD' LIMIT 1;

  START TRANSACTION;

  SELECT COALESCE(`running_balance`, 0) INTO v_last_balance
  FROM `financial_ledger`
  WHERE `entry_type` IN ('mutation', 'reversal')
  ORDER BY `id` DESC LIMIT 1;

  IF p_action = 'cancel' THEN
    UPDATE `bookings`
    SET `payment_status` = 'expired_cancelled',
        `status_code` = 'STATUS_EXPIRED_CANCELLED',
        `cancel_reason` = COALESCE(p_reason, 'Dibatalkan oleh pengelola'),
        `cancelled_by` = p_actor_id
    WHERE `id` = p_booking_id;

    UPDATE `booking_slots`
    SET `is_active` = 0, `active_flag` = NULL, `status` = 'expired_cancelled'
    WHERE `booking_id` = p_booking_id;

    -- Pembalikan mutasi saldo saat batal (Fitur 39)
    IF v_paid > 0 THEN
      SELECT `id` INTO v_last_mut_id
      FROM `financial_ledger`
      WHERE `booking_id` = p_booking_id AND `entry_type` = 'mutation'
      ORDER BY `id` DESC LIMIT 1;

      INSERT INTO `financial_ledger` (
        `entry_type`, `booking_id`, `booking_code`, `period_code`, `payment_channel`,
        `tariff_tier`, `direction`, `amount`, `running_balance`, `hours_total`,
        `reference_ledger_id`, `note`, `created_by`
      ) VALUES (
        'reversal', p_booking_id, v_booking_code, v_period_code, 'system',
        v_tier, 'debit', v_paid, GREATEST(0, v_last_balance - v_paid), 0,
        v_last_mut_id, CONCAT('Pembalikan saldo pembatalan: ', COALESCE(p_reason, '-')), p_actor_id
      );
    END IF;

    SET p_new_status = 'expired_cancelled';
    SET p_status_code = 'OK_CANCELLED';
  ELSE
    SET p_new_status = IF(p_action = 'confirm_dp', 'dp_paid_50', 'fully_paid');
    SET v_target_paid = IF(p_action = 'confirm_dp', ROUND(v_total * 0.5, 0), v_total);
    SET v_delta = GREATEST(0, v_target_paid - v_paid);

    UPDATE `bookings`
    SET `payment_status` = p_new_status,
        `status_code` = IF(p_new_status = 'fully_paid', 'STATUS_FULLY_PAID', 'STATUS_DP_PAID_50'),
        `paid_amount` = v_target_paid,
        `confirmed_by` = COALESCE(`confirmed_by`, p_actor_id),
        `confirmed_at` = COALESCE(`confirmed_at`, NOW()),
        `second_approved_by` = IF(v_total >= v_threshold AND `confirmed_by` IS NOT NULL AND `confirmed_by` <> p_actor_id, p_actor_id, `second_approved_by`),
        `second_approved_at` = IF(v_total >= v_threshold AND `confirmed_by` IS NOT NULL AND `confirmed_by` <> p_actor_id, NOW(), `second_approved_at`)
    WHERE `id` = p_booking_id;

    UPDATE `booking_slots`
    SET `status` = p_new_status
    WHERE `booking_id` = p_booking_id AND `is_active` = 1;

    IF v_delta > 0 THEN
      INSERT INTO `financial_ledger` (
        `entry_type`, `booking_id`, `booking_code`, `period_code`, `payment_channel`,
        `tariff_tier`, `direction`, `amount`, `running_balance`, `hours_total`, `note`, `created_by`
      ) VALUES (
        'mutation', p_booking_id, v_booking_code, v_period_code, 'qris',
        v_tier, 'credit', v_delta, v_last_balance + v_delta, v_hours,
        CONCAT('Verifikasi ', p_new_status), p_actor_id
      );
    END IF;

    SET p_status_code = IF(v_total >= v_threshold, 'OK_VERIFIED_HIGH_VALUE', 'OK_VERIFIED');
  END IF;

  -- Catat jejak keputusan persetujuan permanen (Fitur 62)
  INSERT INTO `activity_logs` (`actor_id`, `actor_role`, `log_category`, `action`, `entity_type`, `entity_id`, `old_values`, `new_values`, `detail`)
  VALUES (
    p_actor_id, 'admin', 'decision', CONCAT('SP_', UPPER(p_action)), 'booking', p_booking_id,
    JSON_OBJECT('payment_status', v_cur_status, 'paid_amount', v_paid),
    JSON_OBJECT('payment_status', p_new_status, 'reason', COALESCE(p_reason, '')),
    JSON_OBJECT('booking_code', v_booking_code, 'high_value', v_total >= v_threshold)
  );

  COMMIT;
END$$

-- ----------------------------------------------------------------------------
-- PROCEDURE 3 (Fitur 69 & 43): Prosedur Batch dengan KURSOR (Cek Keterlambatan / Kedaluwarsa)
-- Idempoten: aman dijalankan berkali-kali tanpa menggandakan catatan!
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `sp_proses_keterlambatan_cursor`$$
CREATE PROCEDURE `sp_proses_keterlambatan_cursor`(
  OUT p_processed_count INT
)
BEGIN
  DECLARE v_done INT DEFAULT 0;
  DECLARE v_id VARCHAR(36);
  DECLARE v_code VARCHAR(50);
  DECLARE v_due DATETIME;

  DECLARE cur_overdue CURSOR FOR
    SELECT `id`, `booking_code`, `hold_expires_at`
    FROM `bookings`
    WHERE `payment_status` = 'pending_hold'
      AND `hold_expires_at` IS NOT NULL
      AND `hold_expires_at` < NOW()
      AND `deleted_at` IS NULL;

  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = 1;

  SET p_processed_count = 0;

  OPEN cur_overdue;
  read_loop: LOOP
    FETCH cur_overdue INTO v_id, v_code, v_due;
    IF v_done = 1 THEN
      LEAVE read_loop;
    END IF;

    UPDATE `bookings`
    SET `payment_status` = 'expired_cancelled',
        `status_code` = 'STATUS_EXPIRED_CANCELLED',
        `cancel_reason` = 'Kedaluwarsa otomatis melewati tenggat bayar (batch kursor)'
    WHERE `id` = v_id AND `payment_status` = 'pending_hold';

    IF ROW_COUNT() > 0 THEN
      UPDATE `booking_slots`
      SET `is_active` = 0, `active_flag` = NULL, `status` = 'expired_cancelled'
      WHERE `booking_id` = v_id;

      INSERT INTO `activity_logs` (`actor_role`, `log_category`, `action`, `entity_type`, `entity_id`, `detail`)
      VALUES ('system', 'status_history', 'BATCH_CURSOR_EXPIRE', 'booking', v_id,
              JSON_OBJECT('booking_code', v_code, 'expired_at', v_due));

      SET p_processed_count = p_processed_count + 1;
    END IF;
  END LOOP;
  CLOSE cur_overdue;
END$$

-- ----------------------------------------------------------------------------
-- PROCEDURE 4 (Fitur 113 & 148): Prosedur Anonimisasi Data Pribadi Tanpa Merusak Laporan
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `sp_anonimisasi_user`$$
CREATE PROCEDURE `sp_anonimisasi_user`(
  IN  p_target_user_id VARCHAR(36),
  IN  p_actor_id VARCHAR(36),
  OUT p_status_code VARCHAR(40)
)
BEGIN
  DECLARE v_anon_tag VARCHAR(40);
  DECLARE v_exists INT DEFAULT 0;

  SELECT COUNT(*) INTO v_exists FROM `users` WHERE `id` = p_target_user_id;
  IF v_exists = 0 THEN
    SET p_status_code = 'ERR_USER_NOT_FOUND';
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Pengguna yang akan dianonimkan tidak ditemukan.';
  END IF;

  SET v_anon_tag = CONCAT('anon_', LEFT(SHA2(CONCAT(p_target_user_id, NOW()), 256), 12));

  START TRANSACTION;

  -- Acak/hapus seluruh PII pada users sambil menjaga ID & catatan laporan keuangan tetap utuh
  UPDATE `users`
  SET `full_name` = CONCAT('Pengguna Anonim ', RIGHT(v_anon_tag, 6)),
      `email` = CONCAT(v_anon_tag, '@anonymized.local'),
      `phone` = NULL,
      `identity_number` = NULL,
      `identity_card_path` = NULL,
      `encrypted_phone` = NULL,
      `encrypted_identity` = NULL,
      `is_active` = 0,
      `deactivated_reason` = 'Anonimisasi hak hapus data pribadi (Fitur 113/148)',
      `deactivated_by` = p_actor_id,
      `deactivated_at` = NOW(),
      `deleted_at` = NOW()
  WHERE `id` = p_target_user_id;

  -- Anonimkan nama & WA pada riwayat bookings tanpa mengubah nominal/jam laporan keuangan!
  UPDATE `bookings`
  SET `customer_name` = CONCAT('Anonim-', RIGHT(v_anon_tag, 6)),
      `whatsapp` = '0000000000',
      `identity_number` = NULL,
      `identity_card_path` = NULL
  WHERE `user_id` = p_target_user_id;

  UPDATE `booking_members`
  SET `member_name` = 'Anggota Anonim', `identity_number` = NULL
  WHERE `user_id` = p_target_user_id;

  -- Cabut seluruh sesi & token aktif
  DELETE FROM `enterprise_records`
  WHERE `user_id` = p_target_user_id AND `domain` IN ('session', 'external_identity', 'api_key');

  INSERT INTO `activity_logs` (`actor_id`, `actor_role`, `log_category`, `action`, `entity_type`, `entity_id`, `detail`)
  VALUES (p_actor_id, 'superadmin', 'decision', 'USER_ANONYMIZED', 'user', p_target_user_id,
          JSON_OBJECT('anon_tag', v_anon_tag, 'financial_reports_preserved', TRUE));

  COMMIT;
  SET p_status_code = 'OK_ANONYMIZED';
END$$

DELIMITER ;
