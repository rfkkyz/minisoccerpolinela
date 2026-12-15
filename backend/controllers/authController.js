/**
 * Unified Auth Controller - POLISOCCER
 * Manages all roles ('user', 'admin', 'superadmin') in a single consolidated auth system.
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { User, EmailVerification, EnterpriseRecord, ActivityLog } = require('../models');
const { logActivity } = require('../services/activity.service');
const { sendRegistrationOtpEmail, sendPasswordResetOtpEmail, DEFAULT_SENDER_EMAIL } = require('../services/email.service');
const { validateEnterprisePassword, encryptPii, sha256Hex } = require('../utils/cryptoPrivacy');
const { issueCsrfToken } = require('../middlewares/securityEnterprise');

const OTP_EXPIRES_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_SENDS_PER_HOUR = 5;
// Progressive resend cooldown: 1st->60s (1m), 2nd->120s (2m), 3rd->180s (3m), 4th+->300s (5m)
const OTP_COOLDOWN_SCHEDULE = [60, 120, 180, 300];

function getRequiredCooldownSeconds(sendCount) {
  if (sendCount <= 0) return 0;
  const idx = Math.min(sendCount - 1, OTP_COOLDOWN_SCHEDULE.length - 1);
  return OTP_COOLDOWN_SCHEDULE[idx];
}

function formatWaitDurationIndo(totalSeconds) {
  const secs = Math.max(1, Math.ceil(Number(totalSeconds) || 0));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  if (mins === 0) return `${rem} detik`;
  if (rem === 0) return `${mins} menit`;
  return `${mins} menit ${rem} detik`;
}

function getJwtSecret() {
  return process.env.JWT_SECRET || 'polisoccer_secret_fallback';
}

function hashOtpCode(email, code) {
  return crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${String(email).trim().toLowerCase()}:${String(code).trim()}`)
    .digest('hex');
}

function timingSafeCompareHex(a, b) {
  try {
    const bufA = Buffer.from(String(a || ''), 'hex');
    const bufB = Buffer.from(String(b || ''), 'hex');
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function parseCampusEmail(rawEmail) {
  const cleanEmail = String(rawEmail || '').trim().toLowerCase();
  const isBasicFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const isStudentEmail = isBasicFormat && cleanEmail.endsWith('@student.polinela.ac.id');
  const isStaffEmail = isBasicFormat && cleanEmail.endsWith('@polinela.ac.id') && !isStudentEmail;
  return {
    cleanEmail,
    isValidCampus: isStudentEmail || isStaffEmail,
    isStudentEmail,
    isStaffEmail
  };
}

// Generate 8-hour JWT
function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role
    },
    process.env.JWT_SECRET || 'polisoccer_secret_fallback',
    { expiresIn: '8h' }
  );
}

// Normalize phone number to standard 628xx
function normalizePhone(phone) {
  if (!phone) return null;
  let p = String(phone).trim().replace(/[^0-9]/g, '');
  if (p.startsWith('08')) {
    p = '62' + p.slice(1);
  } else if (p.startsWith('8')) {
    p = '62' + p;
  } else if (p.startsWith('628')) {
    // Already in 628xx format
  } else if (p.startsWith('0')) {
    p = '62' + p.slice(1);
  }
  return p;
}

// Validate Indonesian mobile phone: 10-15 digits, must start with 628 (or 08 / 8 before normalization)
function isValidIndonesianPhone(phone) {
  if (!phone) return false;
  const p = normalizePhone(phone);
  if (!p) return false;
  // Indonesian mobile numbers are 628xxxxxxxx (10 to 14 total digits in 628 format)
  return /^628[0-9]{8,12}$/.test(p);
}

// Validate identity number for academic categories (NPM / NIP / KTP)
function validateIdentityNumber(category, identityNumber) {
  if (!category || category === 'umum') return null;
  const idStr = String(identityNumber || '').trim();
  if (!idStr) {
    return category === 'mahasiswa' 
      ? 'Nomor Pokok Mahasiswa (NPM) wajib diisi.' 
      : 'Nomor Identitas Pegawai (NIP / ID Karyawan) wajib diisi.';
  }
  if (category === 'mahasiswa') {
    // Polinela NPM: 8-12 digits
    if (!/^[0-9]{8,12}$/.test(idStr)) {
      return 'Format NPM tidak valid (harus 8-12 digit angka).';
    }
  } else if (category === 'karyawan') {
    // NIP/KTA: min 6, max 20 characters
    if (idStr.length < 6 || idStr.length > 20) {
      return 'Format NIP / ID Pegawai tidak valid (minimal 6 - 20 karakter).';
    }
  }
  return null;
}

// Password validation: min 8 characters, letters + digits, not in common password blacklist (Fitur 04)
function validatePasswordStrength(password) {
  return validateEnterprisePassword(password);
}

/**
 * POST /api/auth/send-register-otp
 * Generates and emails a 6-digit OTP to a Polinela campus email from minsocpolinela@gmail.com
 */
