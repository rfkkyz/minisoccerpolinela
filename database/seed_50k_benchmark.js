/**
 * Pembangkit Data Uji >= 50.000 Baris & Analisis EXPLAIN + Uji Beban (Fitur 72, 73, 74, 78)
 * Jalankan pada database uji (`polisoccer_test`):
 *   node database/seed_50k_benchmark.js --env=test --rows=50000
 */
const path = require('path');
const crypto = require('crypto');
const mysql = require('../backend/node_modules/mysql2/promise');
require('../backend/node_modules/dotenv').config({ path: path.join(__dirname, '../backend/.env') });

const args = process.argv.slice(2);
const rowsTarget = Number((args.find((a) => a.startsWith('--rows=')) || '=50000').split('=')[1]) || 50000;
const envFlag = (args.find((a) => a.startsWith('--env=')) || '=test').split('=')[1];
const TARGET_DB = envFlag === 'test' ? (process.env.DB_NAME_TEST || 'polisoccer_test') : (process.env.DB_NAME || 'polisoccer_db');

async function main() {
  console.log(`\n=== SEED ${rowsTarget.toLocaleString()} BARIS & BENCHMARK EXPLAIN (${TARGET_DB}) ===`);
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS !== undefined ? process.env.DB_PASS : '',
    database: TARGET_DB,
  });

  try {
    const [existing] = await conn.query('SELECT COUNT(*) AS cnt FROM `financial_ledger`');
    const need = Math.max(0, rowsTarget - existing[0].cnt);
    console.log(`Baris financial_ledger saat ini: ${existing[0].cnt}, akan ditambahkan: ${need}`);

    const batchSize = 2000;
    const channels = ['qris', 'tunai', 'webhook_sim'];
    const tiers = ['umum', 'mahasiswa', 'karyawan'];
    const t0 = Date.now();

    for (let offset = 0; offset < need; offset += batchSize) {
      const size = Math.min(batchSize, need - offset);
      const values = [];
      for (let i = 0; i < size; i++) {
        const idx = offset + i + 1;
        const month = String((idx % 12) + 1).padStart(2, '0');
        const period = `2026-${month}`;
        const tier = tiers[idx % 3];
        const ch = channels[idx % 3];
        const amt = tier === 'mahasiswa' ? 100000 : tier === 'karyawan' ? 120000 : 150000;
        values.push([
          'mutation',
          null,
          `POLI-BENCH-${String(idx).padStart(6, '0')}-${crypto.randomBytes(2).toString('hex')}`,
          period,
          ch,
          tier,
          'credit',
          amt,
          amt * (idx % 500),
          1 + (idx % 3),
          1,
          0,
          `Data uji performa #${idx}`,
        ]);
      }
      await conn.query(
        'INSERT INTO `financial_ledger` (`entry_type`, `booking_id`, `booking_code`, `period_code`, `payment_channel`, `tariff_tier`, `direction`, `amount`, `running_balance`, `hours_total`, `tx_count`, `is_period_locked`, `note`) VALUES ?',
        [values]
      );
    }
    const seedMs = Date.now() - t0;
    const [afterCnt] = await conn.query('SELECT COUNT(*) AS cnt FROM `financial_ledger`');
    console.log(`✅ Selesai seeding dalam ${seedMs} ms. Total baris financial_ledger: ${afterCnt[0].cnt}`);

    // Analisis EXPLAIN pada 2 query analitik berat (Fitur 73)
    const q1 = `
      SELECT period_code, tariff_tier, COUNT(*) AS tx, SUM(amount) AS omzet
      FROM financial_ledger
      WHERE entry_type = 'mutation' AND period_code = '2026-10' AND tariff_tier = 'mahasiswa'
      GROUP BY period_code, tariff_tier
    `;
    const q2 = `
      SELECT id, booking_code, amount, created_at
      FROM financial_ledger
      WHERE entry_type = 'mutation' AND period_code = '2026-12'
      ORDER BY id DESC LIMIT 20
    `;

    const [exp1] = await conn.query(`EXPLAIN ${q1}`);
    const s1 = Date.now();
    await conn.query(q1);
    const d1 = Date.now() - s1;

    const [exp2] = await conn.query(`EXPLAIN ${q2}`);
    const s2 = Date.now();
    await conn.query(q2);
    const d2 = Date.now() - s2;

    console.log('\n--- HASIL EXPLAIN QUERY 1 (Agregasi Periode & Kategori) ---');
    console.table(exp1.map((r) => ({ table: r.table, type: r.type, key: r.key, rows: r.rows, Extra: r.Extra })));
    console.log(`Waktu eksekusi Query 1: ${d1} ms`);

    console.log('\n--- HASIL EXPLAIN QUERY 2 (Paginasi Mutasi Terbaru) ---');
    console.table(exp2.map((r) => ({ table: r.table, type: r.type, key: r.key, rows: r.rows, Extra: r.Extra })));
    console.log(`Waktu eksekusi Query 2: ${d2} ms`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('❌ Benchmark gagal:', err);
  process.exit(1);
});
