-- ============================================================================
-- MIGRATION 002: Perluasan Kolom Enterprise Non-Breaking + 3 Tabel Baru
-- Total Tabel Aktif Basis Data = TEPAT 15 TABEL (12 Inti + 3 Enterprise):
--   13. rbac_access        : Peran bertingkat, izin atomik, hak sementara, maker-checker
--   14. financial_ledger   : Mutasi kas/saldo, pembalikan batal, tutup periode, rekap harian
--   15. enterprise_records : Sesi/perangkat/riwayat login/OAuth/API Key, log AI & kuota,
--                            outbox surel, webhook, background jobs, notifikasi, cache cuaca
-- ============================================================================

-- 1. Perluasan kolom pada `users` (Lockout 5x, 2FA, Soft Delete, Privasi, Enkripsi AES, Unit Kampus)
ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `failed_login_attempts` INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS `locked_until` DATETIME NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `two_factor_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS `deactivated_reason` VARCHAR(255) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `deactivated_by` VARCHAR(36) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `deactivated_at` DATETIME NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `unit_code` VARCHAR(50) NULL DEFAULT 'UNIT-POLINELA',
  ADD COLUMN IF NOT EXISTS `consent_version` VARCHAR(20) NULL DEFAULT 'v1.0',
  ADD COLUMN IF NOT EXISTS `consent_at` DATETIME NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `encrypted_phone` TEXT NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `encrypted_identity` TEXT NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `notification_prefs` JSON NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `deleted_at` DATETIME NULL DEFAULT NULL;

-- 2. Perluasan kolom pada `fields` (Soft Delete, Riwayat Versi, Promo Berperiode & Berkuota)
ALTER TABLE `fields`
  ADD COLUMN IF NOT EXISTS `nama` VARCHAR(100) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `name` VARCHAR(150) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `version_no` INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS `version_history` JSON NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `promo_start_date` DATE NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `promo_end_date` DATE NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `promo_quota` INT NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `promo_used` INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS `deleted_at` DATETIME NULL DEFAULT NULL;

-- 3. Perluasan kolom pada `bookings` (Idempotensi, Tenggat, Tutup Periode, Persetujuan Bertingkat, Soft Delete)
ALTER TABLE `bookings`
  ADD COLUMN IF NOT EXISTS `idempotency_key` VARCHAR(100) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `status_code` VARCHAR(50) NOT NULL DEFAULT 'STATUS_PENDING_HOLD',
  ADD COLUMN IF NOT EXISTS `period_code` VARCHAR(20) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `due_at` DATETIME NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `created_by` VARCHAR(36) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `second_approved_by` VARCHAR(36) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `second_approved_at` DATETIME NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `webhook_signature_verified` TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS `deleted_at` DATETIME NULL DEFAULT NULL;

-- Indeks unik idempotensi (mencegah pengiriman ganda - Fitur 41)
CREATE UNIQUE INDEX IF NOT EXISTS `uq_bookings_idempotency` ON `bookings` (`idempotency_key`);
CREATE INDEX IF NOT EXISTS `idx_bookings_period` ON `bookings` (`period_code`, `payment_status`);
CREATE INDEX IF NOT EXISTS `idx_bookings_due` ON `bookings` (`due_at`, `payment_status`);

-- 4. Perluasan kolom pada `activity_logs` (Audit Nilai Lama/Baru, Hash Chain SHA-256, Error Log, Komentar)
ALTER TABLE `activity_logs`
  ADD COLUMN IF NOT EXISTS `log_category` ENUM('activity', 'audit_change', 'status_history', 'decision', 'error', 'security_alert', 'comment') NOT NULL DEFAULT 'activity',
  ADD COLUMN IF NOT EXISTS `severity` ENUM('info', 'warn', 'error', 'critical') NOT NULL DEFAULT 'info',
  ADD COLUMN IF NOT EXISTS `old_values` JSON NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `new_values` JSON NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `prev_hash` CHAR(64) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `row_hash` CHAR(64) NULL DEFAULT NULL;

CREATE INDEX IF NOT EXISTS `idx_act_cat_created` ON `activity_logs` (`log_category`, `created_at`);
CREATE INDEX IF NOT EXISTS `idx_act_severity` ON `activity_logs` (`severity`, `created_at`);

-- 5. Perluasan kolom pada `settings` (Tabel Acuan & Hierarki Unit Polinela CTE Rekursif - Fitur 29 & 94)
ALTER TABLE `settings`
  ADD COLUMN IF NOT EXISTS `ref_group` VARCHAR(40) NOT NULL DEFAULT 'config',
  ADD COLUMN IF NOT EXISTS `parent_key` VARCHAR(50) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `label` VARCHAR(150) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `is_active` TINYINT(1) NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS `idx_settings_group_parent` ON `settings` (`ref_group`, `parent_key`);

-- 6. Perluasan kolom pada `news` & `gallery_images` (Soft Delete, Versi Berkas & Kuota - Fitur 31 & 155)
ALTER TABLE `news`
  ADD COLUMN IF NOT EXISTS `deleted_at` DATETIME NULL DEFAULT NULL;

ALTER TABLE `gallery_images`
  ADD COLUMN IF NOT EXISTS `version_no` INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS `file_size_bytes` BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS `uploaded_by` VARCHAR(36) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `deleted_at` DATETIME NULL DEFAULT NULL;

-- ============================================================================
-- TABEL 13: rbac_access (Peran Bertingkat, Izin, Penetapan, Hak Sementara, Maker-Checker)
-- ============================================================================
CREATE TABLE IF NOT EXISTS `rbac_access` (
  `id` VARCHAR(36) NOT NULL,
  `record_type` ENUM('role', 'permission', 'role_permission', 'user_role', 'temp_grant', 'approval_request', 'access_review') NOT NULL,
  `code` VARCHAR(80) NOT NULL,
  `parent_code` VARCHAR(80) NULL DEFAULT NULL COMMENT 'Self-hierarchy untuk pewarisan peran (CTE rekursif)',
  `name` VARCHAR(150) NULL DEFAULT NULL,
  `description` VARCHAR(255) NULL DEFAULT NULL,
  `target_user_id` VARCHAR(36) NULL DEFAULT NULL,
  `role_code` VARCHAR(80) NULL DEFAULT NULL,
  `permission_code` VARCHAR(80) NULL DEFAULT NULL,
  `status` ENUM('active', 'pending', 'approved', 'rejected', 'revoked', 'expired') NOT NULL DEFAULT 'active',
  `expires_at` DATETIME NULL DEFAULT NULL COMMENT 'Masa berlaku hak sementara (Fitur 21)',
  `requested_by` VARCHAR(36) NULL DEFAULT NULL COMMENT 'Pengaju perubahan hak (Fitur 22)',
  `approved_by` VARCHAR(36) NULL DEFAULT NULL COMMENT 'Penyetuju orang kedua, tidak boleh sama dengan pengaju',
  `reviewed_at` DATETIME NULL DEFAULT NULL COMMENT 'Waktu tinjauan hak akses berkala (Fitur 91)',
  `reason` VARCHAR(255) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_rbac_type_code` (`record_type`, `code`),
  KEY `idx_rbac_user_status` (`target_user_id`, `status`, `expires_at`),
  KEY `idx_rbac_parent` (`parent_code`),
  CONSTRAINT `fk_rbac_target_user` FOREIGN KEY (`target_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_rbac_requested_by` FOREIGN KEY (`requested_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_rbac_approved_by` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABEL 14: financial_ledger (Mutasi Kas, Pembalikan Batal, Tutup Periode, Rekap Harian)
-- ============================================================================
CREATE TABLE IF NOT EXISTS `financial_ledger` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `entry_type` ENUM('mutation', 'reversal', 'daily_summary', 'period_close') NOT NULL DEFAULT 'mutation',
  `booking_id` VARCHAR(36) NULL DEFAULT NULL,
  `booking_code` VARCHAR(50) NULL DEFAULT NULL,
  `period_code` VARCHAR(20) NOT NULL COMMENT 'Format YYYY-MM atau YYYY-MM-DD',
  `payment_channel` ENUM('qris', 'tunai', 'webhook_sim', 'system') NOT NULL DEFAULT 'qris',
  `tariff_tier` ENUM('umum', 'mahasiswa', 'karyawan', 'all') NOT NULL DEFAULT 'umum',
  `direction` ENUM('credit', 'debit', 'summary') NOT NULL DEFAULT 'credit',
  `amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `running_balance` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `hours_total` INT NOT NULL DEFAULT 0,
  `tx_count` INT NOT NULL DEFAULT 1,
  `is_period_locked` TINYINT(1) NOT NULL DEFAULT 0,
  `reference_ledger_id` BIGINT NULL DEFAULT NULL COMMENT 'Rujukan baris mutasi yang dibalik saat pembatalan',
  `note` VARCHAR(255) NULL DEFAULT NULL,
  `created_by` VARCHAR(36) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ledger_reversal_once` (`entry_type`, `reference_ledger_id`),
  KEY `idx_ledger_period_type` (`period_code`, `entry_type`),
  KEY `idx_ledger_booking` (`booking_id`),
  CONSTRAINT `fk_ledger_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ledger_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_ledger_amount_nonneg` CHECK (`amount` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABEL 15: enterprise_records (Sesi/OAuth/API Key, AI Logs/Kuota, Outbox/Webhook/Jobs, Notif/Cache)
-- ============================================================================
CREATE TABLE IF NOT EXISTS `enterprise_records` (
  `id` VARCHAR(36) NOT NULL,
  `domain` ENUM(
    'session', 'login_history', 'external_identity', 'api_key',
    'ai_log', 'ai_summary', 'ai_label', 'ai_approval', 'ai_eval',
    'email_outbox', 'webhook_out', 'bg_job', 'public_cache',
    'notification', 'saved_filter', 'privacy_request'
  ) NOT NULL,
  `user_id` VARCHAR(36) NULL DEFAULT NULL,
  `ref_key` VARCHAR(191) NULL DEFAULT NULL COMMENT 'Hash token / provider:sub / kunci cache / kunci unik',
  `title` VARCHAR(255) NULL DEFAULT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'active',
  `payload` JSON NULL DEFAULT NULL,
  `numeric_metric` DECIMAL(14,4) NOT NULL DEFAULT 0,
  `retry_count` INT NOT NULL DEFAULT 0,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `is_trusted` TINYINT(1) NOT NULL DEFAULT 0,
  `ip_address` VARCHAR(64) NULL DEFAULT NULL,
  `device_info` VARCHAR(255) NULL DEFAULT NULL,
  `expires_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ent_domain_ref` (`domain`, `ref_key`),
  KEY `idx_ent_domain_user_status` (`domain`, `user_id`, `status`),
  KEY `idx_ent_expires` (`expires_at`),
  CONSTRAINT `fk_ent_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
