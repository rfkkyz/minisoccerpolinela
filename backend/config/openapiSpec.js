/**
 * Dokumentasi API OpenAPI 3.0 & Halaman Uji Interaktif (Fitur 131 & 139)
 */
const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'API Sistem Reservasi Lapangan Mini Soccer Polinela (Enterprise 15 Tabel)',
    version: '2.0.0',
    description: 'REST API versi v1 dan v2 yang mendukung reservasi atomik anti-bentrok, autentikasi OTP & 2FA, RBAC dinamis, buku besar transaksi, analitik SQL View/Window Function, audit hash chain SHA-256, webhook bertanda tangan HMAC, dan Asisten AI baca-saja.'
  },
  servers: [
    { url: '/api/v1', description: 'API v1 (Kompatibel Penuh)' },
    { url: '/api/v2', description: 'API v2 (Enterprise + Metadata Versi)' },
    { url: '/api', description: 'Alias Default' }
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      apiKeyAuth: { type: 'apiKey', in: 'header', name: 'X-API-Key' }
    }
  },
  paths: {
    '/health': { get: { summary: 'Cek kesehatan dasar API', responses: { 200: { description: 'OK' } } } },
    '/auth/csrf-token': { get: { summary: 'Ambil token CSRF double-submit', responses: { 200: { description: 'Token CSRF' } } } },
    '/auth/login': { post: { summary: 'Login dengan kunci lockout 5x & 2FA opsional', responses: { 200: { description: 'Berhasil login' }, 423: { description: 'Akun terkunci sementara' } } } },
    '/bookings/reserve': { post: { summary: 'Buat reservasi atomik (mendukung Idempotency-Key)', responses: { 201: { description: 'Reservasi tercatat' }, 409: { description: 'Slot bentrok' } } } },
    '/enterprise/weather': { get: { summary: 'Prakiraan cuaca Lapangan Polinela (Open-Meteo + cache DB 30 menit)', responses: { 200: { description: 'Data cuaca' } } } },
    '/enterprise/rbac': { get: { summary: 'Daftar peran, izin, CTE hierarki & permintaan Maker-Checker', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Data RBAC' } } } },
    '/enterprise/ledger': { get: { summary: 'Buku besar mutasi, jurnal pembalik & tutup periode', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Data ledger' } } } },
    '/enterprise/reports/window-trend': { get: { summary: 'Tren pendapatan bulanan berbasis SQL Window Function', security: [{ bearerAuth: [] }, { apiKeyAuth: [] }], responses: { 200: { description: 'Tren window function' } } } },
    '/enterprise/audit/verify-chain': { get: { summary: 'Verifikasi integritas rantai hash SHA-256 log audit', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Status integritas rantai hash' } } } },
    '/enterprise/webhooks/payment-sim': { post: { summary: 'Simulasi webhook pembayaran masuk bertanda tangan HMAC-SHA256', responses: { 200: { description: 'Pembayaran diperbarui' }, 401: { description: 'Signature tidak valid' } } } },
    '/ai/chat': { post: { summary: 'Asisten AI dengan penyamaran PII, Tool Calling & antrean persetujuan HITL', responses: { 200: { description: 'Jawaban AI' } } } },
    '/ai/text-to-sql': { post: { summary: 'Kueri data bahasa alami baca-saja ke vw_ai_readonly', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Hasil SQL baca-saja' }, 400: { description: 'SQL manipulatif diblokir' } } } },
    '/ai/evaluations/run': { post: { summary: 'Jalankan 20 uji evaluasi kualitas & keamanan AI', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Skor evaluasi AI' } } } }
  }
};

function renderApiDocsHtml() {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Dokumentasi REST API - Mini Soccer Polinela Enterprise</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; }
    .wrap { max-width: 960px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
    h1 { margin-top: 0; color: #166534; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 700; margin-right: 8px; }
    .GET { background: #dcfce7; color: #166534; }
    .POST { background: #dbeafe; color: #1d4ed8; }
    .ep { padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 10px; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Dokumentasi API Mini Soccer Polinela (OpenAPI 3.0)</h1>
    <p>Mendukung versi <code>/api/v1</code> dan <code>/api/v2</code> secara berdampingan. Spesifikasi mesin tersedia di <a href="/api/docs.json"><code>/api/docs.json</code></a>.</p>
    ${Object.entries(openApiSpec.paths).map(([p, methods]) => Object.entries(methods).map(([m, info]) => `
      <div class="ep">
        <span class="badge ${m.toUpperCase()}">${m.toUpperCase()}</span>
        <code>/api/v2${p}</code>
        <div style="margin-top:6px;color:#475569;font-size:14px;">${info.summary}</div>
      </div>
    `).join('')).join('')}
  </div>
</body>
</html>`;
}

module.exports = { openApiSpec, renderApiDocsHtml };
