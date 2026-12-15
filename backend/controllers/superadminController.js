/**
 * Superadmin Controller - POLISOCCER
 * System health, admin management, user governance, audit trail (activity_logs),
 * tariff settings, and system-wide configurations.
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { v4: uuidv4 } = require('uuid');
const { sequelize, User, Booking, BookingSlot, BookingMember, LockTimer, EmailVerification, Field, ActivityLog, Setting, EnterpriseRecord } = require('../models');
const { validateEnterprisePassword } = require('../utils/cryptoPrivacy');
const { logActivity } = require('../services/activity.service');
const { updateSetting, getSettings } = require('../services/settings.service');

function getTodayWIB() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

function splitPaidByMethod(booking) {
  const paid = parseFloat(booking.paid_amount || 0);
  const total = parseFloat(booking.total_price || 0);
  const method = String(booking.settlement_method || '').toLowerCase();

  if (paid <= 0) {
    return { cash: 0, qris: 0, label: method === 'cash' ? 'Tunai' : 'QRIS' };
  }

  if (
    !booking.is_manual &&
    booking.payment_type === 'dp_50' &&
    booking.payment_status === 'fully_paid' &&
    method === 'cash'
  ) {
    const dpQrisPart = Math.min(paid, Math.round(total * 0.5));
    const cashPart = Math.max(0, paid - dpQrisPart);
    return { cash: cashPart, qris: dpQrisPart, label: 'QRIS + Tunai' };
  }

  if (method === 'cash') {
    return { cash: paid, qris: 0, label: 'Tunai' };
  }
  return { cash: 0, qris: paid, label: 'QRIS' };
}

// Calculate folder size in MB recursively
function getFolderSizeMb(dirPath) {
  let size = 0;
  try {
    if (!fs.existsSync(dirPath)) return 0;
    const files = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const f of files) {
      const fullPath = path.join(dirPath, f.name);
      if (f.isDirectory()) {
        size += getFolderSizeMb(fullPath);
      } else {
        size += fs.statSync(fullPath).size;
      }
    }
  } catch (e) {
    return 0;
  }
  return parseFloat((size / (1024 * 1024)).toFixed(2));
}

/**
 * GET /api/superadmin/summary
 */
