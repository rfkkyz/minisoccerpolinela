-- ============================================================================
-- MIGRATION 001: Skema Dasar 12 Tabel Aktif Mini Soccer Polinela (MariaDB)
-- Dapat dijalankan dari basis data kosong secara idempoten (IF NOT EXISTS).
-- Setiap Foreign Key dilengkapi alasan aturan ON DELETE / ON UPDATE (Fitur 26)
-- serta aturan penjaga data CHECK / UNIQUE / DEFAULT / NOT NULL (Fitur 27).
-- ============================================================================

CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(36) NOT NULL,
  `full_name` VARCHAR(150) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `phone` VARCHAR(30) NULL DEFAULT NULL,
  `password` VARCHAR(255) NOT NULL,
  `role` ENUM('user', 'admin', 'superadmin') NOT NULL DEFAULT 'user',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `must_change_password` TINYINT(1) NOT NULL DEFAULT 0,
  `category` ENUM('umum', 'mahasiswa', 'karyawan') NOT NULL DEFAULT 'umum',
  `identity_number` VARCHAR(50) NULL DEFAULT NULL,
  `identity_card_path` VARCHAR(255) NULL DEFAULT NULL,
  `identity_status` ENUM('none', 'pending', 'verified', 'rejected') NOT NULL DEFAULT 'none',
  `identity_verified_at` DATETIME NULL DEFAULT NULL,
  `last_login_at` DATETIME NULL DEFAULT NULL,
  `created_by` VARCHAR(36) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_phone` (`phone`),
  CONSTRAINT `chk_users_name_not_blank` CHECK (CHAR_LENGTH(TRIM(`full_name`)) >= 2)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fields` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `nama` VARCHAR(100) NULL DEFAULT NULL,
  `name` VARCHAR(150) NULL DEFAULT NULL,
  `jenis_rumput` VARCHAR(100) NULL DEFAULT NULL,
  `price_umum` DECIMAL(12,0) NOT NULL DEFAULT 150000,
  `price_mahasiswa` DECIMAL(12,0) NOT NULL DEFAULT 100000,
  `price_karyawan` DECIMAL(12,0) NOT NULL DEFAULT 120000,
  `price_umum_malam` DECIMAL(12,0) NOT NULL DEFAULT 200000,
  `price_mahasiswa_malam` DECIMAL(12,0) NOT NULL DEFAULT 135000,
  `price_karyawan_malam` DECIMAL(12,0) NOT NULL DEFAULT 160000,
  `day_start_hour` INT NOT NULL DEFAULT 6,
  `night_start_hour` INT NOT NULL DEFAULT 15,
  `close_hour` INT NOT NULL DEFAULT 24,
  `qris_image_path` VARCHAR(255) NULL DEFAULT NULL,
  `admin_whatsapp` VARCHAR(30) NULL DEFAULT '6285832303702',
  `discount_active` TINYINT(1) NOT NULL DEFAULT 0,
  `discount_percent` INT NOT NULL DEFAULT 0,
  `discount_amount` DECIMAL(12,0) NOT NULL DEFAULT 0,
  `discount_label` VARCHAR(100) NULL DEFAULT NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_fields_prices_positive` CHECK (
    `price_umum` > 0 AND `price_mahasiswa` > 0 AND `price_karyawan` > 0
    AND `price_umum_malam` > 0 AND `price_mahasiswa_malam` > 0 AND `price_karyawan_malam` > 0
  ),
  CONSTRAINT `chk_fields_hours_valid` CHECK (`day_start_hour` < `night_start_hour` AND `night_start_hour` < `close_hour`),
  CONSTRAINT `chk_fields_discount_range` CHECK (`discount_percent` >= 0 AND `discount_percent` <= 100 AND `discount_amount` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bookings` (
  `id` VARCHAR(36) NOT NULL,
  `booking_code` VARCHAR(50) NOT NULL,
  `user_id` VARCHAR(36) NULL DEFAULT NULL,
  `field_id` INT NOT NULL,
  `customer_name` VARCHAR(150) NOT NULL,
  `whatsapp` VARCHAR(30) NOT NULL,
  `tariff_tier` ENUM('umum', 'mahasiswa', 'karyawan') NOT NULL DEFAULT 'umum',
  `price_per_hour` DECIMAL(12,0) NOT NULL DEFAULT 150000,
  `hours_count` INT NOT NULL DEFAULT 1,
  `identity_number` VARCHAR(50) NULL DEFAULT NULL,
  `identity_card_path` VARCHAR(255) NULL DEFAULT NULL,
  `booking_date` DATE NOT NULL,
  `start_hour` INT NOT NULL DEFAULT 8,
  `end_hour` INT NOT NULL DEFAULT 9,
  `total_price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `paid_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `payment_status` ENUM('pending_hold', 'dp_paid_50', 'fully_paid', 'expired_cancelled') NOT NULL DEFAULT 'pending_hold',
  `payment_type` ENUM('dp_50', 'full_100') NOT NULL DEFAULT 'dp_50',
  `proof_of_payment` VARCHAR(255) NULL DEFAULT NULL,
  `is_manual` TINYINT(1) NOT NULL DEFAULT 0,
  `hold_expires_at` DATETIME NULL DEFAULT NULL,
  `cancel_reason` TEXT NULL DEFAULT NULL,
  `cancelled_by` VARCHAR(36) NULL DEFAULT NULL,
  `confirmed_by` VARCHAR(36) NULL DEFAULT NULL,
  `confirmed_at` DATETIME NULL DEFAULT NULL,
  `is_checked_in` TINYINT(1) NOT NULL DEFAULT 0,
  `checked_in_at` DATETIME NULL DEFAULT NULL,
  `checked_in_by` VARCHAR(36) NULL DEFAULT NULL,
  `settlement_method` VARCHAR(30) NULL DEFAULT NULL,
  `settled_by` VARCHAR(36) NULL DEFAULT NULL,
  `settled_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bookings_code` (`booking_code`),
  KEY `idx_bookings_date_status` (`booking_date`, `payment_status`),
  KEY `idx_bookings_user` (`user_id`),
  -- FK user_id: ON DELETE SET NULL agar riwayat pembukuan keuangan tetap utuh walau akun dianonimkan/dihapus.
  CONSTRAINT `fk_bookings_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  -- FK field_id: ON DELETE RESTRICT agar lapangan yang sudah punya transaksi tidak dapat terhapus sembarangan.
  CONSTRAINT `fk_bookings_field` FOREIGN KEY (`field_id`) REFERENCES `fields` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_bookings_amounts` CHECK (`total_price` >= 0 AND `paid_amount` >= 0 AND `hours_count` BETWEEN 1 AND 6),
  CONSTRAINT `chk_bookings_hours` CHECK (`end_hour` > `start_hour`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `booking_slots` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `booking_id` VARCHAR(36) NOT NULL,
  `field_id` INT NOT NULL,
  `booking_date` DATE NOT NULL,
  `hour` INT NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `active_flag` INT NULL DEFAULT 1,
  `status` ENUM('pending_hold', 'dp_paid_50', 'fully_paid', 'expired_cancelled') NOT NULL DEFAULT 'pending_hold',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_active_slot_per_hour` (`field_id`, `booking_date`, `hour`, `active_flag`),
  KEY `idx_bs_booking` (`booking_id`),
  -- FK booking_id: ON DELETE CASCADE (relasi komposisi: slot merupakan bagian tak terpisahkan dari booking).
  CONSTRAINT `fk_bs_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_bs_field` FOREIGN KEY (`field_id`) REFERENCES `fields` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_bs_hour` CHECK (`hour` BETWEEN 0 AND 23)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `booking_members` (
  `id` VARCHAR(36) NOT NULL,
  `booking_id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(36) NULL DEFAULT NULL,
  `member_name` VARCHAR(150) NULL DEFAULT NULL,
  `identity_number` VARCHAR(60) NULL DEFAULT NULL,
  `role_in_team` ENUM('leader', 'member') NOT NULL DEFAULT 'member',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_bm_booking` (`booking_id`),
  CONSTRAINT `fk_bm_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_bm_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lock_timers` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `field_id` INT NOT NULL,
  `booking_date` DATE NOT NULL,
  `hour` INT NOT NULL,
  `user_id` VARCHAR(36) NULL DEFAULT NULL,
  `locked_by_session` VARCHAR(100) NULL DEFAULT NULL,
  `expires_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_lock_lookup` (`field_id`, `booking_date`, `hour`, `expires_at`),
  CONSTRAINT `fk_lt_field` FOREIGN KEY (`field_id`) REFERENCES `fields` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_lt_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `blocked_slots` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `field_id` INT NOT NULL,
  `booking_date` DATE NOT NULL,
  `hour` INT NOT NULL,
  `reason` VARCHAR(255) NOT NULL,
  `created_by` VARCHAR(36) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_blocked_slot` (`field_id`, `booking_date`, `hour`),
  CONSTRAINT `fk_blk_field` FOREIGN KEY (`field_id`) REFERENCES `fields` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_blk_user` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `email_verifications` (
  `id` VARCHAR(36) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `purpose` VARCHAR(40) NOT NULL DEFAULT 'register',
  `code_hash` VARCHAR(128) NOT NULL,
  `attempts` INT NOT NULL DEFAULT 0,
  `expires_at` DATETIME NOT NULL,
  `verified_at` DATETIME NULL DEFAULT NULL,
  `consumed_at` DATETIME NULL DEFAULT NULL,
  `ip_address` VARCHAR(64) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ev_email_purpose` (`email`, `purpose`),
  KEY `idx_ev_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `news` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `content` TEXT NOT NULL,
  `type` ENUM('berita', 'kegiatan', 'promo') NOT NULL DEFAULT 'berita',
  `is_published` TINYINT(1) NOT NULL DEFAULT 1,
  `event_date` DATE NULL DEFAULT NULL,
  `image_path` VARCHAR(255) NULL DEFAULT NULL,
  `created_by` VARCHAR(36) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  FULLTEXT KEY `ft_news_search` (`title`, `content`),
  CONSTRAINT `fk_news_author` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `gallery_images` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `news_id` INT NOT NULL,
  `image_path` VARCHAR(255) NOT NULL,
  `caption` VARCHAR(255) NULL DEFAULT NULL,
  `is_cover` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_gallery_news` (`news_id`),
  CONSTRAINT `fk_gallery_news` FOREIGN KEY (`news_id`) REFERENCES `news` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `activity_logs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `actor_id` VARCHAR(36) NULL DEFAULT NULL,
  `actor_role` ENUM('user', 'admin', 'superadmin', 'system') NOT NULL DEFAULT 'user',
  `action` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(50) NULL DEFAULT NULL,
  `entity_id` VARCHAR(100) NULL DEFAULT NULL,
  `detail` JSON NULL DEFAULT NULL,
  `ip_address` VARCHAR(45) NULL DEFAULT NULL,
  `user_agent` VARCHAR(255) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_act_actor_created` (`actor_id`, `created_at`),
  KEY `idx_act_entity` (`entity_type`, `entity_id`),
  CONSTRAINT `fk_act_actor` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `key` VARCHAR(50) NOT NULL,
  `value` TEXT NOT NULL,
  `updated_by` VARCHAR(36) NULL DEFAULT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`key`),
  CONSTRAINT `fk_settings_user` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
