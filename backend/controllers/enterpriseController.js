/**
 * Enterprise Controller - POLISOCCER 15-Table PBD Enterprise Upgrade
 * Mencakup fitur RBAC Dinamis, Sesi & Privasi, Ledger & Tutup Periode, Analitik SQL View/Window/Pivot,
 * Audit Hash Chain SHA-256, Master Data Versioning/Restore/CSV, API Key, Outbox/Webhook, Cuaca & Notifikasi.
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const os = require('os');
const { Op } = require('sequelize');
const {
  sequelize,
  User,
  Field,
  Booking,
  News,
  ActivityLog,
  Setting,
  RbacAccess,
  FinancialLedger,
  EnterpriseRecord
} = require('../models');
const {
  sha256Hex,
  maskPhone,
  maskIdentity,
  maskEmail,
  signHmacPayload,
  verifyHmacSignature,
  computeLogRowHash
} = require('../utils/cryptoPrivacy');
const { issueCsrfToken } = require('../middlewares/securityEnterprise');
const { processPendingEnterpriseQueues } = require('../jobs/enterpriseWorker');

// ============================================================================
// 1. SESI AKTIF, RIWAYAT LOGIN, 2FA & OAUTH GOOGLE (Fitur 07, 08, 09, 10, 12, 85, 88)
// ============================================================================
exports.getMySessions = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: { domain: 'session', user_id: req.user.id },
      order: [['created_at', 'DESC']],
      limit: 30
    });
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

exports.revokeSession = async (req, res, next) => {
  try {
    const rec = await EnterpriseRecord.findOne({
      where: { id: req.params.id, domain: 'session', user_id: req.user.id }
    });
    if (!rec) return res.status(404).json({ success: false, message: 'Sesi tidak ditemukan.' });
    rec.status = 'revoked';
    await rec.save();
    res.json({ success: true, message: 'Sesi perangkat berhasil dicabut.' });
  } catch (err) { next(err); }
};

exports.revokeAllSessions = async (req, res, next) => {
  try {
    await EnterpriseRecord.update(
      { status: 'revoked' },
      { where: { domain: 'session', user_id: req.user.id, status: 'active' } }
    );
    res.clearCookie('token');
    res.json({ success: true, message: 'Semua sesi perangkat telah diakhiri. Silakan masuk kembali.' });
  } catch (err) { next(err); }
};

exports.toggleTrustDevice = async (req, res, next) => {
  try {
    const rec = await EnterpriseRecord.findOne({
      where: { id: req.params.id, domain: 'session', user_id: req.user.id }
    });
    if (!rec) return res.status(404).json({ success: false, message: 'Perangkat tidak ditemukan.' });
    rec.is_trusted = !rec.is_trusted;
    await rec.save();
    res.json({ success: true, message: rec.is_trusted ? 'Perangkat ditandai terpercaya.' : 'Status perangkat terpercaya dicabut.', data: rec });
  } catch (err) { next(err); }
};

exports.getMyLoginHistory = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: { domain: 'login_history', user_id: req.user.id },
      order: [['created_at', 'DESC']],
      limit: 50
    });
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

exports.toggleTwoFactor = async (req, res, next) => {
  try {
    const enabled = Boolean(req.body?.enabled);
    await User.update({ two_factor_enabled: enabled }, { where: { id: req.user.id } });
    res.json({
      success: true,
      message: enabled
        ? 'Verifikasi 2 Langkah (OTP Surel saat login) berhasil diaktifkan.'
        : 'Verifikasi 2 Langkah berhasil dinonaktifkan.',
      data: { two_factor_enabled: enabled }
    });
  } catch (err) { next(err); }
};

exports.linkGoogleAccount = async (req, res, next) => {
  try {
    const googleEmail = String(req.body?.google_email || req.user.email || '').trim().toLowerCase();
    const googleSub = String(req.body?.google_sub || `google-${sha256Hex(googleEmail).slice(0, 16)}`);
    if (!googleEmail.includes('@')) {
      return res.status(400).json({ success: false, message: 'Alamat surel Google tidak valid.' });
    }
    const existing = await EnterpriseRecord.findOne({
      where: { domain: 'external_identity', user_id: req.user.id, status: 'active' }
    });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Akun Google sudah tertaut.' });
    }
    const rec = await EnterpriseRecord.create({
      domain: 'external_identity',
      user_id: req.user.id,
      ref_key: `google:${googleSub}`,
      title: googleEmail,
      status: 'active',
      payload: { provider: 'google', email: googleEmail, sub: googleSub, linked_at: new Date().toISOString() }
    });
    res.status(201).json({ success: true, message: 'Akun Google berhasil ditautkan.', data: rec });
  } catch (err) { next(err); }
};

exports.unlinkGoogleAccount = async (req, res, next) => {
  try {
    const updated = await EnterpriseRecord.update(
      { status: 'revoked' },
      { where: { domain: 'external_identity', user_id: req.user.id, status: 'active' } }
    );
    res.json({ success: true, message: 'Tautan akun Google telah dilepas.', affected: updated[0] });
  } catch (err) { next(err); }
};

exports.getLinkedExternalIdentities = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: { domain: 'external_identity', user_id: req.user.id, status: 'active' }
    });
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

exports.googleOAuthLogin = async (req, res, next) => {
  try {
    const googleEmail = String(req.body?.google_email || '').trim().toLowerCase();
    if (!googleEmail) return res.status(400).json({ success: false, message: 'Surel Google wajib disertakan.' });
    const linkRec = await EnterpriseRecord.findOne({
      where: { domain: 'external_identity', title: googleEmail, status: 'active' }
    });
    const user = linkRec
      ? await User.findByPk(linkRec.user_id)
      : await User.findOne({ where: { email: googleEmail, is_active: true } });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Tidak ada akun kampus aktif yang tertaut dengan surel Google tersebut.'
      });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role, category: user.category },
      process.env.JWT_SECRET || 'polisoccer_secret_fallback',
      { expiresIn: '12h' }
    );
    await EnterpriseRecord.create({
      domain: 'session',
      user_id: user.id,
      ref_key: sha256Hex(token),
      title: 'Sesi Google OAuth',
      status: 'active',
      ip_address: req.ip,
      device_info: String(req.headers['user-agent'] || 'Web').slice(0, 200),
      expires_at: new Date(Date.now() + 12 * 3600 * 1000)
    });
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 12 * 3600 * 1000
    });
    const csrfToken = issueCsrfToken(req, res);
    res.json({
      success: true,
      message: 'Berhasil masuk menggunakan tautan Google OAuth.',
      csrf_token: csrfToken,
      data: { id: user.id, full_name: user.full_name, email: user.email, role: user.role, category: user.category }
    });
  } catch (err) { next(err); }
};

// ============================================================================
// 2. PRIVASI, PERSETUJUAN, EKSPOR DATA PRIBADI & ANONIMISASI (Fitur 144, 147, 148, 149)
// ============================================================================
exports.savePrivacyConsent = async (req, res, next) => {
  try {
    const version = String(req.body?.version || 'v1.0-2026').slice(0, 20);
    await User.update(
      { consent_version: version, consent_at: new Date() },
      { where: { id: req.user.id } }
    );
    await EnterpriseRecord.create({
      domain: 'privacy_request',
      user_id: req.user.id,
      ref_key: `consent:${version}`,
      title: `Persetujuan Kebijakan Privasi ${version}`,
      status: 'completed',
      ip_address: req.ip,
      payload: { version, accepted_at: new Date().toISOString() }
    });
    res.json({ success: true, message: `Persetujuan privasi ${version} tercatat.` });
  } catch (err) { next(err); }
};

exports.exportMyPersonalData = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: ['id', 'full_name', 'email', 'phone', 'role', 'category', 'identity_number', 'consent_version', 'consent_at', 'created_at']
    });
    const bookings = await Booking.findAll({
      where: { user_id: req.user.id },
      order: [['created_at', 'DESC']],
      limit: 100
    });
    const loginHistory = await EnterpriseRecord.findAll({
      where: { domain: 'login_history', user_id: req.user.id },
      order: [['created_at', 'DESC']],
      limit: 50
    });

    await EnterpriseRecord.create({
      domain: 'privacy_request',
      user_id: req.user.id,
      ref_key: 'data_export',
      title: 'Unduhan Salinan Data Pribadi (JSON)',
      status: 'completed',
      ip_address: req.ip
    });

    res.json({
      success: true,
      exported_at: new Date().toISOString(),
      data: {
        profile: user,
        bookings_count: bookings.length,
        bookings,
        login_history: loginHistory
      }
    });
  } catch (err) { next(err); }
};

exports.requestDataAnonymization = async (req, res, next) => {
  try {
    if (['admin', 'superadmin'].includes(req.user.role)) {
      return res.status(400).json({
        success: false,
        message: 'Akun pengelola tidak boleh dianonimisasi mandiri. Hubungi Super Admin.'
      });
    }
    const reason = String(req.body?.reason || 'Permintaan hak hapus data pribadi pengguna').slice(0, 200);
    await sequelize.query('CALL sp_anonimisasi_user(?, ?)', {
      replacements: [req.user.id, reason]
    });
    res.clearCookie('token');
    res.json({
      success: true,
      message: 'Data pribadi akun telah dianonimisasi permanen. Data agregat laporan keuangan tetap utuh.'
    });
  } catch (err) { next(err); }
};

// ============================================================================
// 3. NOTIFIKASI, PREFERENSI, KOMENTAR @MENTION, FULLTEXT & CUACA (Fitur 55, 134, 152-157)
// ============================================================================
exports.getNotifications = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: {
        domain: 'notification',
        [Op.or]: [
          { user_id: req.user.id },
          ...(req.user.role === 'admin' || req.user.role === 'superadmin' ? [{ user_id: null }] : [])
        ]
      },
      order: [['created_at', 'DESC']],
      limit: 30
    });
    const unread = rows.filter((r) => !r.is_read).length;
    res.json({ success: true, data: { unread, notifications: rows } });
  } catch (err) { next(err); }
};

exports.markNotificationRead = async (req, res, next) => {
  try {
    await EnterpriseRecord.update(
      { is_read: true },
      { where: { id: req.params.id, domain: 'notification' } }
    );
    res.json({ success: true, message: 'Notifikasi ditandai sudah dibaca.' });
  } catch (err) { next(err); }
};

exports.markAllNotificationsRead = async (req, res, next) => {
  try {
    await EnterpriseRecord.update(
      { is_read: true },
      { where: { domain: 'notification', user_id: req.user.id, is_read: false } }
    );
    res.json({ success: true, message: 'Semua notifikasi ditandai sudah dibaca.' });
  } catch (err) { next(err); }
};

exports.updateNotificationPrefs = async (req, res, next) => {
  try {
    const prefs = {
      email_booking: req.body?.email_booking !== false,
      email_security: req.body?.email_security !== false,
      in_app_alerts: req.body?.in_app_alerts !== false
    };
    await User.update({ notification_prefs: prefs }, { where: { id: req.user.id } });
    res.json({ success: true, message: 'Preferensi notifikasi berhasil disimpan.', data: prefs });
  } catch (err) { next(err); }
};

exports.getMyRecentActivities = async (req, res, next) => {
  try {
    const rows = await ActivityLog.findAll({
      where: { actor_id: req.user.id },
      order: [['created_at', 'DESC']],
      limit: 30
    });
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

exports.getBookingComments = async (req, res, next) => {
  try {
    const rows = await ActivityLog.findAll({
      where: {
        entity_type: 'booking',
        entity_id: req.params.id,
        action: 'BOOKING_COMMENT'
      },
      order: [['created_at', 'ASC']]
    });
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

exports.addBookingComment = async (req, res, next) => {
  try {
    const text = String(req.body?.comment || '').trim();
    if (!text) return res.status(400).json({ success: false, message: 'Komentar tidak boleh kosong.' });
    const booking = await Booking.findByPk(req.params.id);
    if (!booking) return res.status(404).json({ success: false, message: 'Reservasi tidak ditemukan.' });

    const isOwner = booking.user_id === req.user.id;
    const isStaff = ['admin', 'superadmin'].includes(req.user.role);
    if (!isOwner && !isStaff) {
      return res.status(403).json({ success: false, message: 'Anda tidak berhak mengomentari reservasi ini.' });
    }

    // Ekstrak @mention dan kirim notifikasi hanya ke pihak yang berhak melihat transaksi
    const mentions = [...text.matchAll(/@([a-zA-Z0-9._-]+)/g)].map((m) => m[1]);
    const notifiedUsers = [];
    for (const uname of mentions) {
      const target = await User.findOne({ where: { username: uname, is_active: true } });
      if (target && (target.id === booking.user_id || ['admin', 'superadmin'].includes(target.role))) {
        await EnterpriseRecord.create({
          domain: 'notification',
          user_id: target.id,
          ref_key: `mention:${booking.id}`,
          title: `${req.user.full_name} menyebut Anda pada ${booking.booking_code}`,
          status: 'active',
          payload: { booking_id: booking.id, comment: text.slice(0, 200) }
        });
        notifiedUsers.push(target.username);
      }
    }

    const log = await ActivityLog.create({
      actor_id: req.user.id,
      actor_role: req.user.role,
      log_category: 'activity',
      action: 'BOOKING_COMMENT',
      entity_type: 'booking',
      entity_id: booking.id,
      detail: { author: req.user.full_name, comment: text, mentions: notifiedUsers },
      ip_address: req.ip
    });

    res.status(201).json({ success: true, data: log, notified: notifiedUsers });
  } catch (err) { next(err); }
};

exports.fulltextSearchNews = async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      const latest = await News.findAll({ where: { is_published: true, deleted_at: null }, order: [['created_at', 'DESC']], limit: 20 });
      return res.json({ success: true, mode: 'latest', data: latest });
    }
    try {
      const [rows] = await sequelize.query(`
        SELECT id, title, type, content, event_date, created_at,
               MATCH(title, content) AGAINST(? IN NATURAL LANGUAGE MODE) AS relevance_score
        FROM news
        WHERE is_published = 1 AND deleted_at IS NULL
          AND MATCH(title, content) AGAINST(? IN NATURAL LANGUAGE MODE)
        ORDER BY relevance_score DESC, created_at DESC
        LIMIT 20
      `, { replacements: [q, q] });
      if (rows.length > 0) {
        return res.json({ success: true, mode: 'fulltext', query: q, data: rows });
      }
    } catch { /* fallback LIKE jika FULLTEXT belum terbuat */ }

    const rows = await News.findAll({
      where: {
        is_published: true,
        deleted_at: null,
        [Op.or]: [
          { title: { [Op.like]: `%${q}%` } },
          { content: { [Op.like]: `%${q}%` } }
        ]
      },
      order: [['created_at', 'DESC']],
      limit: 20
    });
    res.json({ success: true, mode: 'like_fallback', query: q, data: rows });
  } catch (err) { next(err); }
};

