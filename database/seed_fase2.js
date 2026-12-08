/**
 * Clean Production Seeder for POLISOCCER
 * Seeds ONLY essential production records:
 *  - 1 Official Field (Lapangan Mini Soccer Polinela)
 *  - 2 Official Staff Accounts: Super Admin (Ali) & Pengelola (pengelola@polinela.ac.id)
 *  - Default System Settings (06:00 - 24:00 WIB & Official Admin WhatsApp)
 * No dummy users, no dummy bookings, and no dummy blocked slots.
 */
const path = require('path');
const bcrypt = require('../backend/node_modules/bcryptjs');
const mysql = require('../backend/node_modules/mysql2/promise');
require('../backend/node_modules/dotenv').config({ path: path.join(__dirname, '../backend/.env') });

const host = process.env.DB_HOST || '127.0.0.1';
const user = process.env.DB_USER || 'root';
const password = process.env.DB_PASS || '';
const database = process.env.DB_NAME || 'polisoccer_db';
const port = Number(process.env.DB_PORT) || 3306;

async function seedDatabase() {
  console.log(`[SEED] Connecting to MariaDB/MySQL at ${host}:${port}...`);
  const connection = await mysql.createConnection({
    host,
    user,
    password,
    database,
    port,
    multipleStatements: true
  });

  try {
    // 1. FIELD
    console.log('[SEED] Ensuring Field (Lapangan Mini Soccer Polinela)...');
    await connection.query(`
      INSERT INTO fields (id, name, price_umum, price_mahasiswa, price_karyawan, status)
      VALUES 
        (1, 'Lapangan Mini Soccer Polinela', 150000.00, 100000.00, 120000.00, 'active')
      ON DUPLICATE KEY UPDATE 
        name = VALUES(name),
        status = VALUES(status);
    `);

    // 2. OFFICIAL STAFF ACCOUNTS ONLY (Bcrypt Cost 12)
    console.log('[SEED] Ensuring Super Admin (Ali) and Pengelola accounts...');
    const aliEmail = String(process.env.ALI_EMAIL || 'ali@minsoc.polinela').trim().toLowerCase();
    const aliPass = String(process.env.ALI_PASSWORD || 'AliPolinela2026!').trim();
    const pengelolaEmail = String(process.env.PENGELOLA_EMAIL || 'pengelola@minsoc.polinela').trim().toLowerCase();
    const pengelolaPass = String(process.env.PENGELOLA_PASSWORD || 'Pengelola2026!').trim();

    const salt12 = await bcrypt.genSalt(12);
    const aliHash = await bcrypt.hash(aliPass, salt12);
    const pengelolaHash = await bcrypt.hash(pengelolaPass, salt12);

    const staffUsers = [
      {
        id: '00000000-0000-4000-8000-000000000001',
        full_name: 'Ali',
        email: aliEmail,
        phone: '6285832303702',
        password: aliHash,
        role: 'superadmin',
        category: 'karyawan',
        identity_status: 'verified'
      },
      {
        id: '00000000-0000-4000-8000-000000000002',
        full_name: 'Pengelola Mini Soccer Polinela',
        email: pengelolaEmail,
        phone: '6285832303703',
        password: pengelolaHash,
        role: 'admin',
        category: 'karyawan',
        identity_status: 'verified'
      }
    ];

    for (const u of staffUsers) {
      await connection.query(`
        INSERT INTO users (id, full_name, email, phone, password, role, is_active, must_change_password, category, identity_number, identity_status, identity_card_path)
        VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, NULL, ?, NULL)
        ON DUPLICATE KEY UPDATE
          full_name = VALUES(full_name),
          email = VALUES(email),
          phone = VALUES(phone),
          password = VALUES(password),
          role = VALUES(role),
          category = VALUES(category),
          identity_status = VALUES(identity_status);
      `, [u.id, u.full_name, u.email, u.phone, u.password, u.role, u.category, u.identity_status]);
    }

    // 3. CORE SETTINGS
    console.log('[SEED] Ensuring System Settings...');
    const defaultSettings = [
      ['OPEN_HOUR', '6'],
      ['CLOSE_HOUR', '24'],
      ['HOLD_MINUTES', '30'],
      ['LOCK_MINUTES', '5'],
      ['MAX_HOURS', '3'],
      ['MAX_DAYS_AHEAD', '60'],
      ['CANCEL_BEFORE_HOURS', '24'],
      ['BANK_NAME', 'Bank Mandiri'],
      ['BANK_ACCOUNT_NO', '1140023456789'],
      ['BANK_ACCOUNT_NAME', 'Politeknik Negeri Lampung - Mini Soccer'],
      ['ADMIN_WHATSAPP', '6285832303702']
    ];

    for (const [key, val] of defaultSettings) {
      await connection.query(`
        INSERT INTO settings (\`key\`, \`value\`, \`updated_at\`) VALUES (?, ?, NOW())
        ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`), \`updated_at\` = NOW();
      `, [key, val]);
    }

    console.log('\n[SUCCESS] Clean Production Seeding Completed (Ali + Pengelola only, zero dummy data).');
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

seedDatabase();
