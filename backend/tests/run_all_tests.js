/**
 * Unified Enterprise Test Suite (Fitur 12, 71, 77, 127, 138, 142, 163, 164, 165)
 * Jalankan dengan satu perintah: npm run test:all
 * Menghasilkan laporan otomatis ke docs/pbd_enterprise/TEST_REPORT.md
 */
process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const http = require('http');

const cryptoPrivacy = require('../utils/cryptoPrivacy');
const aiService = require('../services/ai.service');
const app = require('../server');
const { sequelize } = require('../models');

const results = [];
function record(group, name, passed, detail = '') {
  results.push({ group, name, passed: Boolean(passed), detail });
  const mark = passed ? 'PASS' : 'FAIL';
  console.log(`  [${mark}] (${group}) ${name}${detail ? ' -> ' + detail : ''}`);
}

function scanSqlInjectionRisk(dir) {
  const findings = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory() && e.name !== 'node_modules' && e.name !== 'tests') {
      findings.push(...scanSqlInjectionRisk(full));
    } else if (e.isFile() && e.name.endsWith('.js')) {
      const content = fs.readFileSync(full, 'utf8');
      // Deteksi pola berbahaya sequelize.query(`... ${req.`) atau + req.body
      if (/sequelize\.query\([^)]*\$\{\s*req\./.test(content) || /sequelize\.query\([^)]*\+\s*req\./.test(content)) {
        findings.push(full);
      }
    }
  }
  return findings;
}

