const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { sequelize, EmailVerification } = require('./models');
const routes = require('./routes');
const errorHandler = require('./middlewares/errorHandler');
const { startLockCleanupCron } = require('./jobs/lockCleanupCron');
const { startEnterpriseWorkerCron } = require('./jobs/enterpriseWorker');
const {
  authenticateApiKey,
  csrfProtection,
  idempotencyGuard
} = require('./middlewares/securityEnterprise');
const { openApiSpec, renderApiDocsHtml } = require('./config/openapiSpec');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
const PORT = process.env.PORT || 5000;
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || process.env.FRONTEND_URL || 'http://localhost:3000';
const ALLOWED_ORIGINS = new Set(
  [
    FRONTEND_ORIGIN,
    process.env.FRONTEND_URL,
    'https://polisoccer.web.id',
    'https://www.polisoccer.web.id',
    'http://116.212.74.58',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]
    .filter(Boolean)
    .map((u) => String(u).replace(/\/$/, ''))
);

// Security Headers + Content Security Policy (Fitur 141)
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'", 'https://api.open-meteo.com', 'https://generativelanguage.googleapis.com']
    }
  }
}));

// CORS Configuration (strict allowlist in production)
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const clean = String(origin).replace(/\/$/, '');
    if (ALLOWED_ORIGINS.has(clean)) {
      return callback(null, true);
    }
    if (process.env.NODE_ENV !== 'production' && (clean.includes('localhost') || clean.includes('127.0.0.1'))) {
      return callback(null, true);
    }
    return callback(new Error('Origin tidak diizinkan oleh kebijakan CORS.'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Session-Id',
    'X-CSRF-Token',
    'Idempotency-Key',
    'X-Idempotency-Key',
    'X-API-Key',
    'X-Webhook-Signature'
  ]
}));

app.use(cookieParser());
app.use(morgan('dev'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Dokumentasi OpenAPI 3.0 & halaman uji interaktif (Fitur 131)
app.get('/api-docs.json', (req, res) => res.json(openApiSpec));
app.get('/api-docs', (req, res) => res.type('html').send(renderApiDocsHtml()));

// Serve public news images and official QRIS image statically. Private KTM/KTA and receipts are protected via /api/admin/files/...
app.use('/uploads/news', express.static(path.join(__dirname, 'public/uploads/news')));
app.use('/uploads/qris', express.static(path.join(__dirname, 'public/uploads/qris')));

// Enterprise Middlewares: API Key Auth, CSRF Protection, Idempotency Guard
const apiVersionTag = (version) => (req, res, next) => {
  req.apiVersion = version;
  res.setHeader('X-API-Version', version);
  next();
};

// Mount Modular API Routes: /api/v1, /api/v2, dan /api berdampingan (Fitur 139)
app.use('/api/v1', apiVersionTag('v1'), authenticateApiKey, csrfProtection, idempotencyGuard, routes);
app.use('/api/v2', apiVersionTag('v2'), authenticateApiKey, csrfProtection, idempotencyGuard, routes);
app.use('/api', apiVersionTag('v1'), authenticateApiKey, csrfProtection, idempotencyGuard, routes);

// Root Endpoint: Redirect browser visitors directly to frontend (http://localhost:3000), or return 404 for API requests
app.get('/', (req, res) => {
  if (req.accepts('html')) {
    return res.redirect(FRONTEND_ORIGIN);
  }
  return res.status(404).end();
});

// 404 Handler for undefined routes
app.use((req, res) => {
  if (req.accepts('html')) {
    return res.redirect(FRONTEND_ORIGIN);
  }
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: 'Resource tidak ditemukan.'
  });
});

// Centralized Uniform Error Handler
app.use(errorHandler);

async function startServer() {
  try {
    await sequelize.authenticate();
    console.log('✅ [DATABASE] Terhubung dengan sukses ke MySQL/MariaDB (polisoccer_db).');

    // Ensure email_verifications table exists for campus email OTP auth
    await EmailVerification.sync();

    // Start background auto-cleanup cron job (runs every minute) + Enterprise queue worker
    startLockCleanupCron();
    startEnterpriseWorkerCron();

    app.listen(PORT, () => {
      console.log(`🚀 [SERVER] Polisoccer Backend Fase 2/3 berjalan di http://localhost:${PORT}`);
      console.log(`📌 [ENVIRONMENT] Mode: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    console.error('❌ [DATABASE ERROR] Gagal terhubung ke database:', error);
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  startServer();
}

module.exports = app;
