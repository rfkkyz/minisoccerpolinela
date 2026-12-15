/**
 * Enterprise Security & Governance Middlewares (Fitur 13-17, 21, 41, 57, 130, 140)
 * - CSRF Double-Submit Token Protection
 * - Idempotency-Key Guard (mencegah pengiriman dokumen ganda)
 * - Dynamic DB RBAC Permission Resolver (CTE Rekursif + Hak Sementara)
 * - Hashed API Key Authentication (X-API-Key)
 */
const crypto = require('crypto');
const { sequelize, RbacAccess, EnterpriseRecord, User } = require('../models');
const { sha256Hex } = require('../utils/cryptoPrivacy');

// ----------------------------------------------------------------------------
// 1. CSRF Protection (Fitur 140)
// ----------------------------------------------------------------------------
function issueCsrfToken(req, res) {
  const token = crypto.randomBytes(32).toString('hex');
  res.cookie('csrf_token', token, {
    httpOnly: false, // Dapat dibaca Axios untuk dikirim di header X-CSRF-Token
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 8 * 60 * 60 * 1000
  });
  return token;
}

function csrfProtection(req, res, next) {
  const method = String(req.method || 'GET').toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return next();

  // Bebaskan webhook eksternal bertanda tangan HMAC & permintaan API Key mesin
  if (req.headers['x-api-key'] || req.headers['x-webhook-signature']) return next();

  const cookieToken = req.cookies?.csrf_token;
  const headerToken = req.headers['x-csrf-token'] || req.body?._csrf;

  // Jika ENFORCE_CSRF=true atau klien sudah menerima cookie csrf_token, wajib cocok!
  const mustEnforce = process.env.ENFORCE_CSRF === 'true' || Boolean(cookieToken);
  if (mustEnforce) {
    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
      return res.status(403).json({
        success: false,
        code: 'CSRF_INVALID',
        message: 'Token CSRF tidak valid atau hilang. Muat ulang halaman lalu coba kembali.'
      });
    }
  }
  return next();
}

// ----------------------------------------------------------------------------
// 2. Dynamic DB Permission Middleware dengan CTE Rekursif Hierarki Peran (Fitur 13-17, 21)
// ----------------------------------------------------------------------------
async function resolveEffectivePermissions(user) {
  if (!user) return new Set(['public.read', 'booking.create']);
  const perms = new Set();

  try {
    // Kumpulkan peran utama user + peran tambahan dari rbac_access (user_role & temp_grant aktif)
    const extraRoles = await RbacAccess.findAll({
      where: {
        target_user_id: user.id,
        record_type: ['user_role', 'temp_grant'],
        status: 'active'
      }
    });

    const roleCodes = new Set([user.role]);
    const now = new Date();
    for (const grant of extraRoles) {
      if (grant.expires_at && new Date(grant.expires_at) < now) {
        // Otomatis tandai hak sementara kedaluwarsa (Fitur 21)
        grant.status = 'expired';
        await grant.save().catch(() => {});
        continue;
      }
      if (grant.role_code) roleCodes.add(grant.role_code);
      if (grant.permission_code) perms.add(grant.permission_code);
    }

    // Kueri Rekursif CTE untuk mewarisi izin dari peran anak ke peran induk (Fitur 17)
    const roleList = [...roleCodes];
    if (roleList.length > 0) {
      const placeholders = roleList.map(() => '?').join(',');
      const [rows] = await sequelize.query(`
        WITH RECURSIVE role_tree AS (
          SELECT code, parent_code
          FROM rbac_access
          WHERE record_type = 'role' AND status = 'active' AND code IN (${placeholders})
          UNION ALL
          SELECT r.code, r.parent_code
          FROM rbac_access r
          INNER JOIN role_tree rt ON r.code = rt.parent_code
          WHERE r.record_type = 'role' AND r.status = 'active'
        )
        SELECT DISTINCT rp.permission_code
        FROM role_tree rt
        INNER JOIN rbac_access rp
          ON rp.record_type = 'role_permission'
         AND rp.role_code = rt.code
         AND rp.status = 'active'
        WHERE rp.permission_code IS NOT NULL
      `, { replacements: roleList });

      for (const r of rows) {
        if (r.permission_code) perms.add(r.permission_code);
      }
    }
  } catch {
    // Fallback aman jika tabel rbac_access belum di-seed pada lingkungan lama
    if (user.role === 'superadmin') {
      return new Set([
        'public.read', 'booking.create', 'booking.read_own', 'booking.verify',
        'booking.walkin', 'booking.scan', 'schedule.manage', 'content.manage',
        'report.view', 'audit.view', 'rbac.manage', 'period.close', 'ai.use', 'ai.admin'
      ]);
    }
    if (user.role === 'admin') {
      return new Set([
        'public.read', 'booking.create', 'booking.read_own', 'booking.verify',
        'booking.walkin', 'booking.scan', 'schedule.manage', 'content.manage', 'ai.use'
      ]);
    }
    return new Set(['public.read', 'booking.create', 'booking.read_own', 'ai.use']);
  }

  return perms;
}

function requirePermission(permissionCode) {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          code: 'UNAUTHORIZED',
          message: 'Silakan masuk terlebih dahulu untuk mengakses fitur ini.'
        });
      }
      const perms = await resolveEffectivePermissions(req.user);
      req.userPermissions = [...perms];
      if (!perms.has(permissionCode)) {
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN_PERMISSION',
          message: `Akses ditolak. Diperlukan izin '${permissionCode}'.`
        });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

// ----------------------------------------------------------------------------
// 3. Hashed API Key Authentication (Fitur 130)
// ----------------------------------------------------------------------------
async function authenticateApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey) return next();

  try {
    const keyHash = sha256Hex(apiKey);
    const rec = await EnterpriseRecord.findOne({
      where: { domain: 'api_key', ref_key: keyHash, status: 'active' }
    });
    if (!rec || (rec.expires_at && new Date(rec.expires_at) < new Date())) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_API_KEY',
        message: 'Kunci API tidak valid, sudah dicabut, atau kedaluwarsa.'
      });
    }
    const owner = await User.findByPk(rec.user_id);
    if (!owner || !owner.is_active) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_API_KEY',
        message: 'Pemilik kunci API tidak aktif.'
      });
    }
    req.user = owner;
    req.apiKeyRecord = rec;
    return next();
  } catch (err) {
    return next(err);
  }
}

// ----------------------------------------------------------------------------
// 4. Idempotency-Key Guard (Fitur 41)
// ----------------------------------------------------------------------------
const idempotencyMemoryCache = new Map();
function idempotencyGuard(req, res, next) {
  const idemKey = String(req.headers['idempotency-key'] || req.headers['x-idempotency-key'] || '').trim();
  if (!idemKey) return next();

  const cacheKey = `${req.method}:${req.originalUrl}:${idemKey}`;
  if (idempotencyMemoryCache.has(cacheKey)) {
    const cached = idempotencyMemoryCache.get(cacheKey);
    return res.status(cached.status).json({
      ...cached.body,
      idempotent_replay: true
    });
  }

  const origJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      idempotencyMemoryCache.set(cacheKey, { status: res.statusCode, body });
      if (idempotencyMemoryCache.size > 500) {
        const firstKey = idempotencyMemoryCache.keys().next().value;
        idempotencyMemoryCache.delete(firstKey);
      }
    }
    return origJson(body);
  };
  return next();
}

module.exports = {
  issueCsrfToken,
  csrfProtection,
  resolveEffectivePermissions,
  requirePermission,
  authenticateApiKey,
  idempotencyGuard
};
