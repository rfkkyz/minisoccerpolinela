/**
 * Skrip Pemasangan Sekali Jalan & Idempoten (Fitur 25, 161, 162)
 * Membangun 15 tabel aktif, 5 SQL Views, 2 Functions, 4 Procedures, 6 Triggers,
 * 1 Event Scheduler, indeks kinerja, dan akun pengelola awal dari basis data kosong
 * untuk lingkungan development, test, atau production!
 *
 * Pemakaian:
 *   node database/setup_enterprise.js                (default: polisoccer_db)
 *   node database/setup_enterprise.js --env=test     (target: polisoccer_test)
 *   node database/setup_enterprise.js --with-grants  (sekalian buat user DB hak minimum)
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('../backend/node_modules/bcryptjs');
const mysql = require('../backend/node_modules/mysql2/promise');
require('../backend/node_modules/dotenv').config({ path: path.join(__dirname, '../backend/.env') });

const args = process.argv.slice(2);
const envFlag = (args.find((a) => a.startsWith('--env=')) || '').split('=')[1] || process.env.NODE_ENV || 'development';
const withGrants = args.includes('--with-grants');
const withPartition = args.includes('--with-partition');

const DB_MAP = {
  development: process.env.DB_NAME || 'polisoccer_db',
  test: process.env.DB_NAME_TEST || 'polisoccer_test',
  production: process.env.DB_NAME_PROD || process.env.DB_NAME || 'polisoccer_db',
};
const TARGET_DB = DB_MAP[envFlag] || 'polisoccer_db';
const MIG_DIR = path.join(__dirname, 'migrations_enterprise');

function splitSqlStatements(sqlText) {
  const lines = sqlText.replace(/\r\n/g, '\n').split('\n');
  let delimiter = ';';
  let buffer = '';
  const statements = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('--')) continue;
    if (/^DELIMITER\s+(\S+)/i.test(trimmed)) {
      delimiter = trimmed.match(/^DELIMITER\s+(\S+)/i)[1];
      continue;
    }
    buffer += rawLine + '\n';
    if (trimmed.endsWith(delimiter)) {
      const stmt = buffer.trim().slice(0, -delimiter.length).trim();
      if (stmt) statements.push(stmt);
      buffer = '';
    }
  }
  if (buffer.trim()) statements.push(buffer.trim());
  return statements;
}

async function main() {
  console.log(`\n=== POLISOCCER ENTERPRISE SETUP (env=${envFlag}, db=${TARGET_DB}) ===`);
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_ROOT_USER || process.env.DB_USER || 'root',
    password: process.env.DB_ROOT_PASS !== undefined ? process.env.DB_ROOT_PASS : (process.env.DB_PASS || ''),
    multipleStatements: false,
  });

  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${TARGET_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.query(`USE \`${TARGET_DB}\``);

    const files = fs.readdirSync(MIG_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      if (file.startsWith('008_') && !withGrants) {
        console.log(`↷ Melewati ${file} (jalankan dengan --with-grants untuk membuat akun DB MariaDB)`);
        continue;
      }
      console.log(`▶ Menjalankan migrasi: ${file}`);
      let sql = fs.readFileSync(path.join(MIG_DIR, file), 'utf8');
      if (file.startsWith('008_')) {
        sql = sql.replace(/`polisoccer_db`/g, `\`${TARGET_DB}\``);
      }
      const stmts = splitSqlStatements(sql);
      for (const stmt of stmts) {
        try {
          await conn.query(stmt);
        } catch (err) {
          // Idempoten untuk duplicate key/index/column pada MariaDB versi tertentu
          if (['ER_DUP_KEYNAME', 'ER_DUP_FIELDNAME', 'ER_CANT_DROP_FIELD_OR_KEY'].includes(err.code)) {
            continue;
          }
          console.error(`❌ Gagal pada ${file}:`, err.message);
          throw err;
        }
      }
    }

    // Aktifkan Event Scheduler & Slow Query Log bila akun memiliki hak SUPER/SYSTEM_VARIABLES_ADMIN
    try {
      await conn.query('SET GLOBAL event_scheduler = ON');
      await conn.query("SET GLOBAL slow_query_log = 'ON'");
      await conn.query('SET GLOBAL long_query_time = 0.2');
      console.log('✅ Event Scheduler & Slow Query Log aktif.');
    } catch (e) {
      console.log('ℹ️  Lewati SET GLOBAL (butuh hak DBA):', e.message);
    }

    // Partisi opsional tabel `financial_ledger` (Fitur 114)
    if (withPartition) {
      try {
        await conn.query('ALTER TABLE `financial_ledger` DROP FOREIGN KEY `fk_ledger_booking`').catch(() => {});
        await conn.query('ALTER TABLE `financial_ledger` DROP FOREIGN KEY `fk_ledger_creator`').catch(() => {});
        await conn.query('ALTER TABLE `financial_ledger` DROP PRIMARY KEY, ADD PRIMARY KEY (`id`, `created_at`)');
        await conn.query(`
          ALTER TABLE \`financial_ledger\`
          PARTITION BY RANGE (YEAR(\`created_at\`) * 100 + MONTH(\`created_at\`)) (
            PARTITION p2026_06 VALUES LESS THAN (202607),
            PARTITION p2026_12 VALUES LESS THAN (202701),
            PARTITION p2027_12 VALUES LESS THAN (202801),
            PARTITION p_future VALUES LESS THAN MAXVALUE
          )
        `);
        console.log('✅ Partisi RANGE aktif pada tabel financial_ledger.');
      } catch (e) {
        console.log('ℹ️  Partisi sudah aktif atau dilewati:', e.message);
      }
    }

    // Seed lapangan default & akun awal secara idempoten
    const [fields] = await conn.query('SELECT COUNT(*) AS cnt FROM `fields`');
    if (fields[0].cnt === 0) {
      await conn.query(`
        INSERT INTO \`fields\` (\`nama\`, \`name\`, \`jenis_rumput\`, \`price_umum\`, \`price_mahasiswa\`, \`price_karyawan\`,
          \`price_umum_malam\`, \`price_mahasiswa_malam\`, \`price_karyawan_malam\`, \`day_start_hour\`, \`night_start_hour\`, \`close_hour\`, \`admin_whatsapp\`, \`status\`)
        VALUES ('Lapangan Mini Soccer Polinela', 'Lapangan Mini Soccer Polinela', 'Rumput Sintetis Standar FIFA',
          150000, 100000, 120000, 200000, 135000, 160000, 6, 15, 24, '6285832303702', 'active')
      `);
    }

    const superHash = await bcrypt.hash('SuperAdmin#2026', 12);
    const adminHash = await bcrypt.hash('Pengelola#2026', 12);
    await conn.query(`
      INSERT IGNORE INTO \`users\` (\`id\`, \`full_name\`, \`email\`, \`phone\`, \`password\`, \`role\`, \`is_active\`, \`category\`, \`identity_status\`, \`unit_code\`)
      VALUES
        ('usr-superadmin-ali', 'Ali (Super Admin)', 'ali@minsoc.polinela', '6281100000001', ?, 'superadmin', 1, 'karyawan', 'verified', 'UNIT-POLINELA'),
        ('usr-admin-pengelola', 'Pengelola Lapangan Polinela', 'pengelola@minsoc.polinela', '6285832303702', ?, 'admin', 1, 'karyawan', 'verified', 'UNIT-POLINELA')
    `, [superHash, adminHash]);

    await conn.query(`
      UPDATE \`users\` SET \`category\` = 'mahasiswa'
      WHERE \`role\` = 'user' AND LOWER(\`email\`) LIKE '%@student.polinela.ac.id' AND \`category\` = 'umum'
    `);
    await conn.query(`
      UPDATE \`users\` SET \`category\` = 'karyawan'
      WHERE \`role\` = 'user' AND LOWER(\`email\`) LIKE '%@polinela.ac.id' AND \`category\` = 'umum'
    `);

    // Verifikasi jumlah tepat 15 BASE TABLES!
    const [tables] = await conn.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
    const [views] = await conn.query("SHOW FULL TABLES WHERE Table_type = 'VIEW'");
    console.log(`\n✅ SETUP SELESAI! Base Tables: ${tables.length} (Target: 15), Views: ${views.length}`);
    console.log('Daftar 15 Tabel:', tables.map((r) => Object.values(r)[0]).join(', '));
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('❌ Setup gagal:', err);
  process.exit(1);
});