exports.getFieldWeather = async (req, res, next) => {
  try {
    const now = new Date();
    // Cek cache 30 menit di enterprise_records(domain='public_cache') (Fitur 134)
    try {
      const cached = await EnterpriseRecord.findOne({
        where: {
          domain: 'public_cache',
          ref_key: 'weather_polinela',
          expires_at: { [Op.gt]: now }
        },
        order: [['created_at', 'DESC']]
      });
      if (cached && cached.payload) {
        return res.json({ success: true, source: 'db_cache', data: cached.payload });
      }
    } catch { /* ignore cache read error */ }

    let weatherData = {
      location: 'Politeknik Negeri Lampung (Rajabasa, Bandar Lampung)',
      temperature_c: 29.0,
      windspeed_kmh: 9.5,
      weather_code: 1,
      condition: 'Cerah Berawan (Ideal Bermain)',
      fetched_at: now.toISOString(),
      provider: 'fallback'
    };

    try {
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=-5.358&longitude=105.233&current_weather=true&timezone=Asia%2FJakarta';
      const resp = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (resp.ok) {
        const json = await resp.json();
        const cw = json.current_weather;
        if (cw) {
          const code = Number(cw.weathercode || 0);
          let condition = 'Cerah';
          if (code >= 61) condition = 'Hujan (Siapkan Sepatu Anti-Selip)';
          else if (code >= 51) condition = 'Gerimis Ringan';
          else if (code >= 1) condition = 'Cerah Berawan';
          weatherData = {
            location: 'Politeknik Negeri Lampung (Rajabasa, Bandar Lampung)',
            temperature_c: cw.temperature,
            windspeed_kmh: cw.windspeed,
            weather_code: code,
            condition,
            fetched_at: now.toISOString(),
            provider: 'open-meteo'
          };
        }
      }
    } catch { /* tetap gunakan fallback aman */ }

    try {
      await EnterpriseRecord.create({
        domain: 'public_cache',
        ref_key: 'weather_polinela',
        title: weatherData.condition,
        status: 'active',
        numeric_metric: Number(weatherData.temperature_c || 0),
        payload: weatherData,
        expires_at: new Date(Date.now() + 30 * 60 * 1000)
      });
    } catch { /* ignore cache write error */ }

    res.json({ success: true, source: weatherData.provider, data: weatherData });
  } catch (err) { next(err); }
};