async function sendRegisterOtp(req, res, next) {
  try {
    const { cleanEmail, isValidCampus } = parseCampusEmail(req.body.email);

    if (!cleanEmail || !isValidCampus) {
      return res.status(400).json({
        success: false,
        code: 'CAMPUS_EMAIL_REQUIRED',
        message: 'Masukkan email kampus Polinela yang valid (@student.polinela.ac.id atau @polinela.ac.id).'
      });
    }

    const existingEmail = await User.findOne({ where: { email: cleanEmail } });
    if (existingEmail) {
      return res.status(409).json({
        success: false,
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'Alamat email kampus ini sudah terdaftar. Silakan langsung masuk (Login).'
      });
    }

    // Enforce hourly resend cap (max 5/hour) and progressive cooldown (60s -> 2m -> 3m -> 5m)
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentRecords = await EmailVerification.findAll({
      where: {
        email: cleanEmail,
        purpose: 'register',
        created_at: { [Op.gte]: oneHourAgo }
      },
      order: [['created_at', 'DESC']]
    });

    const recentCount = recentRecords.length;

    if (recentCount >= OTP_MAX_SENDS_PER_HOUR) {
      const oldestInWindow = recentRecords[recentRecords.length - 1];
      const unlockMs = new Date(oldestInWindow.created_at).getTime() + 60 * 60 * 1000;
      const retryAfter = Math.max(1, Math.ceil((unlockMs - Date.now()) / 1000));
      return res.status(429).json({
        success: false,
        code: 'OTP_HOURLY_LIMIT',
        retry_after_seconds: retryAfter,
        message: `Terlalu banyak permintaan kode. Coba lagi dalam ${formatWaitDurationIndo(retryAfter)}.`
      });
    }

    if (recentCount > 0) {
      const latestRecord = recentRecords[0];
      const requiredCooldown = getRequiredCooldownSeconds(recentCount);
      const elapsedSec = Math.floor((Date.now() - new Date(latestRecord.created_at).getTime()) / 1000);
      if (elapsedSec < requiredCooldown) {
        const retryAfter = requiredCooldown - elapsedSec;
        return res.status(429).json({
          success: false,
          code: 'OTP_COOLDOWN',
          retry_after_seconds: retryAfter,
          message: `Tunggu ${formatWaitDurationIndo(retryAfter)} untuk kirim ulang kode.`
        });
      }
    }

    // Generate cryptographically random 6-digit OTP
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtpCode(cleanEmail, otpCode);
    const expiresAt = new Date(Date.now() + OTP_EXPIRES_MINUTES * 60 * 1000);

    // Invalidate older unconsumed codes for this email
    await EmailVerification.update(
      { consumed_at: new Date() },
      {
        where: {
          email: cleanEmail,
          purpose: 'register',
          consumed_at: null
        }
      }
    );

    const record = await EmailVerification.create({
      email: cleanEmail,
      purpose: 'register',
      code_hash: codeHash,
      attempts: 0,
      expires_at: expiresAt,
      ip_address: req.ip || null
    });

    let mailResult;
    try {
      mailResult = await sendRegistrationOtpEmail({
        to: cleanEmail,
        code: otpCode,
        expiresMinutes: OTP_EXPIRES_MINUTES
      });
    } catch (mailErr) {
      // Remove record so user is not blocked by cooldown when email sending fails
      await record.destroy().catch(() => {});
      console.error('❌ [EMAIL OTP ERROR]', mailErr);
      return res.status(mailErr.status || 503).json({
        success: false,
        code: 'EMAIL_SEND_FAILED',
        message: 'Gagal mengirim kode verifikasi. Silakan coba beberapa saat lagi.'
      });
    }

    const newSendCount = recentCount + 1;
    const nextCooldownSeconds = getRequiredCooldownSeconds(newSendCount);

    return res.status(200).json({
      success: true,
      message: newSendCount > 1
        ? 'Kode verifikasi baru telah dikirim ke email Anda.'
        : 'Kode verifikasi telah dikirim ke email Anda.',
      data: {
        email: cleanEmail,
        expires_in_seconds: OTP_EXPIRES_MINUTES * 60,
        expires_at: expiresAt.toISOString(),
        cooldown_seconds: nextCooldownSeconds,
        send_count: newSendCount,
        max_sends: OTP_MAX_SENDS_PER_HOUR
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/verify-register-otp
 * Verifies the 6-digit OTP code and returns a short-lived signed email_verification_token
 */
async function verifyRegisterOtp(req, res, next) {
  try {
    const { cleanEmail, isValidCampus } = parseCampusEmail(req.body.email);
    const rawOtp = String(req.body.otp || req.body.otp_code || '').replace(/\D/g, '').trim();

    if (!cleanEmail || !isValidCampus) {
      return res.status(400).json({
        success: false,
        code: 'CAMPUS_EMAIL_REQUIRED',
        message: 'Alamat email kampus Polinela tidak valid.'
      });
    }

    if (!/^[0-9]{6}$/.test(rawOtp)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_OTP_FORMAT',
        message: 'Kode verifikasi harus berupa 6 digit angka.'
      });
    }

    const record = await EmailVerification.findOne({
      where: {
        email: cleanEmail,
        purpose: 'register',
        consumed_at: null
      },
      order: [['created_at', 'DESC']]
    });

    if (!record) {
      return res.status(400).json({
        success: false,
        code: 'OTP_NOT_FOUND',
        message: 'Belum ada kode verifikasi aktif untuk email ini. Silakan klik "Kirim Kode" terlebih dahulu.'
      });
    }

    if (new Date() > new Date(record.expires_at)) {
      return res.status(400).json({
        success: false,
        code: 'OTP_EXPIRED',
        message: 'Kode verifikasi telah kedaluwarsa (lebih dari 10 menit). Silakan kirim ulang kode baru.'
      });
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Terlalu banyak percobaan kode salah (maksimal 5 kali). Silakan kirim ulang kode baru.'
      });
    }

    const candidateHash = hashOtpCode(cleanEmail, rawOtp);
    if (!timingSafeCompareHex(record.code_hash, candidateHash)) {
      record.attempts = (record.attempts || 0) + 1;
      await record.save();
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - record.attempts);
      return res.status(400).json({
        success: false,
        code: 'INVALID_OTP',
        remaining_attempts: remaining,
        message:
          remaining > 0
            ? `Kode verifikasi salah. Sisa percobaan: ${remaining} kali.`
            : 'Kode verifikasi salah dan batas percobaan habis. Silakan kirim ulang kode baru.'
      });
    }

    record.verified_at = new Date();
    await record.save();

    const verificationToken = jwt.sign(
      {
        vid: record.id,
        email: cleanEmail,
        action: 'register_email_verified'
      },
      getJwtSecret(),
      { expiresIn: '30m' }
    );

    return res.status(200).json({
      success: true,
      message: 'Email berhasil diverifikasi.',
      data: {
        email: cleanEmail,
        email_verification_token: verificationToken
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Helper: Verify campus email ownership during POST /api/auth/register
 * Accepts either a pre-verified email_verification_token or a raw 6-digit otp_code
 */
async function resolveEmailVerificationForRegister(cleanEmail, { email_verification_token, otp_code, otp }) {
  const token = String(email_verification_token || '').trim();
  const rawOtp = String(otp_code || otp || '').replace(/\D/g, '').trim();

  if (token) {
    let decoded;
    try {
      decoded = jwt.verify(token, getJwtSecret());
    } catch {
      return {
        ok: false,
        status: 400,
        code: 'EMAIL_VERIFICATION_EXPIRED',
        message: 'Sesi verifikasi email telah kedaluwarsa. Silakan kirim dan verifikasi ulang kode OTP email kampus Anda.'
      };
    }

    if (decoded.action !== 'register_email_verified' || decoded.email !== cleanEmail || !decoded.vid) {
      return {
        ok: false,
        status: 400,
        code: 'EMAIL_VERIFICATION_MISMATCH',
        message: 'Token verifikasi email tidak cocok dengan alamat email kampus yang didaftarkan.'
      };
    }

    const record = await EmailVerification.findByPk(decoded.vid);
    if (!record || record.email !== cleanEmail || !record.verified_at || record.consumed_at) {
      return {
        ok: false,
        status: 400,
        code: 'EMAIL_VERIFICATION_INVALID',
        message: 'Verifikasi email tidak valid atau sudah digunakan. Silakan minta kode verifikasi baru.'
      };
    }

    return { ok: true, record };
  }

  if (rawOtp) {
    if (!/^[0-9]{6}$/.test(rawOtp)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_OTP_FORMAT',
        message: 'Kode verifikasi email harus berupa 6 digit angka.'
      };
    }

    const record = await EmailVerification.findOne({
      where: {
        email: cleanEmail,
        purpose: 'register',
        consumed_at: null
      },
      order: [['created_at', 'DESC']]
    });

    if (!record) {
      return {
        ok: false,
        status: 400,
        code: 'OTP_NOT_FOUND',
        message: 'Belum ada kode verifikasi aktif untuk email ini. Silakan klik "Kirim Kode" terlebih dahulu.'
      };
    }

    if (new Date() > new Date(record.expires_at)) {
      return {
        ok: false,
        status: 400,
        code: 'OTP_EXPIRED',
        message: 'Kode verifikasi telah kedaluwarsa. Silakan kirim ulang kode baru.'
      };
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      return {
        ok: false,
        status: 429,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Batas percobaan kode verifikasi habis. Silakan kirim ulang kode baru.'
      };
    }

    const candidateHash = hashOtpCode(cleanEmail, rawOtp);
    if (!timingSafeCompareHex(record.code_hash, candidateHash)) {
      record.attempts = (record.attempts || 0) + 1;
      await record.save();
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - record.attempts);
      return {
        ok: false,
        status: 400,
        code: 'INVALID_OTP',
        message:
          remaining > 0
            ? `Kode verifikasi email salah. Sisa percobaan: ${remaining} kali.`
            : 'Kode verifikasi email salah dan batas percobaan habis. Silakan kirim ulang kode baru.'
      };
    }

    if (!record.verified_at) {
      record.verified_at = new Date();
      await record.save();
    }

    return { ok: true, record };
  }

  return {
    ok: false,
    status: 400,
    code: 'EMAIL_NOT_VERIFIED',
    message: 'Email kampus belum diverifikasi. Silakan klik "Kirim Kode" lalu masukkan kode 6 digit yang dikirim ke email kampus Anda.'
  };
}

/**
 * POST /api/auth/register
 * Only registers standard 'user' accounts
 */
async function register(req, res, next) {
  try {
    const full_name = String(req.body.full_name || req.body.name || '').trim();
    const email = String(req.body.email || '').trim();
    const phone = String(req.body.phone || req.body.whatsapp || '').trim();
    const {
      password,
      category = 'umum',
      identity_number = null
    } = req.body;

    if (!full_name || !email || !password) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Nama lengkap, email, dan password wajib diisi.'
      });
    }

    const passError = validatePasswordStrength(password);
    if (passError) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: passError
      });
    }

    if (phone && !isValidIndonesianPhone(phone)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Nomor WhatsApp tidak valid. Masukkan nomor seluler aktif 10-14 digit (contoh: 081234567890).'
      });
    }

    const identityErr = validateIdentityNumber(category, identity_number);
    if (identityErr) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: identityErr
      });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = normalizePhone(phone);

    // Enforce Polinela campus email domain for account registration
    const isStudentEmail = cleanEmail.endsWith('@student.polinela.ac.id');
    const isStaffEmail = cleanEmail.endsWith('@polinela.ac.id') && !isStudentEmail;
    if (!isStudentEmail && !isStaffEmail) {
      return res.status(400).json({
        success: false,
        code: 'CAMPUS_EMAIL_REQUIRED',
        message: 'Pendaftaran akun khusus Civitas Polinela menggunakan email kampus (@student.polinela.ac.id atau @polinela.ac.id). Untuk masyarakat Umum, silakan langsung reservasi tanpa login di halaman Booking.'
      });
    }

    // Derive authoritative campus category from domain
    const resolvedCategory = isStudentEmail
      ? 'mahasiswa'
      : (['mahasiswa', 'karyawan'].includes(category) ? category : 'karyawan');

    const identityErrCampus = validateIdentityNumber(resolvedCategory, identity_number);
    if (identityErrCampus) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: identityErrCampus
      });
    }

    // Check existing email
    const existingEmail = await User.findOne({ where: { email: cleanEmail } });
    if (existingEmail) {
      return res.status(409).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Alamat email ini sudah terdaftar di sistem.'
      });
    }

    // Check existing phone if provided
    if (cleanPhone) {
      const existingPhone = await User.findOne({ where: { phone: cleanPhone } });
      if (existingPhone) {
        return res.status(409).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Nomor WhatsApp / telepon ini sudah terdaftar.'
        });
      }
    }

    // Enforce campus email OTP verification before creating account
    const emailVerif = await resolveEmailVerificationForRegister(cleanEmail, {
      email_verification_token: req.body.email_verification_token,
      otp_code: req.body.otp_code,
      otp: req.body.otp
    });
    if (!emailVerif.ok) {
      return res.status(emailVerif.status || 400).json({
        success: false,
        code: emailVerif.code || 'EMAIL_NOT_VERIFIED',
        message: emailVerif.message
      });
    }

    // Hash password with cost 12
    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Trust-First Auto-Active for Polinela campus accounts with KTM/KTA + NPM/NIP
    let identityCardPath = null;
    let identityStatus = 'verified';
    if (req.file) {
      identityCardPath = `/uploads/identity/${req.file.filename}`;
    }

    const newUser = await User.create({
      full_name: full_name.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      encrypted_phone: encryptPii(cleanPhone),
      encrypted_identity: encryptPii(identity_number ? String(identity_number).trim() : null),
      consent_version: String(req.body.consent_version || 'v1.0').slice(0, 20),
      consent_at: new Date(),
      password: hashedPassword,
      role: 'user',
      is_active: true,
      must_change_password: false,
      category: resolvedCategory,
      identity_number: identity_number ? identity_number.trim() : null,
      identity_card_path: identityCardPath,
      identity_status: identityStatus,
      identity_verified_at: new Date()
    });

    // Consume the email verification record so it cannot be reused
    if (emailVerif.record) {
      emailVerif.record.consumed_at = new Date();
      await emailVerif.record.save();
    }

    const token = generateToken(newUser);

    // Set httpOnly cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 8 * 3600 * 1000 // 8 hours
    });

    await logActivity({
      actorId: newUser.id,
      actorRole: 'user',
      action: 'REGISTER',
      entityType: 'user',
      entityId: newUser.id,
      detail: { email: cleanEmail, name: full_name, email_verified: true },
      req
    });

    const userObj = newUser.toJSON();
    delete userObj.password;

    return res.status(201).json({
      success: true,
      message: 'Pendaftaran akun berhasil.',
      token,
      user: userObj
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/login
 * Unified login for user, admin, and superadmin
 */
async function login(req, res, next) {
  try {
    const { email, password, username, emailOrUsername } = req.body;
    const identifier = String(email || username || emailOrUsername || '').trim();

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Email dan password wajib diisi.'
      });
    }

    const cleanIdentifier = identifier.toLowerCase();
    const cleanPhone = normalizePhone(identifier);

    // Search by email, internal/campus username prefix (@minsoc.polinela / @polinela.ac.id / @student.polinela.ac.id), NPM/NIP, or normalized phone
    const searchConditions = [
      { email: cleanIdentifier },
      cleanIdentifier.includes('@') ? null : { email: `${cleanIdentifier}@minsoc.polinela` },
      cleanIdentifier.includes('@') ? null : { email: `${cleanIdentifier}@polinela.ac.id` },
      cleanIdentifier.includes('@') ? null : { email: `${cleanIdentifier}@student.polinela.ac.id` },
      { identity_number: identifier },
      cleanPhone && isValidIndonesianPhone(cleanPhone) ? { phone: cleanPhone } : null
    ].filter(Boolean);

    const user = await User.findOne({
      where: {
        [Op.or]: searchConditions
      }
    });

    if (!user) {
      await logActivity({
        actorRole: 'system',
        action: 'LOGIN_GAGAL',
        detail: { identifier, reason: 'Akun tidak ditemukan' },
        req
      });
      return res.status(401).json({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Email atau password yang Anda masukkan salah.'
      });
    }

    if (!user.is_active) {
      await logActivity({
        actorId: user.id,
        actorRole: user.role,
        action: 'LOGIN_GAGAL',
        detail: { reason: user.deactivated_reason || 'Akun nonaktif' },
        req
      });
      return res.status(401).json({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Akun Anda berstatus nonaktif. Silakan hubungi Superadmin.'
      });
    }

    // Fitur 05: Cek penguncian akun sementara akibat 5x percobaan gagal beruntun
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      const remMins = Math.max(1, Math.ceil((new Date(user.locked_until) - Date.now()) / 60000));
      await EnterpriseRecord.create({
        domain: 'login_history',
        user_id: user.id,
        status: 'locked',
        title: 'Login ditolak (akun terkunci sementara)',
        ip_address: req.ip || null,
        device_info: String(req.headers['user-agent'] || '').slice(0, 255),
        payload: { identifier, remaining_minutes: remMins }
      }).catch(() => {});
      return res.status(423).json({
        success: false,
        code: 'ACCOUNT_LOCKED',
        message: `Akun dikunci sementara karena terlalu banyak percobaan gagal. Coba lagi dalam ${remMins} menit.`
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      const nextFails = Number(user.failed_login_attempts || 0) + 1;
      const shouldLock = nextFails >= 5;
      user.failed_login_attempts = nextFails;
      if (shouldLock) {
        user.locked_until = new Date(Date.now() + 15 * 60 * 1000);
      }
      await user.save().catch(() => {});

      await EnterpriseRecord.create({
        domain: 'login_history',
        user_id: user.id,
        status: shouldLock ? 'locked' : 'failed',
        title: shouldLock ? 'Login gagal (akun dikunci 15 menit)' : `Login gagal ke-${nextFails}`,
        ip_address: req.ip || null,
        device_info: String(req.headers['user-agent'] || '').slice(0, 255),
        payload: { identifier, attempt: nextFails }
      }).catch(() => {});

      if (shouldLock) {
        await ActivityLog.create({
          actor_id: user.id,
          actor_role: user.role,
          log_category: 'security_alert',
          severity: 'critical',
          action: 'SUSPICIOUS_BRUTE_FORCE_LOCKOUT',
          entity_type: 'user',
          entity_id: user.id,
          detail: { failed_attempts: nextFails, locked_minutes: 15 },
          ip_address: req.ip || null,
          user_agent: String(req.headers['user-agent'] || '').slice(0, 255)
        }).catch(() => {});
      }

      await logActivity({
        actorId: user.id,
        actorRole: user.role,
        action: 'LOGIN_GAGAL',
        detail: { reason: 'Password salah', attempts: nextFails, locked: shouldLock },
        req
      });
      return res.status(401).json({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Email atau password yang Anda masukkan salah.'
      });
    }

    // Fitur 10: Verifikasi dua langkah (2FA OTP sekali pakai saat login jika diaktifkan pengguna)
    if (user.two_factor_enabled) {
      const provided2fa = String(req.body.otp_code || req.body.two_factor_code || '').trim();
      if (!provided2fa) {
        const otp6 = String(crypto.randomInt(100000, 999999));
        await EmailVerification.create({
          email: user.email,
          purpose: 'login_2fa',
          code_hash: hashOtpCode(user.email, otp6),
          expires_at: new Date(Date.now() + 5 * 60 * 1000),
          ip_address: req.ip || null
        }).catch(() => {});
        sendPasswordResetOtpEmail({ to: user.email, otpCode: otp6, expiresMinutes: 5 }).catch(() => {});
        return res.status(200).json({
          success: true,
          requires_2fa: true,
          message: 'Kode verifikasi 2FA (6 digit) telah dikirim ke surel Anda. Masukkan kode untuk menyelesaikan login.',
          ...(process.env.NODE_ENV !== 'production' ? { dev_2fa_code: otp6 } : {})
        });
      }
      const verif2fa = await EmailVerification.findOne({
        where: { email: user.email, purpose: 'login_2fa', consumed_at: null },
        order: [['created_at', 'DESC']]
      });
      if (!verif2fa || new Date(verif2fa.expires_at) < new Date() || !timingSafeCompareHex(verif2fa.code_hash, hashOtpCode(user.email, provided2fa))) {
        return res.status(401).json({
          success: false,
          code: 'INVALID_2FA_CODE',
          message: 'Kode verifikasi dua langkah tidak valid atau sudah kedaluwarsa.'
        });
      }
      verif2fa.verified_at = new Date();
      verif2fa.consumed_at = new Date();
      await verif2fa.save();
    }

    // Reset lockout & update last login
    user.failed_login_attempts = 0;
    user.locked_until = null;
    user.last_login_at = new Date();
    await user.save();

    const token = generateToken(user);
    const csrfToken = issueCsrfToken(req, res);

    // Set httpOnly cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 8 * 3600 * 1000 // 8 hours
    });

    // Fitur 06, 09, 88, 108: Catat sesi aktif, riwayat login & deteksi perangkat baru
    const ua = String(req.headers['user-agent'] || 'Unknown Device').slice(0, 255);
    const knownDevice = await EnterpriseRecord.findOne({
      where: { domain: 'session', user_id: user.id, device_info: ua }
    }).catch(() => null);

    await EnterpriseRecord.create({
      domain: 'session',
      user_id: user.id,
      ref_key: sha256Hex(token),
      title: ua.slice(0, 80),
      status: 'active',
      is_trusted: Boolean(knownDevice?.is_trusted),
      ip_address: req.ip || null,
      device_info: ua,
      expires_at: new Date(Date.now() + 8 * 3600 * 1000)
    }).catch(() => {});

    await EnterpriseRecord.create({
      domain: 'login_history',
      user_id: user.id,
      status: 'success',
      title: 'Login berhasil',
      ip_address: req.ip || null,
      device_info: ua,
      payload: { role: user.role, two_factor: Boolean(user.two_factor_enabled) }
    }).catch(() => {});

    if (!knownDevice) {
      await EnterpriseRecord.create({
        domain: 'notification',
        user_id: user.id,
        title: 'Pemberitahuan Keamanan: Login dari Perangkat Baru',
        status: 'unread',
        payload: { type: 'security_new_device', ip: req.ip || '-', device: ua.slice(0, 120) }
      }).catch(() => {});
    }

    await logActivity({
      actorId: user.id,
      actorRole: user.role,
      action: 'LOGIN',
      detail: { email: user.email, role: user.role },
      req
    });

    const userObj = user.toJSON();
    delete userObj.password;

    return res.status(200).json({
      success: true,
      message: 'Login berhasil.',
      token,
      csrf_token: csrfToken,
      user: userObj,
      must_change_password: user.must_change_password
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/logout
 */
async function logout(req, res, next) {
  try {
    if (req.user) {
      await logActivity({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'LOGOUT',
        req
      });
    }

    res.clearCookie('token', {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production'
    });

    return res.status(200).json({
      success: true,
      message: 'Berhasil keluar.'
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/auth/me
 */
async function me(req, res, next) {
  try {
    const userObj = req.user.toJSON();
    delete userObj.password;
    return res.status(200).json({
      success: true,
      data: userObj
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/auth/profile
 */
async function updateProfile(req, res, next) {
  try {
    const full_name = String(req.body.full_name || req.body.name || '').trim();
    const rawPhone = String(req.body.phone || req.body.whatsapp || '').trim();
    const user = req.user;

    if (full_name) user.full_name = full_name;
    if (rawPhone) {
      if (!isValidIndonesianPhone(rawPhone)) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Nomor WhatsApp tidak valid. Masukkan nomor seluler aktif 10-14 digit (contoh: 081234567890).'
        });
      }
      const cleanPhone = normalizePhone(rawPhone);
      if (cleanPhone && cleanPhone !== user.phone) {
        const exist = await User.findOne({ where: { phone: cleanPhone } });
        if (exist) {
          return res.status(409).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'Nomor telepon ini sudah digunakan akun lain.'
          });
        }
        user.phone = cleanPhone;
      }
    }

    await user.save();

    await logActivity({
      actorId: user.id,
      actorRole: user.role,
      action: 'UPDATE_PROFILE',
      detail: { updated_fields: { full_name, phone: rawPhone } },
      req
    });

    const userObj = user.toJSON();
    delete userObj.password;

    return res.status(200).json({
      success: true,
      message: 'Profil berhasil diperbarui.',
      data: userObj
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/auth/password
 */
async function changePassword(req, res, next) {
  try {
    const current_password = req.body.current_password || req.body.currentPassword;
    const new_password = req.body.new_password || req.body.newPassword;
    const user = req.user;

    if (!current_password || !new_password) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Password saat ini dan password baru wajib diisi.'
      });
    }

    const isMatch = await bcrypt.compare(current_password, user.password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Password saat ini tidak cocok.'
      });
    }

    const passError = validatePasswordStrength(new_password);
    if (passError) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: passError
      });
    }

    const salt = await bcrypt.genSalt(12);
    user.password = await bcrypt.hash(new_password, salt);
    user.must_change_password = false;
    await user.save();

    await logActivity({
      actorId: user.id,
      actorRole: user.role,
      action: 'UPDATE_PASSWORD',
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Password berhasil diperbarui.'
    });
  } catch (err) {
    next(err);
  }
}

function maskEmailAddress(emailStr) {
  const parts = String(emailStr || '').split('@');
  if (parts.length !== 2) return emailStr;
  const local = parts[0];
  if (local.length <= 2) return `${local[0] || '*'}***@${parts[1]}`;
  return `${local.slice(0, 2)}****${local.slice(-1)}@${parts[1]}`;
}

async function findUserByCampusIdentifier(rawIdentifier) {
  const cleanId = String(rawIdentifier || '').trim();
  if (!cleanId) return null;
  const cleanLower = cleanId.toLowerCase();
  const searchConditions = [
    { email: cleanLower },
    cleanLower.includes('@') ? null : { email: `${cleanLower}@student.polinela.ac.id` },
    cleanLower.includes('@') ? null : { email: `${cleanLower}@polinela.ac.id` },
    { identity_number: cleanId }
  ].filter(Boolean);

  return User.findOne({ where: { [Op.or]: searchConditions } });
}

/**
 * POST /api/auth/forgot-password
 * Step 1: Send 6-digit OTP to registered campus email (closes NPM+WA takeover hole!)
 */
async function forgotPassword(req, res, next) {
  try {
    const cleanId = String(req.body.identifier || req.body.email || '').trim();
    if (!cleanId) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Masukkan email kampus atau NPM/NIP Anda.'
      });
    }

    const user = await findUserByCampusIdentifier(cleanId);
    if (!user) {
      return res.status(404).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'Akun dengan email atau NPM/NIP tersebut tidak ditemukan.'
      });
    }

    if (user.role === 'admin') {
      return res.status(403).json({
        success: false,
        code: 'STAFF_RESET_RESTRICTED',
        message: 'Akun Admin/Pengelola tidak dapat reset mandiri. Hubungi Super Admin untuk mengatur ulang kata sandi Anda.'
      });
    }

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_INACTIVE',
        message: 'Akun Anda berstatus nonaktif. Hubungi pengelola lapangan.'
      });
    }

    const cleanEmail = String(user.email).trim().toLowerCase();
    // Jika Super Admin lupa sandi, kirim OTP ke surel pemulihan resmi pengelola (minsocpolinela@gmail.com)
    const deliveryEmail = user.role === 'superadmin'
      ? String(process.env.SUPERADMIN_RECOVERY_EMAIL || process.env.SMTP_USER || 'minsocpolinela@gmail.com').trim().toLowerCase()
      : cleanEmail;

    // Enforce hourly resend cap & progressive cooldown (60s -> 2m -> 3m -> 5m)
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentRecords = await EmailVerification.findAll({
      where: {
        email: cleanEmail,
        purpose: 'reset_password',
        created_at: { [Op.gte]: oneHourAgo }
      },
      order: [['created_at', 'DESC']]
    });

    const recentCount = recentRecords.length;
    if (recentCount >= OTP_MAX_SENDS_PER_HOUR) {
      const oldest = recentRecords[recentRecords.length - 1];
      const retryAfter = Math.max(1, Math.ceil((new Date(oldest.created_at).getTime() + 3600000 - Date.now()) / 1000));
      return res.status(429).json({
        success: false,
        code: 'OTP_HOURLY_LIMIT',
        retry_after_seconds: retryAfter,
        message: `Terlalu banyak permintaan kode. Coba lagi dalam ${formatWaitDurationIndo(retryAfter)}.`
      });
    }

    if (recentCount > 0) {
      const latest = recentRecords[0];
      const requiredCooldown = getRequiredCooldownSeconds(recentCount);
      const elapsedSec = Math.floor((Date.now() - new Date(latest.created_at).getTime()) / 1000);
      if (elapsedSec < requiredCooldown) {
        const retryAfter = requiredCooldown - elapsedSec;
        return res.status(429).json({
          success: false,
          code: 'OTP_COOLDOWN',
          retry_after_seconds: retryAfter,
          masked_email: maskEmailAddress(deliveryEmail),
          message: `Tunggu ${formatWaitDurationIndo(retryAfter)} untuk kirim ulang kode.`
        });
      }
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtpCode(cleanEmail, otpCode);
    const expiresAt = new Date(Date.now() + OTP_EXPIRES_MINUTES * 60 * 1000);

    await EmailVerification.update(
      { consumed_at: new Date() },
      { where: { email: cleanEmail, purpose: 'reset_password', consumed_at: null } }
    );

    const record = await EmailVerification.create({
      email: cleanEmail,
      purpose: 'reset_password',
      code_hash: codeHash,
      attempts: 0,
      expires_at: expiresAt,
      ip_address: req.ip || null
    });

    try {
      await sendPasswordResetOtpEmail({
        to: deliveryEmail,
        code: otpCode,
        expiresMinutes: OTP_EXPIRES_MINUTES
      });
    } catch (mailErr) {
      await record.destroy().catch(() => {});
      console.error('❌ [RESET OTP EMAIL ERROR]', mailErr);
      return res.status(mailErr.status || 503).json({
        success: false,
        code: 'EMAIL_SEND_FAILED',
        message: 'Gagal mengirim kode verifikasi. Silakan coba beberapa saat lagi.'
      });
    }

    const newSendCount = recentCount + 1;
    const nextCooldown = getRequiredCooldownSeconds(newSendCount);

    return res.status(200).json({
      success: true,
      message: user.role === 'superadmin'
        ? `Kode verifikasi Super Admin telah dikirim ke surel pemulihan resmi (${maskEmailAddress(deliveryEmail)}).`
        : 'Kode verifikasi telah dikirim ke email kampus Anda.',
      data: {
        masked_email: maskEmailAddress(deliveryEmail),
        expires_in_seconds: OTP_EXPIRES_MINUTES * 60,
        expires_at: expiresAt.toISOString(),
        cooldown_seconds: nextCooldown
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/forgot-password/verify-otp
 * Step 2: Verify 6-digit OTP and issue single-use reset_token
 */
async function verifyForgotPasswordOtp(req, res, next) {
  try {
    const cleanId = String(req.body.identifier || req.body.email || '').trim();
    const rawOtp = String(req.body.otp || req.body.otp_code || '').replace(/\D/g, '').trim();

    if (!cleanId) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Identitas akun wajib diisi.'
      });
    }
    if (!/^[0-9]{6}$/.test(rawOtp)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_OTP_FORMAT',
        message: 'Kode verifikasi harus berupa 6 digit angka.'
      });
    }

    const user = await findUserByCampusIdentifier(cleanId);
    if (!user || user.role !== 'user') {
      return res.status(404).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'Akun tidak ditemukan.'
      });
    }

    const cleanEmail = String(user.email).trim().toLowerCase();
    const record = await EmailVerification.findOne({
      where: {
        email: cleanEmail,
        purpose: 'reset_password',
        consumed_at: null
      },
      order: [['created_at', 'DESC']]
    });

    if (!record) {
      return res.status(400).json({
        success: false,
        code: 'OTP_NOT_FOUND',
        message: 'Belum ada kode verifikasi aktif. Silakan minta kode baru.'
      });
    }

    if (new Date() > new Date(record.expires_at)) {
      return res.status(400).json({
        success: false,
        code: 'OTP_EXPIRED',
        message: 'Kode sudah kedaluwarsa. Klik Kirim Ulang Kode.'
      });
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Terlalu banyak percobaan salah. Silakan kirim ulang kode baru.'
      });
    }

    const candidateHash = hashOtpCode(cleanEmail, rawOtp);
    if (!timingSafeCompareHex(record.code_hash, candidateHash)) {
      record.attempts = (record.attempts || 0) + 1;
      await record.save();
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - record.attempts);
      return res.status(400).json({
        success: false,
        code: 'INVALID_OTP',
        remaining_attempts: remaining,
        message:
          remaining > 0
            ? `Kode salah. Sisa percobaan: ${remaining} kali.`
            : 'Kode salah dan batas percobaan habis. Kirim ulang kode baru.'
      });
    }

    record.verified_at = new Date();
    await record.save();

    const resetToken = jwt.sign(
      {
        id: user.id,
        email: cleanEmail,
        vid: record.id,
        action: 'reset_password'
      },
      getJwtSecret(),
      { expiresIn: '15m' }
    );

    return res.status(200).json({
      success: true,
      message: 'Kode benar. Silakan buat kata sandi baru.',
      reset_token: resetToken,
      user: {
        id: user.id,
        full_name: user.full_name,
        category: user.category,
        masked_email: maskEmailAddress(cleanEmail)
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/reset-password
 * Step 3: Set new password using verified single-use reset_token
 */
async function resetPassword(req, res, next) {
  try {
    const { reset_token, new_password } = req.body;

    if (!reset_token || !new_password) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Token reset dan kata sandi baru wajib diisi.'
      });
    }

    // Verify token
    let decoded;
    try {
      decoded = jwt.verify(reset_token, getJwtSecret());
    } catch (err) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Sesi reset sandi telah kedaluwarsa. Silakan ulangi proses verifikasi.'
      });
    }

    if (decoded.action !== 'reset_password' || !decoded.vid) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Token reset sandi tidak valid.'
      });
    }

    const verificationRecord = await EmailVerification.findByPk(decoded.vid);
    if (!verificationRecord || !verificationRecord.verified_at || verificationRecord.consumed_at) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Sesi reset sandi sudah digunakan atau tidak valid. Silakan minta kode baru.'
      });
    }

    const passError = validatePasswordStrength(new_password);
    if (passError) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: passError
      });
    }

    const user = await User.findByPk(decoded.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'Pengguna tidak ditemukan.'
      });
    }

    const salt = await bcrypt.genSalt(12);
    user.password = await bcrypt.hash(new_password, salt);
    user.must_change_password = false;
    await user.save();

    // Mark OTP record single-use consumed
    verificationRecord.consumed_at = new Date();
    await verificationRecord.save();

    await logActivity({
      actorId: user.id,
      actorRole: user.role,
      action: 'RESET_PASSWORD_SELF',
      detail: { email: user.email },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Kata sandi Anda berhasil diperbarui. Silakan masuk menggunakan kata sandi baru.'
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  sendRegisterOtp,
  verifyRegisterOtp,
  register,
  login,
  logout,
  me,
  updateProfile,
  changePassword,
  forgotPassword,
  verifyForgotPasswordOtp,
  resetPassword,
  adminLogin: login // Alias for legacy /api/admin/login
};