async function httpRequest(server, method, urlPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port: addr.port,
      path: urlPath,
      method,
      headers: {
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...headers
      }
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, text: data, json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function main() {
  console.log('==============================================================');
  console.log('POLISOCCER ENTERPRISE (15 TABEL) - UNIFIED AUTOMATED TEST SUITE');
  console.log('==============================================================');

  // 1. KEAMANAN KRIPTOGRAFI, PRIVASI, PASSWORD POLICY, HMAC & HASH CHAIN
  const weakErr = cryptoPrivacy.validateEnterprisePassword('password123');
  const strongErr = cryptoPrivacy.validateEnterprisePassword('Polinela#2026Aman');
  record('Security', 'Kebijakan sandi menolak daftar kata sandi umum (Fitur 04)', Boolean(weakErr) && !strongErr, weakErr || '');

  const secretId = '24781023';
  const enc = cryptoPrivacy.encryptPii(secretId);
  const dec = cryptoPrivacy.decryptPii(enc);
  record('Security', 'Enkripsi & dekripsi AES-256-GCM kolom PII (Fitur 143)', enc.startsWith('v1:') && !enc.includes(secretId) && dec === secretId);

  record('Security', 'Penyamaran nomor WA & identitas pada tampilan/ekspor (Fitur 149)',
    cryptoPrivacy.maskPhone('085832303702') === '0858****702' && cryptoPrivacy.maskIdentity('24781023') === '24****23');

  const whPayload = { booking_code: 'POLI-TEST-01', amount: 150000 };
  const sig = cryptoPrivacy.signHmacPayload(whPayload);
  record('Security', 'Verifikasi tanda tangan HMAC-SHA256 webhook sah vs palsu (Fitur 98 & 132)',
    cryptoPrivacy.verifyHmacSignature(whPayload, sig) === true && cryptoPrivacy.verifyHmacSignature(whPayload, 'deadbeef') === false);

  const row1 = { actor_id: 'u1', actor_role: 'admin', log_category: 'audit', action: 'CREATE', entity_type: 'booking', entity_id: 'b1', created_at: '2026-12-15 10:00:00' };
  const h1 = cryptoPrivacy.computeLogRowHash('GENESIS', row1);
  const h1Tampered = cryptoPrivacy.computeLogRowHash('GENESIS', { ...row1, action: 'DELETE' });
  record('Audit', 'Rantai hash SHA-256 mendeteksi modifikasi baris log (Fitur 109)', h1.length === 64 && h1 !== h1Tampered);

  // 2. PEMINDAIAN STATIS SQL INJECTION & 5 PAYLOAD SERANGAN (Fitur 12 & 142)
  const sqliFiles = scanSqlInjectionRisk(path.join(__dirname, '..'));
  record('SQLi', 'Pemindaian kode statis bebas penyambungan req.* pada query SQL (Fitur 142)', sqliFiles.length === 0, `${sqliFiles.length} temuan`);

  const sqliPayloads = [
    "' OR '1'='1",
    "admin'--",
    "1; DROP TABLE bookings;--",
    "SELECT * FROM users UNION SELECT password FROM users",
    "SELECT * FROM vw_ai_readonly; DELETE FROM bookings"
  ];
  const allBlockedByAiGuard = sqliPayloads.every((p) => !aiService.validateReadOnlySql(p).ok);
  record('SQLi', '5 payload serangan SQLi diblokir penjaga SQL baca-saja (Fitur 12 & 120)', allBlockedByAiGuard);

  // 3. EVALUASI 20 PERTANYAAN AI & PENYAMARAN PII (Fitur 119-128)
  const aiEval = aiService.runAiEvaluationBenchmarkOffline();
  record('AI', 'Benchmark evaluasi 20 pertanyaan AI lulus >= 95% (Fitur 127)', aiEval.accuracy_pct >= 95, `${aiEval.passed}/${aiEval.total} (${aiEval.accuracy_pct}%)`);

  const maskedRes = cryptoPrivacy.maskSensitivePrompt('Saya 24781023 WA 085832303702 email 24781023@student.polinela.ac.id');
  const restored = cryptoPrivacy.unmaskAiResponse(`Halo ${Object.keys(maskedRes.reverseMap).join(' ')}`, maskedRes.reverseMap);
  record('AI', 'Masking PII sebelum kirim AI & pemulihan pada jawaban (Fitur 125)',
    maskedRes.redactedCount >= 3 && !maskedRes.maskedText.includes('085832303702') && restored.includes('085832303702'));

  // 4. UJI KONTRAK REST API, VERSIONING v1/v2, OPENAPI & CSRF/AUTH GUARD (Fitur 16, 129, 131, 138, 139, 140, 141, 145)
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const healthV1 = await httpRequest(server, 'GET', '/api/v1/health');
    const healthV2 = await httpRequest(server, 'GET', '/api/v2/health');
    record('API Contract', 'Endpoint /api/v1/health & /api/v2/health aktif berdampingan (Fitur 138 & 139)',
      healthV1.status === 200 && healthV2.status === 200 && healthV1.headers['x-api-version'] === 'v1' && healthV2.headers['x-api-version'] === 'v2');

    const docsJson = await httpRequest(server, 'GET', '/api-docs.json');
    const docsHtml = await httpRequest(server, 'GET', '/api-docs');
    record('API Contract', 'OpenAPI 3.0 (/api-docs.json & /api-docs) dan header CSP aktif (Fitur 131 & 141)',
      docsJson.status === 200 && docsJson.json?.openapi === '3.0.3' && docsHtml.status === 200 && Boolean(docsHtml.headers['content-security-policy']));

    const csrfRes = await httpRequest(server, 'GET', '/api/v2/auth/csrf-token');
    const csrfCookie = (csrfRes.headers['set-cookie'] || []).find((c) => c.startsWith('csrf_token='));
    record('Security', 'Endpoint /auth/csrf-token menerbitkan cookie & token CSRF (Fitur 140)',
      csrfRes.status === 200 && Boolean(csrfRes.json?.csrf_token) && Boolean(csrfCookie));

    // Uji negatif CSRF: kirim cookie csrf_token tanpa header X-CSRF-Token -> wajib 403 CSRF_INVALID
    const csrfBlocked = await httpRequest(server, 'POST', '/api/v2/ai/chat', {
      Cookie: `csrf_token=${csrfRes.json?.csrf_token}`
    }, { question: 'uji csrf' });
    record('Security', 'Permintaan mutasi tanpa header X-CSRF-Token ditolak 403 (Fitur 140)',
      csrfBlocked.status === 403 && csrfBlocked.json?.code === 'CSRF_INVALID');

    // Uji negatif otorisasi sisi server: akses endpoint Super Admin tanpa login -> wajib 401
    const unauthAdmin = await httpRequest(server, 'GET', '/api/v2/enterprise/rbac');
    record('RBAC', 'Akses langsung endpoint RBAC tanpa token ditolak 401 (Fitur 16)', unauthAdmin.status === 401);

    // Uji negatif webhook palsu -> wajib 401 INVALID_WEBHOOK_SIGNATURE
    const badWebhook = await httpRequest(server, 'POST', '/api/v2/enterprise/webhooks/payment-sim', {
      'X-Webhook-Signature': '0011223344'
    }, whPayload);
    record('Webhook', 'Webhook pembayaran dengan tanda tangan HMAC palsu ditolak 401 (Fitur 98)',
      badWebhook.status === 401 && badWebhook.json?.code === 'INVALID_WEBHOOK_SIGNATURE');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  // 5. UJI BASIS DATA LIVE (15 TABEL, 5 VIEW, STORED FUNCTION & PROCEDURE) BILA MYSQL AKTIF
  let dbConnected = false;
  try {
    await sequelize.authenticate();
    dbConnected = true;
  } catch {
    console.log('  [SKIP] (Database Live) MariaDB/MySQL belum aktif di 127.0.0.1:3306; uji DB live dilewati (aktifkan XAMPP MySQL lalu jalankan ulang npm run test:all).');
  }

  if (dbConnected) {
    const [[counts]] = await sequelize.query(`
      SELECT
        SUM(CASE WHEN TABLE_TYPE='BASE TABLE' THEN 1 ELSE 0 END) AS base_tables,
        SUM(CASE WHEN TABLE_TYPE='VIEW' THEN 1 ELSE 0 END) AS sql_views
      FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()
    `);
    record('Database', 'Jumlah tabel dasar tepat 15 dan minimal 5 SQL VIEW (Fitur 23 & 47)',
      Number(counts.base_tables) === 15 && Number(counts.sql_views) >= 5,
      `tables=${counts.base_tables}, views=${counts.sql_views}`);

    const [[fnTest]] = await sequelize.query("SELECT fn_validasi_identitas('24781023', 'mahasiswa') AS valid_npm, fn_validasi_identitas('abc', 'mahasiswa') AS invalid_npm");
    record('Database', 'Stored Function fn_validasi_identitas lulus uji positif & negatif (Fitur 70 & 163)',
      Number(fnTest.valid_npm) === 1 && Number(fnTest.invalid_npm) === 0);

    await sequelize.close();
  }

  // Ringkasan & Tulis Laporan Bukti Otomatis
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = total - passed;

  const reportDir = path.join(__dirname, '..', '..', 'docs', 'pbd_enterprise');
  fs.mkdirSync(reportDir, { recursive: true });
  const md = [
    '# Laporan Hasil Pengujian Otomatis Terpadu (Mini Soccer Polinela Enterprise 15 Tabel)',
    '',
    `- Waktu Uji: ${new Date().toISOString()}`,
    `- Status Basis Data Live: ${dbConnected ? 'Terhubung (Uji DB Live Dijalankan)' : 'Offline (Uji Unit, Keamanan, SQLi, AI 20-Q & Kontrak API Dijalankan)'}`,
    `- Total Kasus Uji: **${passed}/${total} LULUS** (${failed} gagal)`,
    '',
    '| No | Kelompok | Kasus Uji | Status | Catatan |',
    '|---|---|---|---|---|',
    ...results.map((r, i) => `| ${i + 1} | ${r.group} | ${r.name} | ${r.passed ? 'LULUS' : 'GAGAL'} | ${r.detail || '-'} |`),
    ''
  ].join('\n');
  fs.writeFileSync(path.join(reportDir, 'TEST_REPORT.md'), md, 'utf8');

  console.log('==============================================================');
  console.log(`HASIL AKHIR: ${passed}/${total} LULUS (${failed} gagal). Laporan: docs/pbd_enterprise/TEST_REPORT.md`);
  console.log('==============================================================');
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
