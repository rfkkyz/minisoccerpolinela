/**
 * Production Clean Reset Script - POLISOCCER
 * Clears all dummy users, test bookings, slots, locks, blocks, OTPs, and activity logs,
 * while preserving field configuration (tariffs/QRIS) and news articles.
 * Creates ONLY 2 official staff accounts:
 *   1. Super Admin : Ali (ali@polinela.ac.id)
 *   2. Admin       : Pengelola Mini Soccer Polinela (pengelola@polinela.ac.id)
 *
 * Usage:
 *   node backend/scripts/reset_production_clean.js
 * Optional custom password env overrides:
 *   ALI_PASSWORD="..." PENGELOLA_PASSWORD="..." node backend/scripts/reset_production_clean.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { sequelize, EmailVerification } = require('../models');

const SUPERADMIN_ID = '00000000-0000-4000-8000-000000000001';
const PENGELOLA_ID = '00000000-0000-4000-8000-000000000002';

async function tableExists(tableName) {
  const [rows] = await sequelize.query('SHOW TABLES LIKE :t', {
    replacements: { t: tableName }
  });
  return Array.isArray(rows) && rows.length > 0;
}

async function run() {
  try {
    await sequelize.authenticate();
    console.log('✅ Terhubung ke database:', process.env.DB_NAME || 'polisoccer_db');

    // Ensure email_verifications table exists
    await EmailVerification.sync();

    const aliEmail = String(process.env.ALI_EMAIL || 'ali@minsoc.polinela').trim().toLowerCase();
    const aliPassword = String(process.env.ALI_PASSWORD || 'AliPolinela2026!').trim();
    const pengelolaEmail = String(process.env.PENGELOLA_EMAIL || 'pengelola@minsoc.polinela').trim().toLowerCase();
    const pengelolaPassword = String(process.env.PENGELOLA_PASSWORD || 'Pengelola2026!').trim();

    const salt = await bcrypt.genSalt(12);
    const aliHash = await bcrypt.hash(aliPassword, salt);
    const pengelolaHash = await bcrypt.hash(pengelolaPassword, salt);

    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');

    // 1. Wipe all dummy / test transactional tables
    const tablesToClear = [
      'booking_members',
      'booking_slots',
      'bookings',
      'lock_timers',
      'blocked_slots',
      'activity_logs',
      'email_verifications'
    ];

    for (const tbl of tablesToClear) {
      if (await tableExists(tbl)) {
        await sequelize.query(`DELETE FROM \`${tbl}\``);
        console.log(`🧹 Dibersihkan: ${tbl}`);
      }
    }

    // 2. Clear ALL dummy & old users, then insert ONLY Ali (Superadmin) & Pengelola (Admin)
    await sequelize.query('DELETE FROM `users`');
    console.log('🧹 Semua akun dummy & akun lama dihapus dari tabel users.');

    const now = new Date();
    const staffAccounts = [
      {
        id: SUPERADMIN_ID,
        full_name: 'Ali',
        email: aliEmail,
        phone: '6285832303702',
        password: aliHash,
        role: 'superadmin',
        category: 'karyawan',
        identity_number: null,
        identity_status: 'verified'
      },
      {
        id: PENGELOLA_ID,
        full_name: 'Pengelola Mini Soccer Polinela',
        email: pengelolaEmail,
        phone: '6285832303703',
        password: pengelolaHash,
        role: 'admin',
        category: 'karyawan',
        identity_number: null,
        identity_status: 'verified'
      }
    ];

    for (const acc of staffAccounts) {
      await sequelize.query(
        `INSERT INTO users (
          id, full_name, email, phone, password, role,
          is_active, must_change_password, category,
          identity_number, identity_card_path, identity_status,
          identity_verified_at, created_at, updated_at
        ) VALUES (
          :id, :full_name, :email, :phone, :password, :role,
          1, 0, :category,
          :identity_number, NULL, :identity_status,
          :now, :now, :now
        )`,
        { replacements: { ...acc, now } }
      );
      console.log(`✅ Akun resmi dibuat: ${acc.full_name} <${acc.email}> [${acc.role}]`);
    }

    // 3. Point existing news authors to Superadmin Ali so FK stays clean
    if (await tableExists('news')) {
      await sequelize.query('UPDATE `news` SET `created_by` = :aliId', {
        replacements: { aliId: SUPERADMIN_ID }
      });
    }

    // 4. Preserve configured field(s) & ensure core field exists
    if (await tableExists('fields')) {
      const [fieldRows] = await sequelize.query('SELECT id FROM `fields` LIMIT 1');
      if (!fieldRows || fieldRows.length === 0) {
        await sequelize.query(`
          INSERT INTO fields (id, name, price_umum, price_mahasiswa, price_karyawan, status)
          VALUES (1, 'Lapangan Mini Soccer Polinela', 150000.00, 100000.00, 120000.00, 'active')
        `);
        console.log('✅ Field default Lapangan Mini Soccer Polinela dibuat.');
      } else {
        console.log('ℹ️  Konfigurasi lapangan (tarif & QRIS) dipertahankan.');
      }
    }

    // 5. Ensure core settings are aligned with operational hours & official WhatsApp
    if (await tableExists('settings')) {
      const coreSettings = [
        ['OPEN_HOUR', '6'],
        ['CLOSE_HOUR', '24'],
        ['ADMIN_WHATSAPP', '6285832303702']
      ];
      for (const [k, v] of coreSettings) {
        await sequelize.query(
          'INSERT INTO settings (`key`, `value`, `updated_at`) VALUES (:k, :v, NOW()) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`), `updated_at` = NOW()',
          { replacements: { k, v } }
        );
      }
    }

    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');

    console.log('\n======================================================');
    console.log('🎉 DATABASE BERSIH & SIAP PRODUKSI (ZERO DATA DUMMY)');
    console.log('======================================================');
    console.log(`Super Admin : Ali`);
    console.log(`  Email     : ${aliEmail} (atau ketik: ali)`);
    console.log(`  Password  : ${aliPassword}`);
    console.log('------------------------------------------------------');
    console.log(`Pengelola   : Pengelola Mini Soccer Polinela`);
    console.log(`  Email     : ${pengelolaEmail} (atau ketik: pengelola)`);
    console.log(`  Password  : ${pengelolaPassword}`);
    console.log('======================================================\n');

    process.exit(0);
  } catch (err) {
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
    console.error('❌ Gagal membersihkan database:', err);
    process.exit(1);
  }
}

run();
