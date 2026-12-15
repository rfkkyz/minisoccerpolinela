-- ============================================================================
-- MIGRATION 003: Data Acuan (Fitur 29), Hierarki Unit Polinela (Fitur 94),
-- Peran Bertingkat & Izin Dinamis (Fitur 13, 14, 17), serta Aturan Persetujuan (Fitur 38)
-- ============================================================================

-- 1. Tabel Acuan Status, Kategori, Metode Bayar, dan Pengaturan Global pada `settings`
INSERT INTO `settings` (`key`, `value`, `ref_group`, `parent_key`, `label`, `is_active`, `updated_at`) VALUES
  ('STATUS_PENDING_HOLD', 'pending_hold', 'booking_status', NULL, 'Menunggu Verifikasi / Hold', 1, NOW()),
  ('STATUS_DP_PAID_50', 'dp_paid_50', 'booking_status', NULL, 'Terkonfirmasi DP 50%', 1, NOW()),
  ('STATUS_FULLY_PAID', 'fully_paid', 'booking_status', NULL, 'Lunas 100%', 1, NOW()),
  ('STATUS_EXPIRED_CANCELLED', 'expired_cancelled', 'booking_status', NULL, 'Batal / Kedaluwarsa', 1, NOW()),
  ('TIER_UMUM', 'umum', 'tariff_tier', NULL, 'Masyarakat Umum', 1, NOW()),
  ('TIER_MAHASISWA', 'mahasiswa', 'tariff_tier', NULL, 'Mahasiswa Polinela', 1, NOW()),
  ('TIER_KARYAWAN', 'karyawan', 'tariff_tier', NULL, 'Karyawan / Dosen Polinela', 1, NOW()),
  ('PAY_QRIS', 'qris', 'payment_method', NULL, 'QRIS Resmi Polinela', 1, NOW()),
  ('PAY_TUNAI', 'tunai', 'payment_method', NULL, 'Tunai di Lapangan', 1, NOW()),
  ('APPROVAL_HIGH_VALUE_THRESHOLD', '500000', 'approval_rule', NULL, 'Batas Nominal Wajib Persetujuan 2 Tingkat (Rp)', 1, NOW()),
  ('AI_DAILY_QUOTA_USER', '20', 'ai_quota', NULL, 'Kuota Harian AI per Pengguna Sivitas', 1, NOW()),
  ('AI_DAILY_QUOTA_ADMIN', '100', 'ai_quota', NULL, 'Kuota Harian AI per Admin/Super Admin', 1, NOW()),
  ('UPLOAD_QUOTA_BYTES_USER', '26214400', 'file_quota', NULL, 'Kuota Unggah Berkas per Pengguna (25 MB)', 1, NOW()),
  -- Hierarki Unit Polinela untuk CTE Rekursif (Fitur 94)
  ('UNIT-POLINELA', 'Politeknik Negeri Lampung', 'campus_unit', NULL, 'Politeknik Negeri Lampung', 1, NOW()),
  ('UNIT-JTI', 'Jurusan Teknologi Informasi', 'campus_unit', 'UNIT-POLINELA', 'Jurusan Teknologi Informasi', 1, NOW()),
  ('UNIT-JEB', 'Jurusan Ekonomi dan Bisnis', 'campus_unit', 'UNIT-POLINELA', 'Jurusan Ekonomi dan Bisnis', 1, NOW()),
  ('UNIT-MI', 'D3 Manajemen Informatika', 'campus_unit', 'UNIT-JTI', 'Program Studi D3 Manajemen Informatika', 1, NOW()),
  ('UNIT-TRPL', 'D4 Teknologi Rekayasa Perangkat Lunak', 'campus_unit', 'UNIT-JTI', 'Program Studi D4 TRPL', 1, NOW()),
  ('UNIT-TRIK', 'D4 Teknologi Rekayasa Internet', 'campus_unit', 'UNIT-JTI', 'Program Studi D4 TRIK', 1, NOW()),
  ('UNIT-UKM-BOLA', 'UKM Sepak Bola Polinela', 'campus_unit', 'UNIT-POLINELA', 'Unit Kegiatan Mahasiswa Olahraga', 1, NOW())
ON DUPLICATE KEY UPDATE
  `value` = VALUES(`value`),
  `ref_group` = VALUES(`ref_group`),
  `parent_key` = VALUES(`parent_key`),
  `label` = VALUES(`label`),
  `updated_at` = NOW();

-- 2. Peran Bertingkat (Role Hierarchy: guest -> user -> admin -> superadmin) - Fitur 13 & 17
INSERT INTO `rbac_access` (`id`, `record_type`, `code`, `parent_code`, `name`, `description`, `status`) VALUES
  ('role-guest', 'role', 'guest', NULL, 'Pengunjung (Tamu)', 'Masyarakat umum tanpa login', 'active'),
  ('role-user', 'role', 'user', 'guest', 'Penyewa Sivitas Polinela', 'Mewarisi hak pengunjung + booking subsidi & profil', 'active'),
  ('role-admin', 'role', 'admin', 'user', 'Admin Pengelola Lapangan', 'Mewarisi hak dasar + verifikasi, walk-in, scan QR, jadwal', 'active'),
  ('role-superadmin', 'role', 'superadmin', 'admin', 'Super Admin Pimpinan Unit', 'Mewarisi seluruh hak Admin + laporan, audit, staf, pengaturan', 'active')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `parent_code` = VALUES(`parent_code`);