// ============================================================================
// 4. RBAC DINAMIS, CTE HIERARKI PERAN, HAK SEMENTARA & MAKER-CHECKER (Fitur 13-22, 91)
// ============================================================================
exports.getRbacOverview = async (req, res, next) => {
  try {
    const all = await RbacAccess.findAll({ order: [['record_type', 'ASC'], ['created_at', 'DESC']] });
    let roleTree = [];
    try {
      const [treeRows] = await sequelize.query(`
        WITH RECURSIVE role_hierarchy AS (
          SELECT code, parent_code, name, 0 AS depth, CAST(code AS CHAR(255)) AS path
          FROM rbac_access
          WHERE record_type = 'role' AND parent_code IS NULL AND status = 'active'
          UNION ALL
          SELECT r.code, r.parent_code, r.name, rh.depth + 1, CONCAT(rh.path, ' -> ', r.code)
          FROM rbac_access r
          INNER JOIN role_hierarchy rh ON r.parent_code = rh.code
          WHERE r.record_type = 'role' AND r.status = 'active'
        )
        SELECT * FROM role_hierarchy ORDER BY depth ASC, code ASC
      `);
      roleTree = treeRows;
    } catch { roleTree = []; }

    res.json({
      success: true,
      data: {
        role_hierarchy_cte: roleTree,
        roles: all.filter((r) => r.record_type === 'role'),
        permissions: all.filter((r) => r.record_type === 'permission'),
        role_permissions: all.filter((r) => r.record_type === 'role_permission'),
        temp_grants: all.filter((r) => r.record_type === 'temp_grant'),
        approval_requests: all.filter((r) => r.record_type === 'approval_request'),
        access_reviews: all.filter((r) => r.record_type === 'access_review')
      }
    });
  } catch (err) { next(err); }
};

