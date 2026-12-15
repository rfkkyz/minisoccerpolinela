-- ============================================================================
-- MIGRATION 008: Akun Basis Data Berlapis Hak Minimum (GRANT / REVOKE)
-- Memenuhi Fitur 19 (Minimal 2 akun DB berbeda), Fitur 58 (Log tak terubah:
-- akun aplikasi hanya boleh INSERT/SELECT pada `activity_logs`), & Fitur 111
-- (Akun read-only/AI hanya boleh membaca SQL VIEW, dilarang membaca tabel dasar!).
-- ============================================================================

-- 1. Akun Aplikasi Utama (`polisoccer_app`):
--    Boleh CRUD tabel operasional & EXECUTE procedure, TETAPI pada `activity_logs`
--    HANYA boleh SELECT dan INSERT (UPDATE/DELETE DITOLAK MariaDB - Fitur 58!)
CREATE USER IF NOT EXISTS 'polisoccer_app'@'localhost' IDENTIFIED BY 'PoliApp#2026!Secure';
CREATE USER IF NOT EXISTS 'polisoccer_app'@'127.0.0.1' IDENTIFIED BY 'PoliApp#2026!Secure';

REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'polisoccer_app'@'localhost';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'polisoccer_app'@'127.0.0.1';

GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`users` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`fields` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`bookings` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`booking_slots` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`booking_members` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`lock_timers` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`blocked_slots` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`email_verifications` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`news` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`gallery_images` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`settings` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`rbac_access` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`financial_ledger` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON `polisoccer_db`.`enterprise_records` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';

-- IMMUTABLE AUDIT LOG (Fitur 58): HANYA SELECT & INSERT pada `activity_logs`!
GRANT SELECT, INSERT ON `polisoccer_db`.`activity_logs` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';

-- Hak baca VIEW & eksekusi Stored Function / Procedure
GRANT SELECT ON `polisoccer_db`.`vw_dashboard_summary` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT ON `polisoccer_db`.`vw_laporan_keuangan` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT ON `polisoccer_db`.`vw_booking_public_safe` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT ON `polisoccer_db`.`vw_laporan_window_tren` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT SELECT ON `polisoccer_db`.`vw_ai_readonly` TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';
GRANT EXECUTE ON `polisoccer_db`.* TO 'polisoccer_app'@'localhost', 'polisoccer_app'@'127.0.0.1';

-- 2. Akun Laporan & AI Baca-Saja (`polisoccer_readonly`):
--    HANYA boleh membaca SQL VIEW (dilarang membaca tabel dasar `users`, `bookings`, dll. - Fitur 19, 111, 120!)
CREATE USER IF NOT EXISTS 'polisoccer_readonly'@'localhost' IDENTIFIED BY 'PoliRead#2026!Safe';
CREATE USER IF NOT EXISTS 'polisoccer_readonly'@'127.0.0.1' IDENTIFIED BY 'PoliRead#2026!Safe';

REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'polisoccer_readonly'@'localhost';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'polisoccer_readonly'@'127.0.0.1';

GRANT SELECT ON `polisoccer_db`.`vw_dashboard_summary` TO 'polisoccer_readonly'@'localhost', 'polisoccer_readonly'@'127.0.0.1';
GRANT SELECT ON `polisoccer_db`.`vw_laporan_keuangan` TO 'polisoccer_readonly'@'localhost', 'polisoccer_readonly'@'127.0.0.1';
GRANT SELECT ON `polisoccer_db`.`vw_booking_public_safe` TO 'polisoccer_readonly'@'localhost', 'polisoccer_readonly'@'127.0.0.1';
GRANT SELECT ON `polisoccer_db`.`vw_laporan_window_tren` TO 'polisoccer_readonly'@'localhost', 'polisoccer_readonly'@'127.0.0.1';
GRANT SELECT ON `polisoccer_db`.`vw_ai_readonly` TO 'polisoccer_readonly'@'localhost', 'polisoccer_readonly'@'127.0.0.1';

FLUSH PRIVILEGES;