-- 3. Daftar Izin Atomik (Permissions sebagai Data) - Fitur 13
INSERT INTO `rbac_access` (`id`, `record_type`, `code`, `name`, `description`, `status`) VALUES
  ('perm-public-read', 'permission', 'public.read', 'Lihat Info & Jadwal', 'Melihat profil lapangan, 6 tarif, berita, dan 18 slot jadwal', 'active'),
  ('perm-booking-create', 'permission', 'booking.create', 'Buat Reservasi', 'Membuat reservasi dan mengunggah bukti pembayaran QRIS', 'active'),
  ('perm-booking-own', 'permission', 'booking.read_own', 'Lihat Pesanan Sendiri', 'Melihat, membatalkan, dan mengunduh struk pesanan sendiri', 'active'),
  ('perm-booking-verify', 'permission', 'booking.verify', 'Verifikasi Pembayaran', 'Menyetujui DP/Lunas, menolak bukti, reschedule, ubah tarif, batal', 'active'),
  ('perm-booking-walkin', 'permission', 'booking.walkin', 'Catat Walk-In', 'Mencatat pemesanan datang langsung ke pembukuan', 'active'),
  ('perm-booking-scan', 'permission', 'booking.scan', 'Scan QR & Check-In', 'Memindai QR struk, check-in, dan pelunasan sisa 50%', 'active'),
  ('perm-schedule-manage', 'permission', 'schedule.manage', 'Kelola Jadwal & Tarif', 'Memblokir slot, mengubah 6 tarif, diskon promo, dan QRIS', 'active'),
  ('perm-content-manage', 'permission', 'content.manage', 'Kelola Berita & Galeri', 'Membuat, menyunting, menghapus berita dan foto galeri', 'active'),
  ('perm-report-view', 'permission', 'report.view', 'Laporan & Analitik', 'Mengakses laporan keuangan, pivot, window function, dan CSV', 'active'),
  ('perm-audit-view', 'permission', 'audit.view', 'Audit & Keamanan', 'Menelusuri audit nilai lama/baru, verifikasi hash chain, error log', 'active'),
  ('perm-rbac-manage', 'permission', 'rbac.manage', 'Kelola Peran & Izin', 'Mengelola peran, hak sementara, persetujuan hak, dan tinjauan', 'active'),
  ('perm-period-close', 'permission', 'period.close', 'Tutup Periode Buku', 'Mengunci dan membuka kembali periode pembukuan bulanan', 'active'),
  ('perm-ai-use', 'permission', 'ai.use', 'Gunakan Asisten AI', 'Menggunakan asisten tanya jawab AI berkuota dan berbatas hak', 'active'),
  ('perm-ai-admin', 'permission', 'ai.admin', 'Kelola & Evaluasi AI', 'Menyetujui aksi AI, koreksi label, ringkasan, dan evaluasi 20 soal', 'active')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

-- 4. Pemetaan Peran -> Izin (Role Permissions) - Pewarisan via parent_code tidak perlu duplikasi!
INSERT INTO `rbac_access` (`id`, `record_type`, `code`, `role_code`, `permission_code`, `status`) VALUES
  ('rp-guest-1', 'role_permission', 'guest:public.read', 'guest', 'public.read', 'active'),
  ('rp-guest-2', 'role_permission', 'guest:booking.create', 'guest', 'booking.create', 'active'),
  ('rp-user-1', 'role_permission', 'user:booking.read_own', 'user', 'booking.read_own', 'active'),
  ('rp-user-2', 'role_permission', 'user:ai.use', 'user', 'ai.use', 'active'),
  ('rp-admin-1', 'role_permission', 'admin:booking.verify', 'admin', 'booking.verify', 'active'),
  ('rp-admin-2', 'role_permission', 'admin:booking.walkin', 'admin', 'booking.walkin', 'active'),
  ('rp-admin-3', 'role_permission', 'admin:booking.scan', 'admin', 'booking.scan', 'active'),
  ('rp-admin-4', 'role_permission', 'admin:schedule.manage', 'admin', 'schedule.manage', 'active'),
  ('rp-admin-5', 'role_permission', 'admin:content.manage', 'admin', 'content.manage', 'active'),
  ('rp-super-1', 'role_permission', 'superadmin:report.view', 'superadmin', 'report.view', 'active'),
  ('rp-super-2', 'role_permission', 'superadmin:audit.view', 'superadmin', 'audit.view', 'active'),
  ('rp-super-3', 'role_permission', 'superadmin:rbac.manage', 'superadmin', 'rbac.manage', 'active'),
  ('rp-super-4', 'role_permission', 'superadmin:period.close', 'superadmin', 'period.close', 'active'),
  ('rp-super-5', 'role_permission', 'superadmin:ai.admin', 'superadmin', 'ai.admin', 'active')
ON DUPLICATE KEY UPDATE `status` = 'active';