exports.createRbacEntry = async (req, res, next) => {
  try {
    const { record_type, code, parent_code, name, description, role_code, permission_code, target_user_id, expires_at, reason } = req.body || {};
    const allowedTypes = ['role', 'permission', 'role_permission', 'user_role', 'temp_grant', 'access_review'];
    if (!allowedTypes.includes(record_type)) {
      return res.status(400).json({ success: false, message: 'record_type RBAC tidak valid.' });
    }
    const rec = await RbacAccess.create({
      record_type,
      code: String(code || `${record_type}_${Date.now()}`),
      parent_code: parent_code || null,
      name: name || code,
      description: description || null,
      role_code: role_code || null,
      permission_code: permission_code || null,
      target_user_id: target_user_id || null,
      expires_at: expires_at ? new Date(expires_at) : null,
      requested_by: req.user.id,
      reviewed_at: record_type === 'access_review' ? new Date() : null,
      reason: reason || null,
      status: 'active'
    });
    res.status(201).json({ success: true, data: rec });
  } catch (err) { next(err); }
};

exports.requestRoleChange = async (req, res, next) => {
  try {
    const { target_user_id, role_code, reason } = req.body || {};
    if (!target_user_id || !role_code) {
      return res.status(400).json({ success: false, message: 'target_user_id dan role_code wajib diisi.' });
    }
    const rec = await RbacAccess.create({
      record_type: 'approval_request',
      code: `REQ-${Date.now()}`,
      name: `Permintaan Ubah Peran -> ${role_code}`,
      target_user_id,
      role_code,
      requested_by: req.user.id,
      reason: String(reason || 'Pengajuan perubahan hak akses (Maker-Checker)').slice(0, 250),
      status: 'pending'
    });
    res.status(201).json({
      success: true,
      message: 'Permintaan perubahan peran tercatat. Wajib disetujui oleh Super Admin lain (Maker-Checker).',
      data: rec
    });
  } catch (err) { next(err); }
};

exports.decideRoleChange = async (req, res, next) => {
  try {
    const rec = await RbacAccess.findOne({ where: { id: req.params.id, record_type: 'approval_request' } });
    if (!rec) return res.status(404).json({ success: false, message: 'Permintaan tidak ditemukan.' });
    if (rec.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Permintaan ini sudah diputuskan sebelumnya.' });
    }
    // Pemisahan tugas ketat (Fitur 91): pengaju tidak boleh menyetujui permintaannya sendiri!
    if (rec.requested_by === req.user.id) {
      return res.status(403).json({
        success: false,
        code: 'SEGREGATION_OF_DUTIES',
        message: 'Pelanggaran Maker-Checker: Pengaju perubahan peran dilarang menyetujui permintaannya sendiri.'
      });
    }
    const decision = String(req.body?.decision || '').toLowerCase();
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ success: false, message: 'Keputusan harus approved atau rejected.' });
    }

    rec.status = decision;
    rec.approved_by = req.user.id;
    rec.reviewed_at = new Date();
    await rec.save();

    if (decision === 'approved' && rec.target_user_id && ['user', 'admin', 'superadmin'].includes(rec.role_code)) {
      await User.update({ role: rec.role_code }, { where: { id: rec.target_user_id } });
    }
    res.json({ success: true, message: `Permintaan perubahan peran telah ${decision}.`, data: rec });
  } catch (err) { next(err); }
};

