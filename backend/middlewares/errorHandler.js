/**
 * Central Error Handler - POLISOCCER
 * Uniform error responses: { success: false, code, message }
 * Without client-side stack traces.
 */
const multer = require('multer');

function persistStructuredError(err, req, statusCode) {
  try {
    const { ActivityLog, EnterpriseRecord } = require('../models');
    const severity = statusCode >= 500 ? 'critical' : statusCode >= 400 ? 'warn' : 'error';
    ActivityLog.create({
      actor_id: req.user?.id || null,
      actor_role: req.user?.role || 'system',
      log_category: 'error',
      severity,
      action: `HTTP_${statusCode}_${err.code || err.name || 'ERROR'}`.slice(0, 100),
      entity_type: 'http_request',
      entity_id: `${req.method} ${req.originalUrl}`.slice(0, 100),
      detail: {
        message: String(err.message || 'Unknown error').slice(0, 500),
        location: `${req.method} ${req.originalUrl}`,
        statusCode
      },
      ip_address: req.ip || null,
      user_agent: String(req.headers?.['user-agent'] || '').slice(0, 255)
    }).catch(() => {});

    // Fitur 167: Galat berat (>=500) otomatis membuat pemberitahuan pengelola tanpa bocorkan rahasia
    if (statusCode >= 500) {
      EnterpriseRecord.create({
        domain: 'notification',
        user_id: null,
        title: `Peringatan Galat Berat HTTP ${statusCode}`,
        status: 'unread',
        payload: {
          type: 'system_error_alert',
          location: `${req.method} ${req.originalUrl}`,
          code: err.code || 'SERVER_ERROR',
          log_url: '/superadmin/enterprise?tab=audit'
        }
      }).catch(() => {});
    }
  } catch {
    // Non-blocking error logging
  }
}

function errorHandler(err, req, res, next) {
  // Always log server-side for internal diagnostics
  console.error('⚠️ [ERROR]', err);
  const resolvedCode = err.statusCode || err.status || (err instanceof multer.MulterError ? 400 : 500);
  persistStructuredError(err, req, resolvedCode);

  // 1. Multer Upload Errors
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        code: 'INVALID_FILE',
        message: `Ukuran file melebihi batas maksimum (${process.env.MAX_FILE_SIZE_MB || 5} MB).`
      });
    }
    return res.status(400).json({
      success: false,
      code: 'INVALID_FILE',
      message: `Gagal mengunggah file: ${err.message}`
    });
  }

  // 2. Custom App Code Errors
  if (err.code && err.statusCode) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message
    });
  }

  // 3. Sequelize Database Validation Errors
  if (err.name === 'SequelizeValidationError') {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: err.errors?.[0]?.message || 'Data input tidak memenuhi validasi database.'
    });
  }

  // 4. Sequelize Unique Constraint Violations
  if (err.name === 'SequelizeUniqueConstraintError' || err.original?.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      success: false,
      code: 'SLOT_TAKEN',
      message: 'Jadwal slot yang dipilih sudah terisi atau terkunci oleh pihak lain.'
    });
  }

  // 5. Default Fallback Internal Server Error
  const statusCode = err.statusCode || err.status || 500;
  const isProd = process.env.NODE_ENV === 'production';
  const safeMessage =
    statusCode >= 500 && isProd
      ? 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.'
      : (err.message || 'Terjadi kesalahan sistem internal. Silakan coba kembali.');

  return res.status(statusCode).json({
    success: false,
    code: err.code || 'SERVER_ERROR',
    message: safeMessage
  });
}

module.exports = errorHandler;