async function getSummary(req, res, next) {
  try {
    const today = getTodayWIB();
    const startOfMonth = today.slice(0, 7) + '-01';

    const totalUsers = await User.count({ where: { role: 'user' } });
    const activeAdmins = await User.count({ where: { role: { [Op.in]: ['admin', 'superadmin'] }, is_active: true } });
    const bookingsThisMonth = await Booking.count({ where: { booking_date: { [Op.gte]: startOfMonth } } });
    const revenueThisMonth = await Booking.sum('paid_amount', {
      where: {
        booking_date: { [Op.gte]: startOfMonth },
        payment_status: { [Op.in]: ['dp_paid_50', 'fully_paid'] }
      }
    }) || 0;

    const totalCancelled = await Booking.count({
      where: {
        booking_date: { [Op.gte]: startOfMonth },
        payment_status: 'expired_cancelled'
      }
    });

    const cancellationRate = bookingsThisMonth > 0 ? ((totalCancelled / bookingsThisMonth) * 100).toFixed(1) : 0;

    // Failed logins in past 24 hours
    const yesterday = new Date(Date.now() - 24 * 3600 * 1000);
    const failedLogins24h = await ActivityLog.count({
      where: {
        action: 'LOGIN_GAGAL',
        created_at: { [Op.gte]: yesterday }
      }
    });

    // Recent 10 live activities
    const recentActivities = await ActivityLog.findAll({
      order: [['created_at', 'DESC']],
      limit: 10,
      include: [{ model: User, as: 'actor', attributes: ['id', 'full_name', 'email', 'role'] }]
    });

    // System Health Status
    let dbStatus = 'healthy';
    try {
      await sequelize.authenticate();
    } catch (e) {
      dbStatus = 'degraded';
    }

    const uploadsDir = path.join(__dirname, '../uploads');
    const uploadSizeMb = getFolderSizeMb(uploadsDir);

    const pendingExpiringSoon = await Booking.count({
      where: {
        payment_status: 'pending_hold',
        hold_expires_at: {
          [Op.between]: [new Date(), new Date(Date.now() + 10 * 60 * 1000)]
        }
      }
    });

    return res.status(200).json({
      success: true,
      data: {
        stats: {
          total_users: totalUsers,
          active_admins: activeAdmins,
          bookings_this_month: bookingsThisMonth,
          revenue_this_month: revenueThisMonth,
          cancellation_rate: `${cancellationRate}%`,
          failed_logins_24h: failedLogins24h
        },
        health: {
          database: dbStatus,
          upload_size_mb: uploadSizeMb,
          pending_expiring_soon: pendingExpiringSoon,
          cron_status: 'running'
        },
        recent_activities: recentActivities
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/superadmin/admins
 */
async function getAdmins(req, res, next) {
  try {
    const admins = await User.findAll({
      where: { role: { [Op.in]: ['admin', 'superadmin'] } },
      attributes: { exclude: ['password'] },
      order: [['created_at', 'ASC']]
    });

    return res.status(200).json({
      success: true,
      data: admins
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/superadmin/admins
 */
async function createAdmin(req, res, next) {
  try {
    const full_name = String(req.body.full_name || req.body.name || '').trim();
    const { email, phone, password, role = 'admin', must_change_password = true } = req.body;

    if (role === 'superadmin') {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Pembuatan akun Super Admin baru tidak diizinkan.'
      });
    }

    const existingAdminCount = await User.count({ where: { role: 'admin', deleted_at: null } });
    if (existingAdminCount >= 1) {
      return res.status(409).json({
        success: false,
        code: 'SINGLE_ADMIN_LIMIT',
        message: 'Sistem hanya mengizinkan 1 akun Admin (Pengelola). Gunakan akun Admin yang sudah ada.'
      });
    }

    if (!full_name || !email) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Nama dan email wajib diisi.'
      });
    }

    const exist = await User.findOne({ where: { email: email.trim().toLowerCase() } });
    if (exist) {
      return res.status(409).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Email admin ini sudah terdaftar.'
      });
    }

    // Default or generated password
    const rawPass = password || Math.random().toString(36).slice(-8) + 'Poli1#';
    const salt = await bcrypt.genSalt(12);
    const hash = await bcrypt.hash(rawPass, salt);

    const newAdmin = await User.create({
      id: uuidv4(),
      full_name: full_name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone ? phone.trim() : null,
      password: hash,
      role: role === 'superadmin' ? 'superadmin' : 'admin',
      is_active: true,
      must_change_password: !!must_change_password,
      created_by: req.user.id
    });

    await logActivity({
      actorId: req.user.id,
      actorRole: 'superadmin',
      action: 'BUAT_AKUN_ADMIN',
      entityType: 'user',
      entityId: newAdmin.id,
      detail: { email: newAdmin.email, role: newAdmin.role },
      req
    });

    const adminObj = newAdmin.toJSON();
    delete adminObj.password;

    return res.status(201).json({
      success: true,
      message: 'Akun admin berhasil dibuat.',
      data: adminObj,
      initial_password: rawPass
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/superadmin/admins/:id/reset-password
 */
async function resetAdminPassword(req, res, next) {
  try {
    const admin = await User.findByPk(req.params.id);
    if (!admin) return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Admin tidak ditemukan.' });

    if (admin.role === 'superadmin') {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Akun Super Admin menggunakan menu Profil atau pemulihan OTP surel resmi pada halaman Lupa Kata Sandi.'
      });
    }

    const requestedPass = String(req.body?.newPassword || req.body?.new_password || '').trim();
    const newPassword = requestedPass || (Math.random().toString(36).slice(-8) + 'Poli2#');
    const pwdPolicyErr = validateEnterprisePassword(newPassword);
    if (pwdPolicyErr) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: pwdPolicyErr
      });
    }

    const salt = await bcrypt.genSalt(12);
    admin.password = await bcrypt.hash(newPassword, salt);
    // Wajib: setelah direset Super Admin, Admin harus mengganti ke sandi baru saat login berikutnya
    admin.must_change_password = true;
    await admin.save();

    // Cabut sesi aktif admin agar segera login ulang menggunakan sandi baru
    await EnterpriseRecord.update(
      { status: 'revoked' },
      { where: { domain: 'session', user_id: admin.id, status: 'active' } }
    ).catch(() => {});

    await logActivity({
      actorId: req.user.id,
      actorRole: 'superadmin',
      action: 'RESET_PASSWORD_ADMIN',
      entityType: 'user',
      entityId: admin.id,
      detail: { email: admin.email, must_change_password: true },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Kata sandi sementara untuk ${admin.full_name || admin.email} berhasil diatur. Admin wajib mengganti sandi lagi saat pertama kali masuk.`,
      temporary_password: newPassword
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/superadmin/admins/:id/status
 */
async function toggleAdminStatus(req, res, next) {
  try {
    const { is_active } = req.body || {};
    const target = await User.findByPk(req.params.id);
    if (!target) return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Admin tidak ditemukan.' });

    const nextActive = typeof is_active === 'boolean' ? is_active : !target.is_active;

    // Self protection
    if (target.id === req.user.id) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Superadmin tidak diizinkan menonaktifkan akunnya sendiri.'
      });
    }

    // Preserve at least 1 active superadmin
    if (target.role === 'superadmin' && nextActive === false) {
      const activeSuperCount = await User.count({ where: { role: 'superadmin', is_active: true } });
      if (activeSuperCount <= 1) {
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN',
          message: 'Sistem harus selalu menyisakan minimal 1 Superadmin aktif.'
        });
      }
    }

    target.is_active = nextActive;
    await target.save();

    await logActivity({
      actorId: req.user.id,
      actorRole: 'superadmin',
      action: nextActive ? 'AKTIFKAN_ADMIN' : 'NONAKTIFKAN_ADMIN',
      entityType: 'user',
      entityId: target.id,
      req
    });

    return res.status(200).json({
      success: true,
      message: `Status admin diubah menjadi ${nextActive ? 'Aktif' : 'Nonaktif'}.`,
      data: { id: target.id, is_active: target.is_active }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/superadmin/admins/:id
 */
async function deleteAdmin(req, res, next) {
  try {
    const target = await User.findByPk(req.params.id);
    if (!target) return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Admin tidak ditemukan.' });

    if (target.id === req.user.id) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Tidak dapat menghapus akun Anda sendiri.' });
    }

    // Check if admin has logged activity
    const activityCount = await ActivityLog.count({ where: { actor_id: target.id } });
    if (activityCount > 0) {
      // Deactivate instead of delete to preserve audit integrity
      target.is_active = false;
      await target.save();
      return res.status(200).json({
        success: true,
        message: 'Admin ini memiliki riwayat aktivitas, sehingga statusnya dinonaktifkan alih-alih dihapus untuk menjaga integritas data.'
      });
    }

    await target.destroy();

    await logActivity({
      actorId: req.user.id,
      actorRole: 'superadmin',
      action: 'HAPUS_AKUN_ADMIN',
      entityType: 'user',
      entityId: req.params.id,
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Akun admin berhasil dihapus.'
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/superadmin/activity
 * Append-only audit logs with server filtering & CSV export
 */
async function getActivityLogs(req, res, next) {
  try {
    const { from, to, actor_id, actor_role, action, q, page = 1, limit = 25, format } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 25));
    const offset = (pageNum - 1) * limitNum;

    const where = {};
    if (from && to) {
      where.created_at = { [Op.between]: [from + ' 00:00:00', to + ' 23:59:59'] };
    }
    if (actor_id) where.actor_id = actor_id;
    if (actor_role) where.actor_role = actor_role;
    if (action) where.action = action;
    if (q) {
      where[Op.or] = [
        { action: { [Op.like]: `%${q.trim()}%` } },
        { entity_id: { [Op.like]: `%${q.trim()}%` } }
      ];
    }

    // CSV Export option
    if (format === 'csv') {
      const logs = await ActivityLog.findAll({
        where,
        order: [['created_at', 'DESC']],
        limit: 1000
      });

      let csv = 'ID,Waktu,Pelaku,Role,Aksi,Objek,Entity ID,IP Address\n';
      logs.forEach(l => {
        csv += `"${l.id}","${l.created_at}","${l.actor_id || 'system'}","${l.actor_role}","${l.action}","${l.entity_type || ''}","${l.entity_id || ''}","${l.ip_address || ''}"\n`;
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="polisoccer_activity_logs.csv"');
      return res.send(csv);
    }

    const { count, rows } = await ActivityLog.findAndCountAll({
      where,
      order: [['created_at', 'DESC']],
      limit: limitNum,
      offset,
      include: [{ model: User, as: 'actor', attributes: ['id', 'full_name', 'email', 'role'] }]
    });

    return res.status(200).json({
      success: true,
      data: {
        activities: rows,
        pagination: {
          total: count,
          page: pageNum,
          limit: limitNum,
          total_pages: Math.ceil(count / limitNum)
        }
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * CRUD /api/superadmin/fields/:id & /api/admin/fields/:id
 * Updates 3-tier prices (Pagi-Siang & Sore-Malam) and Discount settings for a field
 */
async function updateFieldTariff(req, res, next) {
  try {
    const {
      name,
      price_umum,
      price_mahasiswa,
      price_karyawan,
      price_umum_malam,
      price_mahasiswa_malam,
      price_karyawan_malam,
      day_start_hour,
      night_start_hour,
      close_hour,
      admin_whatsapp,
      qris_image_path,
      discount_active,
      discount_percent,
      discount_amount,
      discount_label,
      status
    } = req.body;

    const field = await Field.findByPk(req.params.id);
    if (!field) return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Lapangan tidak ditemukan.' });

    const before = {
      price_umum: field.price_umum,
      price_mahasiswa: field.price_mahasiswa,
      price_karyawan: field.price_karyawan,
      price_umum_malam: field.price_umum_malam,
      price_mahasiswa_malam: field.price_mahasiswa_malam,
      price_karyawan_malam: field.price_karyawan_malam,
      day_start_hour: field.day_start_hour,
      night_start_hour: field.night_start_hour,
      close_hour: field.close_hour,
      admin_whatsapp: field.admin_whatsapp,
      qris_image_path: field.qris_image_path,
      discount_active: field.discount_active,
      discount_percent: field.discount_percent,
      discount_amount: field.discount_amount,
      discount_label: field.discount_label,
      status: field.status
    };

    if (name !== undefined && String(name).trim()) {
      field.name = String(name).trim();
      field.nama = String(name).trim();
    }
    if (price_umum !== undefined) field.price_umum = Math.max(1, Math.round(parseFloat(price_umum) || 150000));
    if (price_mahasiswa !== undefined) field.price_mahasiswa = Math.max(1, Math.round(parseFloat(price_mahasiswa) || 100000));
    if (price_karyawan !== undefined) field.price_karyawan = Math.max(1, Math.round(parseFloat(price_karyawan) || 120000));

    if (price_umum_malam !== undefined) field.price_umum_malam = Math.max(1, Math.round(parseFloat(price_umum_malam) || 200000));
    if (price_mahasiswa_malam !== undefined) field.price_mahasiswa_malam = Math.max(1, Math.round(parseFloat(price_mahasiswa_malam) || 135000));
    if (price_karyawan_malam !== undefined) field.price_karyawan_malam = Math.max(1, Math.round(parseFloat(price_karyawan_malam) || 160000));

    if (day_start_hour !== undefined) {
      field.day_start_hour = Math.max(5, Math.min(14, parseInt(day_start_hour, 10) || 6));
    }
    if (night_start_hour !== undefined) {
      field.night_start_hour = Math.max(12, Math.min(22, parseInt(night_start_hour, 10) || 15));
    }
    if (close_hour !== undefined) {
      field.close_hour = Math.max(18, Math.min(24, parseInt(close_hour, 10) || 24));
    }
    // Pastikan urutan jam valid: day_start_hour < night_start_hour < close_hour
    if (field.night_start_hour <= field.day_start_hour) {
      field.night_start_hour = Math.min(22, field.day_start_hour + 2);
    }
    if (field.close_hour <= field.night_start_hour) {
      field.close_hour = Math.min(24, field.night_start_hour + 2);
    }
    if (admin_whatsapp !== undefined && String(admin_whatsapp).trim()) {
      const cleanWa = String(admin_whatsapp).replace(/\D/g, '').replace(/^0/, '62');
      field.admin_whatsapp = cleanWa;
      await updateSetting('ADMIN_WHATSAPP', cleanWa, req.user.id);
    }
    if (qris_image_path !== undefined) {
      field.qris_image_path = qris_image_path || null;
    }

    // Sinkronkan OPEN_HOUR & CLOSE_HOUR
    await updateSetting('OPEN_HOUR', String(field.day_start_hour), req.user.id);
    await updateSetting('CLOSE_HOUR', String(field.close_hour), req.user.id);
    if (discount_active !== undefined) {
      field.discount_active = Boolean(discount_active === true || discount_active === 'true' || discount_active === 1 || discount_active === '1');
    }
    if (discount_percent !== undefined) {
      field.discount_percent = Math.max(0, Math.min(95, parseInt(discount_percent, 10) || 0));
    }
    if (discount_amount !== undefined) {
      field.discount_amount = Math.max(0, Math.round(parseFloat(discount_amount) || 0));
    }
    if (discount_label !== undefined) {
      field.discount_label = discount_label ? String(discount_label).trim() : null;
    }
    if (status !== undefined) field.status = status;

    await field.save();

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role || 'admin',
      action: 'UBAH_TARIF_LAPANGAN',
      entityType: 'field',
      entityId: field.id,
      detail: {
        before,
        after: {
          price_umum: field.price_umum,
          price_mahasiswa: field.price_mahasiswa,
          price_karyawan: field.price_karyawan,
          price_umum_malam: field.price_umum_malam,
          price_mahasiswa_malam: field.price_mahasiswa_malam,
          price_karyawan_malam: field.price_karyawan_malam,
          night_start_hour: field.night_start_hour,
          discount_active: field.discount_active,
          discount_percent: field.discount_percent,
          discount_amount: field.discount_amount,
          discount_label: field.discount_label,
          status: field.status
        }
      },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Harga sewa (Pagi-Siang & Sore-Malam) serta konfigurasi diskon berhasil diperbarui!',
      data: field
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/superadmin/settings
 */
async function getSystemSettings(req, res, next) {
  try {
    const settings = await getSettings(true);
    return res.status(200).json({
      success: true,
      data: settings
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/superadmin/settings
 */
async function updateSystemSettings(req, res, next) {
  try {
    const raw = req.body || {};

    // Normalize into canonical UPPERCASE keys only (prevents duplicate lowercase/uppercase rows in settings)
    const canonical = {};
    const setIfPresent = (canonKey, ...aliases) => {
      for (const a of aliases) {
        if (raw[a] !== undefined && raw[a] !== null && String(raw[a]).trim() !== '') {
          canonical[canonKey] = String(raw[a]).trim();
          return;
        }
      }
    };

    setIfPresent('ADMIN_WHATSAPP', 'ADMIN_WHATSAPP', 'admin_whatsapp');
    setIfPresent('BANK_NAME', 'BANK_NAME', 'bank_name');
    setIfPresent('BANK_ACCOUNT_NO', 'BANK_ACCOUNT_NO', 'bank_account_number');
    setIfPresent('BANK_ACCOUNT_NAME', 'BANK_ACCOUNT_NAME', 'bank_account_holder');
    setIfPresent('LOCK_MINUTES', 'LOCK_MINUTES', 'lock_duration_minutes');
    setIfPresent('HOLD_MINUTES', 'HOLD_MINUTES', 'hold_duration_minutes');
    setIfPresent('CANCEL_BEFORE_HOURS', 'CANCEL_BEFORE_HOURS', 'cancel_min_hours_before');
    setIfPresent('OPEN_HOUR', 'OPEN_HOUR', 'operating_hours_start');
    setIfPresent('CLOSE_HOUR', 'CLOSE_HOUR', 'operating_hours_end');
    setIfPresent('APP_NAME', 'APP_NAME', 'app_name');
    setIfPresent('MAINTENANCE_MODE', 'MAINTENANCE_MODE', 'system_maintenance_mode');

    // Validate operational hours consistency
    const openHr = canonical.OPEN_HOUR !== undefined ? parseInt(canonical.OPEN_HOUR, 10) : null;
    const closeHr = canonical.CLOSE_HOUR !== undefined ? parseInt(canonical.CLOSE_HOUR, 10) : null;
    if (openHr !== null && (Number.isNaN(openHr) || openHr < 0 || openHr > 22)) {
      return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Jam buka harus antara 00 hingga 22 WIB.' });
    }
    if (closeHr !== null && (Number.isNaN(closeHr) || closeHr < 1 || closeHr > 24)) {
      return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Jam tutup harus antara 01 hingga 24 WIB.' });
    }
    if (openHr !== null && closeHr !== null && openHr >= closeHr) {
      return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Jam tutup operasional harus lebih besar dari jam buka.' });
    }

    if (canonical.LOCK_MINUTES !== undefined) {
      const lm = parseInt(canonical.LOCK_MINUTES, 10);
      if (Number.isNaN(lm) || lm < 1 || lm > 60) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Durasi kunci slot harus antara 1 hingga 60 menit.' });
      }
      canonical.LOCK_MINUTES = String(lm);
    }

    if (canonical.HOLD_MINUTES !== undefined) {
      const hm = parseInt(canonical.HOLD_MINUTES, 10);
      if (Number.isNaN(hm) || hm < 5 || hm > 1440) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Batas bayar hold harus antara 5 hingga 1440 menit.' });
      }
      canonical.HOLD_MINUTES = String(hm);
    }

    if (canonical.CANCEL_BEFORE_HOURS !== undefined) {
      const ch = parseInt(canonical.CANCEL_BEFORE_HOURS, 10);
      if (Number.isNaN(ch) || ch < 0 || ch > 168) {
        return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Batas pembatalan harus antara 0 hingga 168 jam.' });
      }
      canonical.CANCEL_BEFORE_HOURS = String(ch);
    }

    if (canonical.MAINTENANCE_MODE !== undefined) {
      canonical.MAINTENANCE_MODE = ['1', 'true', 'yes'].includes(canonical.MAINTENANCE_MODE.toLowerCase()) ? '1' : '0';
    }

    if (canonical.ADMIN_WHATSAPP !== undefined) {
      canonical.ADMIN_WHATSAPP = canonical.ADMIN_WHATSAPP.replace(/[^0-9]/g, '');
    }

    for (const [k, v] of Object.entries(canonical)) {
      await updateSetting(k, v, req.user.id);
    }

    // Sinkronkan jam operasional & WA Admin ke tabel fields agar konsisten
    const fieldSync = {};
    if (openHr !== null) fieldSync.day_start_hour = openHr;
    if (closeHr !== null) fieldSync.close_hour = closeHr;
    if (canonical.ADMIN_WHATSAPP) fieldSync.admin_whatsapp = canonical.ADMIN_WHATSAPP;
    if (Object.keys(fieldSync).length > 0) {
      await Field.update(fieldSync, { where: {} });
    }

    await logActivity({
      actorId: req.user.id,
      actorRole: 'superadmin',
      action: 'UBAH_PENGATURAN_SISTEM',
      detail: canonical,
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Pengaturan sistem berhasil diperbarui.'
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/superadmin/reports
 */
async function getReports(req, res, next) {
  try {
    const { from, to, start_date, end_date } = req.query;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    const start = from || start_date || today.slice(0, 7) + '-01';
    const end = to || end_date || today;

    const bookings = await Booking.findAll({
      where: {
        booking_date: { [Op.between]: [start, end] }
      },
      include: [{ model: Field, as: 'field', attributes: ['id', 'name'] }],
      order: [['booking_date', 'DESC'], ['start_hour', 'ASC']]
    });

    const paidBookings = bookings.filter(b => ['dp_paid_50', 'fully_paid'].includes(b.payment_status));
    const revenueTotal = paidBookings.reduce((sum, b) => sum + parseFloat(b.paid_amount || 0), 0);
    const totalBillable = paidBookings.reduce((sum, b) => sum + parseFloat(b.total_price || 0), 0);
    const totalReceivable = Math.max(0, totalBillable - revenueTotal);
    const totalHours = paidBookings.reduce((sum, b) => sum + (parseInt(b.hours_count, 10) || Math.max(1, (b.end_hour - b.start_hour) || 1)), 0);
    const avgDuration = paidBookings.length > 0 ? Number((totalHours / paidBookings.length).toFixed(1)) : 0;

    const byStatus = {};
    const byTariff = { umum: 0, mahasiswa: 0, karyawan: 0 };
    const byField = {};
    const fieldRevenueMap = {};
    const dailyMap = {};
    const weeklyMap = {};
    const monthlyMap = {};
    const catMap = {
      mahasiswa: { category: 'Mahasiswa', count: 0, revenue: 0, hours: 0 },
      karyawan: { category: 'Karyawan', count: 0, revenue: 0, hours: 0 },
      umum: { category: 'Umum', count: 0, revenue: 0, hours: 0 }
    };
    const channelMap = {
      online: { channel: 'Online Web', count: 0, revenue: 0 },
      walkin: { channel: 'Walk-in / Langsung', count: 0, revenue: 0 }
    };
    const methodMap = {
      qris: { method: 'QRIS', count: 0, revenue: 0 },
      cash: { method: 'Tunai (Cash)', count: 0, revenue: 0 }
    };

    const getWeekBucket = (dateStr) => {
      const d = new Date(`${dateStr}T00:00:00Z`);
      if (Number.isNaN(d.getTime())) return { key: String(dateStr).slice(0, 7), label: String(dateStr) };
      const dayOfMonth = d.getUTCDate();
      const weekInMonth = Math.ceil(dayOfMonth / 7);
      const ym = String(dateStr).slice(0, 7);
      return { key: `${ym}-W${weekInMonth}`, label: `Mg ${weekInMonth} (${ym})` };
    };

    const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

    bookings.forEach(b => {
      byStatus[b.payment_status] = (byStatus[b.payment_status] || 0) + 1;
      const tier = (b.tariff_tier || 'umum').toLowerCase();
      if (byTariff[tier] !== undefined) byTariff[tier] += 1;
      const fn = b.field?.name || `Lapangan ${b.field_id}`;
      byField[fn] = (byField[fn] || 0) + 1;

      if (['dp_paid_50', 'fully_paid'].includes(b.payment_status)) {
        const rev = parseFloat(b.paid_amount || 0);
        const hrs = parseInt(b.hours_count, 10) || Math.max(1, (b.end_hour - b.start_hour) || 1);
        const dateStr = String(b.booking_date || '').slice(0, 10);
        const ym = dateStr.slice(0, 7);
        const mIdx = Math.max(0, Math.min(11, parseInt(ym.slice(5, 7), 10) - 1));
        const mLabel = `${MONTH_SHORT[mIdx]} ${ym.slice(0, 4)}`;
        const wb = getWeekBucket(dateStr);

        if (!dailyMap[dateStr]) dailyMap[dateStr] = { key: dateStr, label: dateStr.slice(5), revenue: 0, bookings: 0, hours: 0 };
        dailyMap[dateStr].revenue += rev;
        dailyMap[dateStr].bookings += 1;
        dailyMap[dateStr].hours += hrs;

        if (!weeklyMap[wb.key]) weeklyMap[wb.key] = { key: wb.key, label: wb.label, revenue: 0, bookings: 0, hours: 0 };
        weeklyMap[wb.key].revenue += rev;
        weeklyMap[wb.key].bookings += 1;
        weeklyMap[wb.key].hours += hrs;

        if (!monthlyMap[ym]) monthlyMap[ym] = { key: ym, label: mLabel, revenue: 0, bookings: 0, hours: 0 };
        monthlyMap[ym].revenue += rev;
        monthlyMap[ym].bookings += 1;
        monthlyMap[ym].hours += hrs;

        fieldRevenueMap[fn] = (fieldRevenueMap[fn] || 0) + rev;
        if (catMap[tier]) {
          catMap[tier].count += 1;
          catMap[tier].revenue += rev;
          catMap[tier].hours += hrs;
        }
        const chKey = b.is_manual ? 'walkin' : 'online';
        channelMap[chKey].count += 1;
        channelMap[chKey].revenue += rev;

        const split = splitPaidByMethod(b);
        if (split.qris > 0) {
          methodMap.qris.count += 1;
          methodMap.qris.revenue += split.qris;
        }
        if (split.cash > 0) {
          methodMap.cash.count += 1;
          methodMap.cash.revenue += split.cash;
        }
      }
    });

    // Rekap tahunan lintas seluruh data agar diagram per tahun selalu tersedia
    const allPaidForYears = await Booking.findAll({
      where: { payment_status: { [Op.in]: ['dp_paid_50', 'fully_paid'] } },
      attributes: ['booking_date', 'paid_amount', 'hours_count', 'start_hour', 'end_hour']
    });
    const yearlyMap = {};
    allPaidForYears.forEach((b) => {
      const yr = String(b.booking_date || '').slice(0, 4);
      if (!yr) return;
      if (!yearlyMap[yr]) yearlyMap[yr] = { key: yr, label: yr, revenue: 0, bookings: 0, hours: 0 };
      yearlyMap[yr].revenue += parseFloat(b.paid_amount || 0);
      yearlyMap[yr].bookings += 1;
      yearlyMap[yr].hours += parseInt(b.hours_count, 10) || Math.max(1, (b.end_hour - b.start_hour) || 1);
    });

    const dailySeries = Object.values(dailyMap).sort((a, b) => a.key.localeCompare(b.key));
    const weeklySeries = Object.values(weeklyMap).sort((a, b) => a.key.localeCompare(b.key));
    const monthlySeries = Object.values(monthlyMap).sort((a, b) => a.key.localeCompare(b.key));
    const yearlySeries = Object.values(yearlyMap).sort((a, b) => a.key.localeCompare(b.key));

    const breakdownByField = Object.entries(fieldRevenueMap).map(([name, total]) => ({ name, total, value: total }));
    const breakdownByCategory = [catMap.mahasiswa, catMap.karyawan, catMap.umum].map((c) => ({
      ...c,
      share_pct: paidBookings.length > 0 ? Number(((c.count / paidBookings.length) * 100).toFixed(1)) : 0
    }));
    const breakdownByChannel = [channelMap.online, channelMap.walkin];
    const breakdownByMethod = [methodMap.qris, methodMap.cash];

    const transactions = paidBookings.map((b) => {
      const total = parseFloat(b.total_price || 0);
      const paid = parseFloat(b.paid_amount || 0);
      const split = splitPaidByMethod(b);
      return {
        id: b.id,
        booking_code: b.booking_code,
        booking_date: b.booking_date,
        start_hour: b.start_hour,
        end_hour: b.end_hour,
        hours_count: parseInt(b.hours_count, 10) || Math.max(1, (b.end_hour - b.start_hour) || 1),
        field_name: b.field?.name || `Lapangan ${b.field_id}`,
        customer_name: b.customer_name,
        whatsapp: b.whatsapp || '-',
        tariff_tier: (b.tariff_tier || 'umum').toLowerCase(),
        channel: b.is_manual ? 'Walk-in' : 'Online',
        method: split.label,
        payment_status: b.payment_status,
        total_price: total,
        paid_amount: paid,
        remaining: Math.max(0, total - paid)
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        period: { from: start, to: end },
        total_revenue: revenueTotal,
        total_billable: totalBillable,
        total_receivable: totalReceivable,
        total_bookings: paidBookings.length,
        total_hours: totalHours,
        avg_duration: avgDuration,
        daily_series: dailySeries,
        weekly_series: weeklySeries,
        monthly_series: monthlySeries,
        yearly_series: yearlySeries,
        breakdown_by_field: breakdownByField,
        breakdown_by_category: breakdownByCategory,
        breakdown_by_channel: breakdownByChannel,
        breakdown_by_method: breakdownByMethod,
        transactions,
        summary: {
          total_bookings: bookings.length,
          total_revenue: revenueTotal
        },
        by_status: byStatus,
        by_tariff: byTariff,
        by_category: byTariff,
        by_field: byField
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/fields/:id/qris
 * Uploads official QRIS barcode image from Admin/Superadmin
 */
async function uploadFieldQris(req, res, next) {
  try {
    const field = await Field.findByPk(req.params.id);
    if (!field) return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Lapangan tidak ditemukan.' });

    if (!req.file) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Harap pilih file gambar QRIS terlebih dahulu.'
      });
    }

    const qrisPath = `/uploads/qris/${req.file.filename}`;
    field.qris_image_path = qrisPath;
    await field.save();

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role || 'admin',
      action: 'UPLOAD_QRIS_LAPANGAN',
      entityType: 'field',
      entityId: field.id,
      detail: { qris_image_path: qrisPath },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Gambar QRIS resmi berhasil diunggah dan aktif di halaman pembayaran!',
      data: {
        qris_image_path: qrisPath,
        field
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/superadmin/users/:id
 * Deletes a regular user account (role='user') cleanly while preserving historical bookings
 */
async function deleteUser(req, res, next) {
  const transaction = await sequelize.transaction();
  try {
    const target = await User.findByPk(req.params.id, { transaction });
    if (!target) {
      await transaction.rollback();
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Pengguna tidak ditemukan.' });
    }

    if (target.role !== 'user') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Akun staf/superadmin tidak dapat dihapus dari menu pengguna.'
      });
    }

    // Prevent deleting a user who still has active bookings today or in the future
    const todayWib = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    const activeUpcomingCount = await Booking.count({
      where: {
        user_id: target.id,
        booking_date: { [Op.gte]: todayWib },
        payment_status: { [Op.in]: ['pending_hold', 'dp_paid_50', 'fully_paid'] },
        is_checked_in: false
      },
      transaction
    });
    if (activeUpcomingCount > 0) {
      await transaction.rollback();
      return res.status(409).json({
        success: false,
        code: 'HAS_ACTIVE_BOOKINGS',
        message: `Akun ini masih memiliki ${activeUpcomingCount} jadwal reservasi aktif yang belum dimainkan. Selesaikan atau batalkan reservasi tersebut terlebih dahulu.`
      });
    }

    const userEmail = target.email;
    const userName = target.full_name;

    // Detach historical bookings so accounting records stay intact
    await Booking.update(
      { user_id: null },
      { where: { user_id: target.id }, transaction }
    );
    await BookingMember.destroy({ where: { user_id: target.id }, transaction });
    await LockTimer.destroy({ where: { user_id: target.id }, transaction });
    await EmailVerification.destroy({ where: { email: String(userEmail).toLowerCase() }, transaction });
    await ActivityLog.update(
      { actor_id: null },
      { where: { actor_id: target.id }, transaction }
    );

    await target.destroy({ transaction });
    await transaction.commit();

    await logActivity({
      actorId: req.user.id,
      actorRole: 'superadmin',
      action: 'HAPUS_PENGGUNA',
      entityType: 'user',
      entityId: req.params.id,
      detail: { email: userEmail, full_name: userName },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Akun ${userName || userEmail} berhasil dihapus.`
    });
  } catch (err) {
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    next(err);
  }
}

module.exports = {
  getSummary,
  getAdmins,
  createAdmin,
  resetAdminPassword,
  toggleAdminStatus,
  deleteAdmin,
  deleteUser,
  getActivityLogs,
  updateFieldTariff,
  uploadFieldQris,
  getSystemSettings,
  updateSystemSettings,
  getReports
};