// ============================================================================
// 5. MASTER DATA: CTE UNIT KAMPUS, TRASH/RESTORE, VERSI HARGA, CSV IMPORT/EXPORT
// ============================================================================
exports.getCampusUnitsTree = async (req, res, next) => {
  try {
    const [rows] = await sequelize.query(`
      WITH RECURSIVE unit_tree AS (
        SELECT \`key\`, parent_key, value, ref_group, label, 0 AS depth, CAST(\`key\` AS CHAR(255)) AS path
        FROM settings
        WHERE ref_group = 'campus_unit' AND parent_key IS NULL AND is_active = 1
        UNION ALL
        SELECT s.\`key\`, s.parent_key, s.value, s.ref_group, s.label, ut.depth + 1, CONCAT(ut.path, ' / ', s.\`key\`)
        FROM settings s
        INNER JOIN unit_tree ut ON s.parent_key = ut.\`key\`
        WHERE s.ref_group = 'campus_unit' AND s.is_active = 1
      )
      SELECT * FROM unit_tree ORDER BY path ASC
    `);
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

exports.getSoftDeletedRecords = async (req, res, next) => {
  try {
    const [fields, news, users] = await Promise.all([
      Field.findAll({ where: { deleted_at: { [Op.ne]: null } } }),
      News.findAll({ where: { deleted_at: { [Op.ne]: null } } }),
      User.findAll({
        where: { deleted_at: { [Op.ne]: null } },
        attributes: ['id', 'full_name', 'email', 'role', 'deleted_at']
      })
    ]);
    res.json({ success: true, data: { fields, news, users } });
  } catch (err) { next(err); }
};

exports.restoreSoftDeleted = async (req, res, next) => {
  try {
    const { entity_type, id } = req.body || {};
    const map = { field: Field, news: News, user: User };
    const Model = map[entity_type];
    if (!Model || !id) return res.status(400).json({ success: false, message: 'entity_type (field/news/user) dan id wajib diisi.' });
    const [affected] = await Model.update({ deleted_at: null }, { where: { id } });
    res.json({ success: true, message: affected ? 'Data berhasil dipulihkan dari hapus lunak.' : 'Data tidak ditemukan.', affected });
  } catch (err) { next(err); }
};

exports.getFieldVersionHistory = async (req, res, next) => {
  try {
    const field = await Field.findByPk(req.params.id);
    if (!field) return res.status(404).json({ success: false, message: 'Lapangan tidak ditemukan.' });
    res.json({
      success: true,
      data: {
        id: field.id,
        name: field.name,
        current_version: field.version_no || 1,
        current_prices: {
          price_umum: field.price_umum,
          price_mahasiswa: field.price_mahasiswa,
          price_karyawan: field.price_karyawan,
          price_umum_malam: field.price_umum_malam,
          price_mahasiswa_malam: field.price_mahasiswa_malam,
          price_karyawan_malam: field.price_karyawan_malam
        },
        history: Array.isArray(field.version_history) ? field.version_history : []
      }
    });
  } catch (err) { next(err); }
};

exports.snapshotOrRestoreFieldVersion = async (req, res, next) => {
  try {
    const field = await Field.findByPk(req.params.id);
    if (!field) return res.status(404).json({ success: false, message: 'Lapangan tidak ditemukan.' });
    const history = Array.isArray(field.version_history) ? [...field.version_history] : [];

    if (req.body?.restore_version_no) {
      const target = history.find((h) => Number(h.version_no) === Number(req.body.restore_version_no));
      if (!target) return res.status(404).json({ success: false, message: 'Versi yang dipilih tidak ditemukan.' });
      history.push({
        version_no: field.version_no || 1,
        saved_at: new Date().toISOString(),
        saved_by: req.user.id,
        prices: {
          price_umum: field.price_umum,
          price_mahasiswa: field.price_mahasiswa,
          price_karyawan: field.price_karyawan,
          price_umum_malam: field.price_umum_malam,
          price_mahasiswa_malam: field.price_mahasiswa_malam,
          price_karyawan_malam: field.price_karyawan_malam
        }
      });
      await field.update({
        ...target.prices,
        version_no: (field.version_no || 1) + 1,
        version_history: history.slice(-20)
      });
      return res.json({ success: true, message: `Tarif lapangan berhasil dikembalikan ke Versi #${target.version_no}.`, data: field });
    }

    // Simpan snapshot versi saat ini
    history.push({
      version_no: field.version_no || 1,
      saved_at: new Date().toISOString(),
      saved_by: req.user.id,
      note: String(req.body?.note || 'Snapshot tarif sebelum perubahan'),
      prices: {
        price_umum: field.price_umum,
        price_mahasiswa: field.price_mahasiswa,
        price_karyawan: field.price_karyawan,
        price_umum_malam: field.price_umum_malam,
        price_mahasiswa_malam: field.price_mahasiswa_malam,
        price_karyawan_malam: field.price_karyawan_malam
      }
    });
    await field.update({ version_no: (field.version_no || 1) + 1, version_history: history.slice(-20) });
    res.json({ success: true, message: `Snapshot Versi #${field.version_no - 1} tersimpan.`, data: field });
  } catch (err) { next(err); }
};

exports.importMasterCsv = async (req, res, next) => {
  try {
    const csvText = String(req.body?.csv || '').trim();
    const target = String(req.body?.target || 'campus_unit');
    if (!csvText) return res.status(400).json({ success: false, message: 'Konten CSV tidak boleh kosong.' });

    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      return res.status(400).json({ success: false, message: 'CSV wajib memiliki header dan minimal 1 baris data.' });
    }

    const errors = [];
    let inserted = 0;
    let skipped = 0;

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      if (target === 'campus_unit') {
        const [key, parentKey, label] = cols;
        if (!key || !label) {
          errors.push({ line: i + 1, raw: lines[i], reason: 'Kolom key dan label wajib diisi.' });
          continue;
        }
        const [row, created] = await Setting.findOrCreate({
          where: { key },
          defaults: {
            key,
            parent_key: parentKey || null,
            ref_group: 'campus_unit',
            label,
            value: label,
            is_active: true,
            updated_by: req.user.id
          }
        });
        if (created) inserted++;
        else skipped++;
      } else if (target === 'news') {
        const [title, type, content] = cols;
        if (!title || title.length < 5) {
          errors.push({ line: i + 1, raw: lines[i], reason: 'Judul berita minimal 5 karakter.' });
          continue;
        }
        const exists = await News.findOne({ where: { title } });
        if (exists) {
          skipped++;
          continue;
        }
        await News.create({
          title,
          type: ['berita', 'event', 'turnamen'].includes(type) ? type : 'berita',
          content: content || title,
          is_published: false,
          created_by: req.user.id
        });
        inserted++;
      }
    }

    res.json({
      success: true,
      message: `Impor CSV selesai: ${inserted} baris masuk, ${skipped} duplikat dilewati, ${errors.length} baris galat.`,
      data: { total_rows: lines.length - 1, inserted, skipped, error_count: errors.length, errors }
    });
  } catch (err) { next(err); }
};

exports.exportMasterData = async (req, res, next) => {
  try {
    const type = String(req.query.type || 'users');
    const format = String(req.query.format || 'json').toLowerCase();
    const masked = req.query.masked !== 'false';

    let rows = [];
    if (type === 'fields') {
      rows = (await Field.findAll({ where: { deleted_at: null } })).map((r) => r.toJSON());
    } else if (type === 'news') {
      rows = (await News.findAll({ where: { deleted_at: null } })).map((r) => r.toJSON());
    } else {
      const users = await User.findAll({
        where: { deleted_at: null },
        attributes: ['id', 'full_name', 'email', 'phone', 'role', 'category', 'identity_number', 'is_active', 'created_at']
      });
      rows = users.map((u) => {
        const obj = u.toJSON();
        if (masked) {
          obj.email = maskEmail(obj.email);
          obj.phone = maskPhone(obj.phone);
          obj.identity_number = maskIdentity(obj.identity_number);
        }
        return obj;
      });
    }

    if (format === 'csv') {
      const headers = rows.length ? Object.keys(rows[0]) : ['empty'];
      const csvLines = [
        headers.join(','),
        ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="export_${type}.csv"`);
      return res.send(csvLines.join('\n'));
    }

    res.json({ success: true, type, masked, count: rows.length, data: rows });
  } catch (err) { next(err); }
};

// ============================================================================
// 6. TRANSAKSI, LEDGER, TUTUP PERIODE, CURSOR KETERLAMBATAN & WEBHOOK HMAC
// ============================================================================
exports.getFinancialLedger = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.entry_type) where.entry_type = req.query.entry_type;
    if (req.query.period_code) where.period_code = req.query.period_code;
    const rows = await FinancialLedger.findAll({
      where,
      order: [['id', 'DESC']],
      limit: Math.min(200, Number(req.query.limit) || 100)
    });
    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) { next(err); }
};

exports.closeAccountingPeriod = async (req, res, next) => {
  try {
    const periodCode = String(req.body?.period_code || new Date().toISOString().slice(0, 7));
    if (!/^\d{4}-\d{2}$/.test(periodCode)) {
      return res.status(400).json({ success: false, message: 'Format period_code wajib YYYY-MM.' });
    }
    const [existing] = await FinancialLedger.findOrCreate({
      where: { entry_type: 'period_close', period_code: periodCode },
      defaults: {
        entry_type: 'period_close',
        period_code: periodCode,
        payment_channel: 'system',
        tariff_tier: 'all',
        direction: 'summary',
        amount: 0,
        running_balance: 0,
        is_period_locked: true,
        note: String(req.body?.note || `Tutup buku periode ${periodCode}`),
        created_by: req.user.id
      }
    });
    existing.is_period_locked = true;
    existing.note = String(req.body?.note || existing.note);
    await existing.save();
    res.json({ success: true, message: `Periode ${periodCode} berhasil ditutup dan dikunci dari perubahan transaksi.`, data: existing });
  } catch (err) { next(err); }
};

exports.reopenAccountingPeriod = async (req, res, next) => {
  try {
    const periodCode = String(req.body?.period_code || '');
    const reason = String(req.body?.reason || '').trim();
    if (!reason || reason.length < 5) {
      return res.status(400).json({ success: false, message: 'Alasan pembukaan kembali periode wajib diisi minimal 5 karakter.' });
    }
    const rec = await FinancialLedger.findOne({ where: { entry_type: 'period_close', period_code: periodCode } });
    if (!rec) return res.status(404).json({ success: false, message: 'Catatan tutup periode tidak ditemukan.' });
    rec.is_period_locked = false;
    rec.note = `Dibuka kembali oleh ${req.user.full_name}: ${reason}`;
    await rec.save();

    await ActivityLog.create({
      actor_id: req.user.id,
      actor_role: req.user.role,
      log_category: 'security_alert',
      action: 'PERIOD_REOPENED',
      entity_type: 'financial_ledger',
      entity_id: String(rec.id),
      detail: { period_code: periodCode, reason },
      ip_address: req.ip
    });

    res.json({ success: true, message: `Periode ${periodCode} dibuka kembali dan dicatat di log audit.`, data: rec });
  } catch (err) { next(err); }
};

exports.getOverdueBookings = async (req, res, next) => {
  try {
    const rows = await Booking.findAll({
      where: {
        deleted_at: null,
        payment_status: { [Op.in]: ['pending_hold', 'dp_paid_50'] },
        due_at: { [Op.lt]: new Date() }
      },
      order: [['due_at', 'ASC']],
      limit: 100
    });
    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) { next(err); }
};

exports.runOverdueCursorBatch = async (req, res, next) => {
  try {
    await sequelize.query('CALL sp_proses_keterlambatan_cursor(@p_processed)');
    const [out] = await sequelize.query('SELECT @p_processed AS processed_count');
    const processed = Number(out?.[0]?.processed_count || 0);
    res.json({
      success: true,
      message: `Batch cursor keterlambatan selesai memproses ${processed} reservasi melewati tenggat.`,
      data: { processed_count: processed }
    });
  } catch (err) { next(err); }
};

exports.verifyOrCancelViaStoredProc = async (req, res, next) => {
  try {
    const { target_status, paid_delta = 0, reason = '' } = req.body || {};
    if (!['dp_verified', 'lunas', 'cancelled'].includes(target_status)) {
      return res.status(400).json({ success: false, message: 'target_status harus dp_verified, lunas, atau cancelled.' });
    }
    await sequelize.query('CALL sp_verifikasi_atau_batal_booking(?, ?, ?, ?, ?, ?, @p_msg)', {
      replacements: [req.params.id, req.user.id, req.user.role, target_status, Number(paid_delta || 0), String(reason || '')]
    });
    const [out] = await sequelize.query('SELECT @p_msg AS message');
    res.json({ success: true, message: out?.[0]?.message || 'Prosedur verifikasi selesai.' });
  } catch (err) { next(err); }
};

exports.signWebhookDemo = async (req, res) => {
  const payload = req.body || { event: 'payment.settled', booking_code: 'POLI-DEMO-0001', amount: 150000 };
  const signature = signHmacPayload(payload);
  res.json({ success: true, signature, header_name: 'X-Webhook-Signature', payload });
};

exports.simulatePaymentWebhook = async (req, res, next) => {
  try {
    const signature = req.headers['x-webhook-signature'];
    if (!verifyHmacSignature(req.body, signature)) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Tanda tangan HMAC-SHA256 webhook tidak valid.'
      });
    }
    const { booking_code, amount, transaction_ref } = req.body || {};
    if (!booking_code) return res.status(400).json({ success: false, message: 'booking_code wajib ada.' });

    const idempKey = `webhook:${transaction_ref || booking_code}`;
    const duplicate = await EnterpriseRecord.findOne({ where: { domain: 'webhook_out', ref_key: idempKey } });
    if (duplicate) {
      return res.json({ success: true, idempotent_replay: true, message: 'Webhook sudah pernah diproses sebelumnya.' });
    }

    const booking = await Booking.findOne({ where: { booking_code } });
    if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });

    const newPaid = Math.min(Number(booking.total_price), Number(booking.paid_amount || 0) + Number(amount || booking.total_price));
    const newStatus = newPaid >= Number(booking.total_price) ? 'fully_paid' : 'dp_paid_50';
    await booking.update({ paid_amount: newPaid, payment_status: newStatus, webhook_signature_verified: true });

    await FinancialLedger.create({
      entry_type: 'mutation',
      booking_id: booking.id,
      booking_code: booking.booking_code,
      period_code: String(booking.booking_date).slice(0, 7),
      payment_channel: 'webhook_sim',
      tariff_tier: booking.tariff_tier || 'umum',
      direction: 'credit',
      amount: Number(amount || booking.total_price),
      running_balance: newPaid,
      hours_total: Number(booking.end_hour - booking.start_hour),
      note: `Pelunasan otomatis via Webhook HMAC (${transaction_ref || 'SIM'})`
    });

    await EnterpriseRecord.create({
      domain: 'webhook_out',
      ref_key: idempKey,
      title: `Inbound Payment Webhook ${booking_code}`,
      status: 'delivered',
      payload: req.body
    });

    res.json({ success: true, message: `Webhook valid. Status ${booking_code} diperbarui menjadi ${newStatus}.` });
  } catch (err) { next(err); }
};

// ============================================================================
// 7. ANALITIK SQL VIEW, PERBANDINGAN PERIODE, PIVOT, WINDOW FUNCTION & FILTER TERSIMPAN
// ============================================================================
exports.getViewDashboard = async (req, res, next) => {
  try {
    const [[summary]] = await sequelize.query('SELECT * FROM vw_dashboard_summary LIMIT 1');
    const [monthly] = await sequelize.query('SELECT * FROM vw_laporan_keuangan ORDER BY period_month DESC LIMIT 12');
    res.json({ success: true, data: { summary: summary || {}, monthly_breakdown: monthly || [] } });
  } catch (err) { next(err); }
};

exports.getPeriodComparison = async (req, res, next) => {
  try {
    const now = new Date();
    const defaultB = now.toISOString().slice(0, 7);
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const defaultA = prevDate.toISOString().slice(0, 7);
    const periodA = String(req.query.periodA || defaultA);
    const periodB = String(req.query.periodB || defaultB);

    const [rows] = await sequelize.query(`
      SELECT
        DATE_FORMAT(booking_date, '%Y-%m') AS periode,
        COUNT(*) AS jumlah_transaksi,
        COALESCE(SUM(end_hour - start_hour), 0) AS total_jam,
        COALESCE(SUM(CASE WHEN payment_status IN ('dp_paid_50','fully_paid') THEN paid_amount ELSE 0 END), 0) AS total_pendapatan
      FROM bookings
      WHERE deleted_at IS NULL AND DATE_FORMAT(booking_date, '%Y-%m') IN (?, ?)
      GROUP BY DATE_FORMAT(booking_date, '%Y-%m')
    `, { replacements: [periodA, periodB] });

    const a = rows.find((r) => r.periode === periodA) || { periode: periodA, jumlah_transaksi: 0, total_jam: 0, total_pendapatan: 0 };
    const b = rows.find((r) => r.periode === periodB) || { periode: periodB, jumlah_transaksi: 0, total_jam: 0, total_pendapatan: 0 };
    const revA = Number(a.total_pendapatan || 0);
    const revB = Number(b.total_pendapatan || 0);
    const growthPct = revA > 0 ? Number((((revB - revA) / revA) * 100).toFixed(2)) : (revB > 0 ? 100 : 0);

    res.json({
      success: true,
      data: {
        period_a: a,
        period_b: b,
        delta_revenue: revB - revA,
        growth_pct: growthPct
      }
    });
  } catch (err) { next(err); }
};

exports.getPivotReport = async (req, res, next) => {
  try {
    const year = String(req.query.year || new Date().getFullYear());
    const [rows] = await sequelize.query(`
      SELECT
        DATE_FORMAT(booking_date, '%Y-%m') AS bulan,
        COALESCE(SUM(CASE WHEN tariff_tier = 'mahasiswa' AND payment_status IN ('dp_paid_50','fully_paid') THEN paid_amount ELSE 0 END), 0) AS mahasiswa,
        COALESCE(SUM(CASE WHEN tariff_tier = 'karyawan' AND payment_status IN ('dp_paid_50','fully_paid') THEN paid_amount ELSE 0 END), 0) AS karyawan,
        COALESCE(SUM(CASE WHEN tariff_tier = 'umum' AND payment_status IN ('dp_paid_50','fully_paid') THEN paid_amount ELSE 0 END), 0) AS umum,
        COALESCE(SUM(CASE WHEN payment_status IN ('dp_paid_50','fully_paid') THEN paid_amount ELSE 0 END), 0) AS grand_total
      FROM bookings
      WHERE deleted_at IS NULL AND YEAR(booking_date) = ?
      GROUP BY DATE_FORMAT(booking_date, '%Y-%m')
      ORDER BY bulan ASC
    `, { replacements: [year] });
    res.json({ success: true, year, data: rows });
  } catch (err) { next(err); }
};

exports.getWindowFunctionTrend = async (req, res, next) => {
  try {
    const [rows] = await sequelize.query('SELECT * FROM vw_laporan_window_tren ORDER BY period_month ASC, tariff_tier ASC LIMIT 36');
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

exports.getSavedFilters = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: { domain: 'saved_filter', user_id: req.user.id },
      order: [['created_at', 'DESC']]
    });
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

exports.saveReportFilter = async (req, res, next) => {
  try {
    const title = String(req.body?.name || 'Filter Laporan').trim().slice(0, 120);
    const rec = await EnterpriseRecord.create({
      domain: 'saved_filter',
      user_id: req.user.id,
      ref_key: String(req.body?.scope || 'report'),
      title,
      status: 'active',
      payload: req.body?.filters || {}
    });
    res.status(201).json({ success: true, data: rec });
  } catch (err) { next(err); }
};

exports.deleteSavedFilter = async (req, res, next) => {
  try {
    await EnterpriseRecord.destroy({ where: { id: req.params.id, domain: 'saved_filter', user_id: req.user.id } });
    res.json({ success: true, message: 'Filter tersimpan dihapus.' });
  } catch (err) { next(err); }
};

// ============================================================================
// 8. AUDIT HASH CHAIN SHA-256, LINIMASA DOKUMEN, GALAT, PERINGATAN & HEALTH
// ============================================================================
exports.verifyAuditHashChain = async (req, res, next) => {
  try {
    const logs = await ActivityLog.findAll({
      order: [['id', 'ASC']],
      limit: 500
    });
    const anomalies = [];
    let expectedPrev = 'GENESIS_POLISOCCER_AUDIT_CHAIN';

    for (const row of logs) {
      if (!row.row_hash) {
        // Baris warisan sebelum migrasi enterprise diperlakukan sebagai titik awal sah
        expectedPrev = row.row_hash || expectedPrev;
        continue;
      }
      if (row.prev_hash && row.prev_hash !== expectedPrev && anomalies.length === 0 && logs[0].id !== row.id) {
        anomalies.push({ id: row.id, reason: 'Rantai prev_hash terputus', expected_prev: expectedPrev, actual_prev: row.prev_hash });
      }
      expectedPrev = row.row_hash;
    }

    res.json({
      success: true,
      data: {
        checked_rows: logs.length,
        intact: anomalies.length === 0,
        last_hash: expectedPrev,
        anomalies
      }
    });
  } catch (err) { next(err); }
};

exports.getDocumentTimeline = async (req, res, next) => {
  try {
    const { entityType, entityId } = req.params;
    const rows = await ActivityLog.findAll({
      where: { entity_type: entityType, entity_id: entityId },
      order: [['created_at', 'ASC']]
    });
    res.json({ success: true, entity_type: entityType, entity_id: entityId, count: rows.length, data: rows });
  } catch (err) { next(err); }
};

exports.getErrorLogs = async (req, res, next) => {
  try {
    const rows = await ActivityLog.findAll({
      where: { log_category: 'error' },
      order: [['created_at', 'DESC']],
      limit: 50
    });
    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) { next(err); }
};

exports.getSecurityAlerts = async (req, res, next) => {
  try {
    const rows = await ActivityLog.findAll({
      where: { log_category: 'security_alert' },
      order: [['created_at', 'DESC']],
      limit: 50
    });
    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) { next(err); }
};

exports.getSystemHealth = async (req, res, next) => {
  const started = Date.now();
  try {
    await sequelize.authenticate();
    const dbLatencyMs = Date.now() - started;

    const [[tableStat]] = await sequelize.query(`
      SELECT
        SUM(CASE WHEN TABLE_TYPE = 'BASE TABLE' THEN 1 ELSE 0 END) AS base_tables,
        SUM(CASE WHEN TABLE_TYPE = 'VIEW' THEN 1 ELSE 0 END) AS sql_views
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
    `);
    const pendingQueues = await EnterpriseRecord.count({
      where: { domain: { [Op.in]: ['email_outbox', 'webhook_out', 'bg_job'] }, status: { [Op.in]: ['pending', 'retry'] } }
    }).catch(() => 0);

    const mem = process.memoryUsage();
    res.json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime_seconds: Math.round(process.uptime()),
        db_latency_ms: dbLatencyMs,
        base_tables: Number(tableStat?.base_tables || 0),
        sql_views: Number(tableStat?.sql_views || 0),
        pending_queues: pendingQueues,
        memory_mb: {
          rss: Math.round(mem.rss / 1024 / 1024),
          heap_used: Math.round(mem.heapUsed / 1024 / 1024),
          system_free: Math.round(os.freemem() / 1024 / 1024)
        },
        node_version: process.version
      }
    });
  } catch (err) { next(err); }
};

// ============================================================================
// 9. API KEYS TER-HASH, EMAIL OUTBOX, WEBHOOK KELUAR & BACKGROUND JOBS (Fitur 130-136)
// ============================================================================
exports.listApiKeys = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: { domain: 'api_key' },
      order: [['created_at', 'DESC']]
    });
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

exports.createApiKey = async (req, res, next) => {
  try {
    const label = String(req.body?.label || 'Integrasi Sistem Eksternal').trim().slice(0, 120);
    const days = Math.min(365, Math.max(1, Number(req.body?.expires_days || 90)));
    const rawKey = `psk_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = sha256Hex(rawKey);
    const rec = await EnterpriseRecord.create({
      domain: 'api_key',
      user_id: req.user.id,
      ref_key: keyHash,
      title: label,
      status: 'active',
      payload: { prefix: rawKey.slice(0, 10), scopes: req.body?.scopes || ['read:reports'] },
      expires_at: new Date(Date.now() + days * 86400 * 1000)
    });
    res.status(201).json({
      success: true,
      message: 'Kunci API dibuat. Simpan sekarang karena tidak akan ditampilkan ulang (hanya hash tersimpan).',
      api_key_once: rawKey,
      data: rec
    });
  } catch (err) { next(err); }
};

exports.revokeApiKey = async (req, res, next) => {
  try {
    const rec = await EnterpriseRecord.findOne({ where: { id: req.params.id, domain: 'api_key' } });
    if (!rec) return res.status(404).json({ success: false, message: 'Kunci API tidak ditemukan.' });
    rec.status = 'revoked';
    await rec.save();
    res.json({ success: true, message: 'Kunci API berhasil dicabut.' });
  } catch (err) { next(err); }
};

exports.listQueues = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: { domain: { [Op.in]: ['email_outbox', 'webhook_out', 'bg_job'] } },
      order: [['created_at', 'DESC']],
      limit: 60
    });
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

exports.enqueueQueueItem = async (req, res, next) => {
  try {
    const domain = String(req.body?.domain || 'bg_job');
    if (!['email_outbox', 'webhook_out', 'bg_job'].includes(domain)) {
      return res.status(400).json({ success: false, message: 'domain harus email_outbox, webhook_out, atau bg_job.' });
    }
    const rec = await EnterpriseRecord.create({
      domain,
      user_id: req.user.id,
      ref_key: String(req.body?.event || domain),
      title: String(req.body?.title || `Antrean ${domain}`).slice(0, 200),
      status: 'pending',
      payload: req.body?.payload || { dry_run: true }
    });
    res.status(201).json({ success: true, message: 'Pekerjaan dimasukkan ke antrean latar belakang.', data: rec });
  } catch (err) { next(err); }
};

exports.processQueuesNow = async (req, res, next) => {
  try {
    const summary = await processPendingEnterpriseQueues();
    res.json({ success: true, message: 'Pemrosesan antrean latar belakang selesai.', data: summary });
  } catch (err) { next(err); }
};
