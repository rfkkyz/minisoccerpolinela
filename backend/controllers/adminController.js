/**
 * Admin Controller - POLISOCCER
 * Admin and Superadmin operations: booking verifications, status updates, walk-in reservations,
 * schedule blocking, private file streaming, and news management.
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { v4: uuidv4 } = require('uuid');
const { sequelize, Booking, BookingSlot, BookingMember, BlockedSlot, LockTimer, Field, User, News, GalleryImage } = require('../models');
const { getTariffPrice, calculateTariffQuote } = require('../services/pricing.service');
const { logActivity } = require('../services/activity.service');
const { sendBookingStatusEmail } = require('../services/email.service');
const { generateBookingCode } = require('../utils/bookingCodeGenerator');

/**
 * Helper: safely remove a private uploaded file (e.g. rejected payment receipt) from disk
 */
function safeDeletePrivateFile(relPath) {
  if (!relPath) return;
  try {
    const cleanName = path.basename(String(relPath));
    const subDir = String(relPath).includes('/identity/') ? 'identity' : 'receipts';
    const fullPath = path.join(__dirname, '../uploads', subDir, cleanName);
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  } catch (_) {}
}

/**
 * Helper: fire-and-forget email notification to registered booking owner
 */
function notifyBookingOwner(booking, statusType, reason = '') {
  if (!booking?.user_id) return;
  User.findByPk(booking.user_id, { attributes: ['email', 'full_name'] })
    .then((u) => {
      if (!u?.email) return;
      return sendBookingStatusEmail({
        to: u.email,
        customerName: booking.customer_name || u.full_name || 'Pemesan',
        bookingCode: booking.booking_code,
        bookingDate: booking.booking_date,
        startHour: booking.start_hour,
        endHour: booking.end_hour,
        statusType,
        reason,
        totalPrice: booking.total_price,
        paidAmount: booking.paid_amount
      });
    })
    .catch((err) => {
      console.warn(`⚠️ [EMAIL NOTIF] Gagal kirim notifikasi ${statusType} untuk #${booking.booking_code}:`, err.message);
    });
}

/**
 * Helper: format current date (or given Date) in WIB (Asia/Jakarta) as YYYY-MM-DD
 */
function getTodayWIB(dateObj = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(dateObj);
}

/**
 * Helper: get current hour (0-23) in WIB (Asia/Jakarta)
 */
function getCurrentHourWIB(dateObj = new Date()) {
  return parseInt(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: 'numeric', hour12: false }).format(dateObj),
    10
  );
}

/**
 * Helper: accurately split a booking's paid_amount between Cash and QRIS
 * Handles online DP 50% (QRIS) + onsite 50% settlement (Cash) without over-counting cash drawer.
 */
function splitPaidByMethod(booking) {
  const paid = parseFloat(booking.paid_amount || 0);
  const total = parseFloat(booking.total_price || 0);
  const method = String(booking.settlement_method || '').toLowerCase();

  if (paid <= 0) {
    return { cash: 0, qris: 0, label: method === 'cash' ? 'Tunai' : 'QRIS' };
  }

  // Online booking that paid DP 50% via QRIS, then settled remaining 50% in Cash on-site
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

/**
 * GET /api/admin/summary
 */
async function getAdminSummary(req, res, next) {
  try {
    const today = getTodayWIB();
    const startOfMonth = today.slice(0, 7) + '-01';

    // 1. Stats
    const todayBookingsCount = await Booking.count({
      where: { booking_date: today }
    });

    const needConfirmationCount = await Booking.count({
      where: {
        payment_status: { [Op.in]: ['pending_hold', 'dp_paid_50'] },
        proof_of_payment: { [Op.ne]: null }
      }
    });

    const pendingPaymentCount = await Booking.count({
      where: {
        payment_status: 'pending_hold',
        proof_of_payment: null
      }
    });

    const monthlyRevenue = await Booking.sum('paid_amount', {
      where: {
        booking_date: { [Op.gte]: startOfMonth },
        payment_status: { [Op.in]: ['dp_paid_50', 'fully_paid'] }
      }
    }) || 0;

    const cancelledThisMonth = await Booking.count({
      where: {
        booking_date: { [Op.gte]: startOfMonth },
        payment_status: 'expired_cancelled'
      }
    });

    // 1b. Daily Cash Breakdown (Today WIB - Tunai vs QRIS & Walk-in vs Online)
    const todayBookingsList = await Booking.findAll({
      where: {
        booking_date: today,
        payment_status: { [Op.ne]: 'expired_cancelled' }
      },
      include: [{ model: Field, as: 'field', attributes: ['id', 'name'] }],
      order: [['start_hour', 'ASC']]
    });

    const todayPaidBookings = todayBookingsList.filter((b) =>
      ['dp_paid_50', 'fully_paid'].includes(b.payment_status)
    );

    let cashRevenue = 0;
    let qrisRevenue = 0;
    let walkinCount = 0;
    let onlineCount = 0;

    for (const b of todayPaidBookings) {
      const split = splitPaidByMethod(b);
      cashRevenue += split.cash;
      qrisRevenue += split.qris;
      if (b.is_manual) {
        walkinCount += 1;
      } else {
        onlineCount += 1;
      }
    }

    const dailyCash = {
      date: today,
      total_revenue: cashRevenue + qrisRevenue,
      cash_revenue: cashRevenue,
      qris_revenue: qrisRevenue,
      walkin_count: walkinCount,
      online_count: onlineCount,
      paid_count: todayPaidBookings.length
    };

    // 1c. Last 7 days revenue trend (WIB)
    const dayLabels = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const last7Dates = [];
    const baseDate = new Date(`${today}T12:00:00+07:00`);
    for (let i = 6; i >= 0; i--) {
      const d = new Date(baseDate.getTime() - i * 86400000);
      const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d);
      last7Dates.push({
        iso,
        label: dayLabels[d.getDay()]
      });
    }

    const sevenDaysBookings = await Booking.findAll({
      where: {
        booking_date: { [Op.between]: [last7Dates[0].iso, today] },
        payment_status: { [Op.in]: ['dp_paid_50', 'fully_paid'] }
      },
      attributes: ['booking_date', 'paid_amount']
    });

    const revByDate = {};
    for (const b of sevenDaysBookings) {
      revByDate[b.booking_date] = (revByDate[b.booking_date] || 0) + parseFloat(b.paid_amount || 0);
    }

    const chartData = last7Dates.map((d) => ({
      name: `${d.label} ${d.iso.slice(8, 10)}`,
      date: d.iso,
      value: revByDate[d.iso] || 0
    }));

    // 2. Action Required Bookings (latest 10)
    const actionRequired = await Booking.findAll({
      where: {
        payment_status: { [Op.in]: ['pending_hold', 'dp_paid_50'] },
        proof_of_payment: { [Op.ne]: null }
      },
      include: [{ model: Field, as: 'field', attributes: ['id', 'name'] }],
      order: [['updated_at', 'DESC']],
      limit: 10
    });

    // 3. Today's hourly schedule timeline
    const todaySlots = await BookingSlot.findAll({
      where: { booking_date: today, is_active: true },
      include: [{
        model: Booking,
        as: 'booking',
        attributes: ['id', 'booking_code', 'customer_name', 'whatsapp', 'payment_status']
      }],
      order: [['hour', 'ASC']]
    });

    return res.status(200).json({
      success: true,
      data: {
        stats: {
          today_bookings: todayBookingsCount,
          today_revenue: dailyCash.total_revenue,
          need_confirmation: needConfirmationCount,
          pending_payment: pendingPaymentCount,
          monthly_revenue: monthlyRevenue,
          cancelled_this_month: cancelledThisMonth
        },
        daily_cash: dailyCash,
        chart_data: chartData,
        today_bookings: todayBookingsList,
        action_required: actionRequired,
        today_slots: todaySlots
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/bookings
 */
async function getBookings(req, res, next) {
  try {
    const { status, field_id, tariff_tier, category, from, to, q, page = 1, limit = 15 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
    const offset = (pageNum - 1) * limitNum;

    const where = {};
    if (status && status !== 'all') {
      where.payment_status = status;
    }
    if (field_id) {
      where.field_id = field_id;
    }
    if (tariff_tier || category) {
      where.tariff_tier = tariff_tier || category;
    }
    if (from && to) {
      where.booking_date = { [Op.between]: [from, to] };
    } else if (from) {
      where.booking_date = { [Op.gte]: from };
    } else if (to) {
      where.booking_date = { [Op.lte]: to };
    }
    if (q) {
      where[Op.or] = [
        { booking_code: { [Op.like]: `%${q.trim()}%` } },
        { customer_name: { [Op.like]: `%${q.trim()}%` } },
        { whatsapp: { [Op.like]: `%${q.trim()}%` } }
      ];
    }

    const { count, rows } = await Booking.findAndCountAll({
      where,
      include: [
        { model: Field, as: 'field', attributes: ['id', 'name', 'price_umum', 'price_mahasiswa', 'price_karyawan'] },
        { model: User, as: 'user', attributes: ['id', 'full_name', 'email', 'identity_status'] },
        {
          model: BookingMember,
          as: 'members',
          include: [{
            model: User,
            as: 'user',
            attributes: ['id', 'full_name', 'email', 'category', 'identity_number', 'identity_status']
          }]
        }
      ],
      distinct: true,
      order: [['created_at', 'DESC']],
      limit: limitNum,
      offset
    });

    return res.status(200).json({
      success: true,
      data: {
        bookings: rows,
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
 * GET /api/admin/bookings/:id
 */
async function getBookingDetail(req, res, next) {
  try {
    const booking = await Booking.findByPk(req.params.id, {
      include: [
        { model: Field, as: 'field' },
        { model: User, as: 'user', attributes: ['id', 'full_name', 'email', 'phone', 'identity_status', 'identity_card_path'] },
        { model: BookingSlot, as: 'slots' },
        {
          model: BookingMember,
          as: 'members',
          include: [{
            model: User,
            as: 'user',
            attributes: ['id', 'full_name', 'email', 'category', 'identity_number', 'identity_card_path', 'identity_status']
          }]
        }
      ]
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Data booking tidak ditemukan.'
      });
    }

    return res.status(200).json({
      success: true,
      data: booking
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/bookings/:id/confirm-dp
 */
async function confirmDp(req, res, next) {
  try {
    const booking = await Booking.findByPk(req.params.id);
    if (!booking) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Booking tidak ditemukan.' });
    }
    if (booking.payment_status === 'expired_cancelled') {
      return res.status(400).json({
        success: false,
        code: 'INVALID_STATUS',
        message: 'Booking yang sudah dibatalkan/kedaluwarsa tidak dapat dikonfirmasi lagi.'
      });
    }

    booking.payment_status = 'dp_paid_50';
    booking.paid_amount = Math.round(booking.total_price * 0.5);
    booking.confirmed_by = req.user.id;
    booking.confirmed_at = new Date();
    booking.hold_expires_at = null;
    booking.cancel_reason = null;
    await booking.save();

    await BookingSlot.update(
      { status: 'dp_paid_50' },
      { where: { booking_id: booking.id, is_active: true } }
    );

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'KONFIRMASI_DP',
      entityType: 'booking',
      entityId: booking.id,
      detail: { code: booking.booking_code, amount: booking.paid_amount },
      req
    });

    notifyBookingOwner(booking, 'dp_confirmed');

    return res.status(200).json({
      success: true,
      message: 'Pembayaran DP 50% berhasil dikonfirmasi.',
      data: booking
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/bookings/:id/confirm-payment
 */
async function confirmFullPayment(req, res, next) {
  try {
    const booking = await Booking.findByPk(req.params.id);
    if (!booking) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Booking tidak ditemukan.' });
    }
    if (booking.payment_status === 'expired_cancelled') {
      return res.status(400).json({
        success: false,
        code: 'INVALID_STATUS',
        message: 'Booking yang sudah dibatalkan/kedaluwarsa tidak dapat dikonfirmasi lagi.'
      });
    }

    booking.payment_status = 'fully_paid';
    booking.paid_amount = booking.total_price;
    if (req.body?.settlement_method && ['cash', 'qris'].includes(req.body.settlement_method)) {
      booking.settlement_method = req.body.settlement_method;
    } else if (!booking.settlement_method) {
      booking.settlement_method = 'qris';
    }
    booking.confirmed_by = req.user.id;
    booking.confirmed_at = new Date();
    booking.hold_expires_at = null;
    booking.cancel_reason = null;
    await booking.save();

    await BookingSlot.update(
      { status: 'fully_paid' },
      { where: { booking_id: booking.id, is_active: true } }
    );

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'KONFIRMASI_LUNAS',
      entityType: 'booking',
      entityId: booking.id,
      detail: { code: booking.booking_code, total: booking.total_price, method: booking.settlement_method },
      req
    });

    notifyBookingOwner(booking, 'full_confirmed');

    return res.status(200).json({
      success: true,
      message: 'Pembayaran LUNAS berhasil dikonfirmasi.',
      data: booking
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/bookings/:id/reject-proof
 */
async function rejectProof(req, res, next) {
  try {
    const { action = 'extend', reason = 'Bukti transfer tidak valid/tidak terbaca' } = req.body;
    const booking = await Booking.findByPk(req.params.id);
    if (!booking) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Booking tidak ditemukan.' });
    }
    if (booking.payment_status === 'expired_cancelled') {
      return res.status(400).json({
        success: false,
        code: 'INVALID_STATUS',
        message: 'Booking ini sudah dibatalkan/kedaluwarsa.'
      });
    }

    const oldProofPath = booking.proof_of_payment;

    if (action === 'cancel') {
      booking.payment_status = 'expired_cancelled';
      booking.cancel_reason = reason;
      booking.cancelled_by = req.user.id;
      booking.hold_expires_at = null;
      await booking.save();

      await BookingSlot.update(
        { is_active: false, active_flag: null, status: 'expired_cancelled' },
        { where: { booking_id: booking.id } }
      );
      safeDeletePrivateFile(oldProofPath);
    } else {
      // Extend hold by 30 mins, record rejection reason for customer visibility, and remove invalid receipt from disk
      booking.payment_status = 'pending_hold';
      booking.proof_of_payment = null;
      booking.paid_amount = 0.00;
      booking.cancel_reason = reason;
      booking.hold_expires_at = new Date(Date.now() + 30 * 60 * 1000);
      await booking.save();

      await BookingSlot.update(
        { status: 'pending_hold' },
        { where: { booking_id: booking.id } }
      );
      safeDeletePrivateFile(oldProofPath);
    }

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'TOLAK_BUKTI',
      entityType: 'booking',
      entityId: booking.id,
      detail: { code: booking.booking_code, action, reason },
      req
    });

    notifyBookingOwner(booking, action === 'cancel' ? 'cancelled' : 'proof_rejected', reason);

    return res.status(200).json({
      success: true,
      message: action === 'cancel' ? 'Booking berhasil dibatalkan.' : 'Bukti ditolak dan waktu pembayaran diperpanjang 30 menit.',
      data: booking
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/bookings/:id/change-to-umum
 * Switches booking to 'umum' tier with atomic price recalculation and activity log
 */
async function changeToUmum(req, res, next) {
  const transaction = await sequelize.transaction();
  try {
    const { reason = 'Dokumen KTM/KTA tidak valid. Dialihkan ke tarif umum.' } = req.body;
    const booking = await Booking.findByPk(req.params.id, {
      include: [{ model: Field, as: 'field' }],
      transaction
    });

    if (!booking) {
      await transaction.rollback();
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Booking tidak ditemukan.' });
    }
    if (booking.payment_status === 'expired_cancelled') {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'INVALID_STATUS',
        message: 'Booking yang sudah dibatalkan tidak dapat diubah tarifnya.'
      });
    }

    const oldTariff = booking.tariff_tier;
    const oldPerHour = parseFloat(booking.price_per_hour);
    const oldTotal = parseFloat(booking.total_price);
    const paidAmount = parseFloat(booking.paid_amount || 0);
    const hoursCount = booking.hours_count || Math.max(1, (booking.end_hour - booking.start_hour) || 1);
    const hoursList = [];
    for (let h = booking.start_hour; h < booking.end_hour; h++) hoursList.push(h);

    const quoteUmum = calculateTariffQuote({
      field: booking.field,
      hours: hoursList.length > 0 ? hoursList : null,
      hoursCount,
      tariffTier: 'umum'
    });
    const priceUmum = quoteUmum.price_per_hour;
    const newTotal = quoteUmum.total;
    const diff = newTotal - oldTotal;

    booking.tariff_tier = 'umum';
    booking.price_per_hour = priceUmum;
    booking.hours_count = hoursCount;
    booking.total_price = newTotal;

    // If booking was marked fully_paid at cheaper tier, downgrade status to dp_paid_50 so remaining balance is collected!
    if (booking.payment_status === 'fully_paid' && paidAmount < newTotal) {
      booking.payment_status = 'dp_paid_50';
      booking.settled_by = null;
      booking.settled_at = null;
      await BookingSlot.update(
        { status: 'dp_paid_50' },
        { where: { booking_id: booking.id, is_active: true }, transaction }
      );
    }

    booking.cancel_reason = reason ? `Dialihkan ke tarif umum: ${reason}` : 'Identitas civitas tidak sesuai. Dialihkan ke tarif umum.';
    await booking.save({ transaction });

    await transaction.commit();

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'PINDAH_TARIF_UMUM',
      entityType: 'booking',
      entityId: booking.id,
      detail: {
        code: booking.booking_code,
        old_tariff: oldTariff,
        new_tariff: 'umum',
        old_per_hour: oldPerHour,
        new_per_hour: priceUmum,
        old_total: oldTotal,
        new_total: newTotal,
        diff,
        reason
      },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Tarif berhasil dialihkan ke tarif umum dan total harga dihitung ulang.',
      data: {
        booking,
        old_tariff: oldTariff,
        new_tariff: 'umum',
        old_total: oldTotal,
        new_total: newTotal,
        diff,
        remaining: Math.max(0, newTotal - parseFloat(booking.paid_amount || 0))
      }
    });
  } catch (err) {
    if (transaction && !transaction.finished) await transaction.rollback();
    next(err);
  }
}

/**
 * PATCH /api/admin/bookings/:id/verify-identity
 * Approves identity or redirects to changeToUmum
 */
async function verifyIdentity(req, res, next) {
  try {
    const { action = 'approve', status } = req.body;
    if (action === 'change_to_umum' || action === 'downgrade_to_umum' || req.body.downgrade_to_umum) {
      return changeToUmum(req, res, next);
    }

    const transaction = await sequelize.transaction();
    try {
      const booking = await Booking.findByPk(req.params.id, { transaction });
      if (!booking) {
        await transaction.rollback();
        return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Booking tidak ditemukan.' });
      }

      if (booking.user_id) {
        await User.update(
          { identity_status: 'verified', identity_verified_at: new Date() },
          { where: { id: booking.user_id }, transaction }
        );
      }
      await transaction.commit();

      await logActivity({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'SETUJUI_IDENTITAS',
        entityType: 'booking',
        entityId: booking.id,
        req
      });

      return res.status(200).json({
        success: true,
        message: 'Identitas pemesan berhasil disetujui.',
        data: booking
      });
    } catch (innerErr) {
      if (transaction && !transaction.finished) await transaction.rollback();
      throw innerErr;
    }
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/bookings/:id/cancel
 */
async function cancelBooking(req, res, next) {
  try {
    const { reason = 'Dibatalkan oleh staf admin' } = req.body;
    const booking = await Booking.findByPk(req.params.id);
    if (!booking) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Booking tidak ditemukan.' });
    }
    if (booking.payment_status === 'expired_cancelled') {
      return res.status(400).json({
        success: false,
        code: 'INVALID_STATUS',
        message: 'Booking ini sudah dibatalkan sebelumnya.'
      });
    }
    if (booking.is_checked_in) {
      return res.status(400).json({
        success: false,
        code: 'ALREADY_CHECKED_IN',
        message: 'Tiket yang sudah check-in / digunakan bermain tidak dapat dibatalkan agar data pembukuan tetap akurat.'
      });
    }

    booking.payment_status = 'expired_cancelled';
    booking.cancel_reason = reason;
    booking.cancelled_by = req.user.id;
    booking.hold_expires_at = null;
    await booking.save();

    // Instantly free slots
    await BookingSlot.update(
      { is_active: false, active_flag: null, status: 'expired_cancelled' },
      { where: { booking_id: booking.id } }
    );

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ADMIN_BATALKAN_BOOKING',
      entityType: 'booking',
      entityId: booking.id,
      detail: { code: booking.booking_code, reason },
      req
    });

    notifyBookingOwner(booking, 'cancelled', reason);

    return res.status(200).json({
      success: true,
      message: 'Booking berhasil dibatalkan dan slot langsung terbuka kembali.',
      data: booking
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/bookings/manual
 * Walk-in manual booking by admin (Skenario 1-3: Instant Lunas, DP 50% hari lain, & Tarif Mahasiswa/Karyawan 5 Civitas)
 */
async function manualBooking(req, res, next) {
  const transaction = await sequelize.transaction();
  try {
    const {
      field_id = 1,
      booking_date,
      start_hour,
      end_hour,
      hours: rawHours,
      customer_name,
      whatsapp = '',
      category = 'umum',
      tariff_tier,
      identity_number = '',
      members: rawMembersInput,
      total_price,
      payment_type = 'full_100',
      payment_status = 'fully_paid',
      payment_method,
      settlement_method,
      check_in_now = false
    } = req.body;

    const targetFieldId = parseInt(field_id, 10) || 1;
    const targetDate = String(booking_date || '').trim();
    const cleanName = String(customer_name || '').trim();
    const cleanWa = String(whatsapp || '').trim();

    if (!targetDate || !cleanName) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Tanggal main dan nama pemesan/tim wajib diisi.'
      });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Format tanggal main tidak valid (YYYY-MM-DD).'
      });
    }

    const todayStr = getTodayWIB();
    const currentHour = getCurrentHourWIB();
    if (targetDate < todayStr) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Tidak dapat membuat booking langsung pada tanggal yang sudah lewat.'
      });
    }

    let hours = [];
    if (Array.isArray(rawHours) && rawHours.length > 0) {
      hours = [...new Set(rawHours.map((h) => parseInt(h, 10)).filter((h) => !Number.isNaN(h)))].sort((a, b) => a - b);
    } else {
      const s = parseInt(start_hour, 10);
      const e = parseInt(end_hour, 10);
      if (!Number.isNaN(s) && !Number.isNaN(e) && e > s) {
        for (let h = s; h < e; h++) hours.push(h);
      }
    }

    if (hours.length === 0 || hours.length > 3) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Pilih 1 hingga 3 jam bermain yang berurutan.'
      });
    }

    for (let i = 1; i < hours.length; i++) {
      if (hours[i] !== hours[i - 1] + 1) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Jam bermain harus berurutan tanpa jeda.'
        });
      }
    }

    const s = Math.min(...hours);
    const e = Math.max(...hours) + 1;

    const field = await Field.findByPk(targetFieldId, { transaction });
    if (!field) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Lapangan tidak ditemukan.'
      });
    }

    // Validate operational hours against field config (walk-in allows current ongoing hour h === currentHour)
    const openHour = parseInt(field.day_start_hour, 10) || 6;
    const closeHour = parseInt(field.close_hour, 10) || 24;
    for (const h of hours) {
      if (h < openHour || h >= closeHour) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: `Jam ${String(h).padStart(2, '0')}:00 di luar jam operasional (${String(openHour).padStart(2, '0')}:00–${String(closeHour).padStart(2, '0')}:00 WIB).`
        });
      }
      if (targetDate === todayStr && h < currentHour) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: `Jam ${String(h).padStart(2, '0')}:00 sudah lewat waktu operasional hari ini.`
        });
      }
    }

    // Collision check against active booking_slots and blocked_slots
    const conflicts = await BookingSlot.findAll({
      where: {
        field_id: targetFieldId,
        booking_date: targetDate,
        hour: { [Op.in]: hours },
        is_active: true
      },
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    if (conflicts.length > 0) {
      await transaction.rollback();
      return res.status(409).json({
        success: false,
        code: 'SLOT_TAKEN',
        message: 'Jadwal yang dipilih sudah terisi oleh pemesan lain.'
      });
    }

    const blockedConflicts = await BlockedSlot.findAll({
      where: {
        field_id: targetFieldId,
        booking_date: targetDate,
        hour: { [Op.in]: hours }
      },
      transaction
    });
    if (blockedConflicts.length > 0) {
      await transaction.rollback();
      return res.status(409).json({
        success: false,
        code: 'SLOT_BLOCKED',
        message: 'Salah satu jam yang dipilih sedang diblokir / perawatan.'
      });
    }

    const tier = String(tariff_tier || category || 'umum').toLowerCase().trim();
    if (!['umum', 'mahasiswa', 'karyawan'].includes(tier)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Kategori tarif tidak valid.'
      });
    }

    // Skenario 3: Tarif Mahasiswa / Karyawan wajib menyertakan 4 nama + NPM/NIP anggota
    const isCampusTier = tier === 'mahasiswa' || tier === 'karyawan';
    const leaderIdNum = String(identity_number || '').trim();
    let manualMembers = [];

    if (isCampusTier) {
      const idLabel = tier === 'mahasiswa' ? 'NPM' : 'NIP / ID Karyawan';
      const roleLabel = tier === 'mahasiswa' ? 'Mahasiswa' : 'Karyawan';

      if (leaderIdNum.length < 4 || leaderIdNum.length > 30) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: `${idLabel} pemesan (ketua) wajib diisi (4–30 karakter).`
        });
      }

      let rawList = rawMembersInput || [];
      if (typeof rawList === 'string') {
        try { rawList = JSON.parse(rawList); } catch { rawList = []; }
      }
      if (!Array.isArray(rawList)) rawList = [];

      const cleaned = rawList
        .map((m) => ({
          full_name: String(m?.full_name || m?.name || m?.member_name || '').trim(),
          identity_number: String(m?.identity_number || m?.id_number || '').trim(),
        }))
        .filter((m) => m.full_name || m.identity_number);

      if (cleaned.length < 4) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          code: 'MIN_MEMBERS_REQUIRED',
          message: `Tarif ${roleLabel} wajib menyertakan 4 nama & ${idLabel} anggota (total 5 orang termasuk pemesan).`
        });
      }

      const seenIds = new Set([leaderIdNum.toLowerCase()]);
      for (let i = 0; i < cleaned.length; i++) {
        const { full_name: mName, identity_number: mId } = cleaned[i];
        if (mName.length < 2) {
          await transaction.rollback();
          return res.status(400).json({
            success: false,
            code: 'INVALID_MEMBERS',
            message: `Nama anggota ke-${i + 1} wajib diisi.`
          });
        }
        if (mId.length < 4 || mId.length > 30) {
          await transaction.rollback();
          return res.status(400).json({
            success: false,
            code: 'INVALID_MEMBERS',
            message: `${idLabel} anggota ke-${i + 1} (${mName}) wajib diisi (4–30 karakter).`
          });
        }
        const normId = mId.toLowerCase();
        if (seenIds.has(normId)) {
          await transaction.rollback();
          return res.status(400).json({
            success: false,
            code: 'DUPLICATE_MEMBER_ID',
            message: `${idLabel} "${mId}" tercatat ganda. Setiap anggota wajib memiliki ${idLabel} berbeda.`
          });
        }
        seenIds.add(normId);
      }

      manualMembers = cleaned;
    }

    const resolvedPayStatus = payment_status === 'dp_paid_50' ? 'dp_paid_50' : 'fully_paid';
    const resolvedPayType = resolvedPayStatus === 'dp_paid_50' ? 'dp_50' : (payment_type === 'dp_50' ? 'dp_50' : 'full_100');
    const resolvedMethod = ['cash', 'qris'].includes(String(settlement_method || payment_method || '').toLowerCase())
      ? String(settlement_method || payment_method).toLowerCase()
      : 'cash';

    const bookingCode = await generateBookingCode(targetDate);
    const bookingId = uuidv4();
    const hoursCount = hours.length;
    const quote = calculateTariffQuote({
      field,
      hours,
      hoursCount,
      paymentType: resolvedPayType,
      tariffTier: tier
    });
    const pricePerHour = quote.price_per_hour;
    const finalPrice = parseFloat(total_price) > 0 ? parseFloat(total_price) : quote.total;
    const paidAmount = resolvedPayStatus === 'fully_paid' ? finalPrice : Math.round(finalPrice * 0.5);
    const now = new Date();
    const shouldCheckIn = Boolean(check_in_now);

    const newBooking = await Booking.create({
      id: bookingId,
      booking_code: bookingCode,
      user_id: null, // Walk-in
      field_id: targetFieldId,
      customer_name: cleanName,
      whatsapp: cleanWa || '-',
      tariff_tier: tier,
      identity_number: leaderIdNum || null,
      price_per_hour: pricePerHour,
      hours_count: hoursCount,
      booking_date: targetDate,
      start_hour: s,
      end_hour: e,
      total_price: finalPrice,
      paid_amount: paidAmount,
      payment_status: resolvedPayStatus,
      payment_type: resolvedPayType,
      settlement_method: resolvedMethod,
      settled_by: resolvedPayStatus === 'fully_paid' ? req.user.id : null,
      settled_at: resolvedPayStatus === 'fully_paid' ? now : null,
      is_checked_in: shouldCheckIn,
      checked_in_at: shouldCheckIn ? now : null,
      checked_in_by: shouldCheckIn ? req.user.id : null,
      confirmed_by: req.user.id,
      confirmed_at: now,
      is_manual: true
    }, { transaction });

    const slotEntries = hours.map(h => ({
      booking_id: bookingId,
      field_id: targetFieldId,
      booking_date: targetDate,
      hour: h,
      is_active: true,
      active_flag: 1,
      status: resolvedPayStatus
    }));

    await BookingSlot.bulkCreate(slotEntries, { transaction });

    // Clear any temporary lock timers on these hours
    await LockTimer.destroy({
      where: {
        field_id: targetFieldId,
        booking_date: targetDate,
        hour: { [Op.in]: hours }
      },
      transaction
    });

    let savedMembers = [];
    if (isCampusTier && manualMembers.length > 0) {
      const memberRows = [
        {
          id: uuidv4(),
          booking_id: bookingId,
          user_id: null,
          member_name: cleanName,
          identity_number: leaderIdNum,
          role_in_team: 'leader'
        },
        ...manualMembers.map((m) => ({
          id: uuidv4(),
          booking_id: bookingId,
          user_id: null,
          member_name: m.full_name,
          identity_number: m.identity_number,
          role_in_team: 'member'
        }))
      ];
      await BookingMember.bulkCreate(memberRows, { transaction });
      savedMembers = memberRows.map((r) => ({
        id: r.id,
        full_name: r.member_name,
        identity_number: r.identity_number,
        role_in_team: r.role_in_team
      }));
    }

    await transaction.commit();

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'BOOKING_MANUAL',
      entityType: 'booking',
      entityId: bookingId,
      detail: {
        code: bookingCode,
        customer: cleanName,
        tariff_tier: tier,
        payment_status: resolvedPayStatus,
        settlement_method: resolvedMethod,
        paid_amount: paidAmount,
        checked_in: shouldCheckIn
      },
      req
    });

    return res.status(201).json({
      success: true,
      message: 'Booking langsung berhasil dicatat ke pembukuan.',
      data: {
        ...newBooking.toJSON(),
        field_name: field.name,
        remaining_balance: Math.max(0, finalPrice - paidAmount),
        members: savedMembers
      }
    });
  } catch (err) {
    if (transaction && !transaction.finished) await transaction.rollback();
    next(err);
  }
}

/**
 * GET /api/admin/schedule
 * Weekly schedule grid per field
 */
async function getSchedule(req, res, next) {
  try {
    const { field_id = 1, week, date } = req.query;
    const targetFieldId = parseInt(field_id, 10);

    let dateFilter;
    let weekDays = [];

    if (date) {
      dateFilter = String(date).trim();
      weekDays = [dateFilter];
    } else {
      // Calculate Monday of target week
      let baseDate = new Date();
      if (week) baseDate = new Date(week);
      const day = baseDate.getDay();
      const diff = baseDate.getDate() - day + (day === 0 ? -6 : 1); // Monday
      const monday = new Date(baseDate.setDate(diff));

      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        weekDays.push(getTodayWIB(d));
      }
      dateFilter = { [Op.in]: weekDays };
    }

    const slots = await BookingSlot.findAll({
      where: {
        field_id: targetFieldId,
        booking_date: dateFilter,
        is_active: true
      },
      include: [{
        model: Booking,
        as: 'booking',
        attributes: ['id', 'booking_code', 'customer_name', 'whatsapp', 'payment_status', 'tariff_tier']
      }],
      order: [['booking_date', 'ASC'], ['hour', 'ASC']]
    });

    const blocked = await BlockedSlot.findAll({
      where: {
        field_id: targetFieldId,
        booking_date: dateFilter
      },
      order: [['booking_date', 'ASC'], ['hour', 'ASC']]
    });

    return res.status(200).json({
      success: true,
      data: {
        field_id: targetFieldId,
        date: date || null,
        week_days: weekDays,
        slots,
        blocked_slots: blocked
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/blocked-slots
 */
async function blockSlot(req, res, next) {
  try {
    const {
      field_id = 1,
      booking_date,
      date,
      hour,
      start_hour,
      end_hour,
      reason = 'Pemeliharaan Lapangan'
    } = req.body;

    const targetFieldId = parseInt(field_id, 10);
    const targetDate = String(booking_date || date || '').trim();
    if (!targetDate || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Tanggal wajib diisi dengan format yang valid.'
      });
    }

    const todayStr = getTodayWIB();
    if (targetDate < todayStr) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Tidak dapat memblokir slot pada tanggal yang sudah lewat.'
      });
    }

    let hoursToBlock = [];
    if (hour !== undefined && hour !== null && hour !== '') {
      hoursToBlock = [parseInt(hour, 10)];
    } else if (start_hour !== undefined && end_hour !== undefined) {
      const s = parseInt(start_hour, 10);
      const e = parseInt(end_hour, 10);
      if (isNaN(s) || isNaN(e) || e <= s) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Jam selesai harus lebih besar dari jam mulai.'
        });
      }
      for (let h = s; h < e; h++) hoursToBlock.push(h);
    } else {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Jam yang akan diblokir wajib diisi.'
      });
    }

    // Validate operational hours against field config
    const field = await Field.findByPk(targetFieldId);
    if (!field) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Lapangan tidak ditemukan.'
      });
    }
    const openHour = parseInt(field.day_start_hour, 10) || 6;
    const closeHour = parseInt(field.close_hour, 10) || 24;
    for (const h of hoursToBlock) {
      if (Number.isNaN(h) || h < openHour || h >= closeHour) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: `Jam ${String(h).padStart(2, '0')}:00 berada di luar jam operasional (${String(openHour).padStart(2, '0')}:00–${String(closeHour).padStart(2, '0')}:00 WIB).`
        });
      }
    }

    // Ensure none of the requested hours are already booked
    const activeBooking = await BookingSlot.findOne({
      where: {
        field_id: targetFieldId,
        booking_date: targetDate,
        hour: { [Op.in]: hoursToBlock },
        is_active: true
      }
    });

    if (activeBooking) {
      return res.status(409).json({
        success: false,
        code: 'SLOT_TAKEN',
        message: `Jam ${String(activeBooking.hour).padStart(2, '0')}:00 sudah dipesan oleh pengguna dan tidak dapat diblokir.`
      });
    }

    const existingBlocked = await BlockedSlot.findAll({
      where: {
        field_id: targetFieldId,
        booking_date: targetDate,
        hour: { [Op.in]: hoursToBlock }
      },
      attributes: ['hour']
    });
    const alreadyBlockedSet = new Set(existingBlocked.map(b => Number(b.hour)));
    const newHours = hoursToBlock.filter(h => !alreadyBlockedSet.has(h));

    if (newHours.length === 0) {
      return res.status(409).json({
        success: false,
        code: 'ALREADY_BLOCKED',
        message: 'Semua jam yang dipilih sudah dalam status diblokir.'
      });
    }

    // Clear any temporary checkout lock timers on these hours so no customer can race into a blocked slot
    await LockTimer.destroy({
      where: {
        field_id: targetFieldId,
        booking_date: targetDate,
        hour: { [Op.in]: newHours }
      }
    });

    const created = [];
    for (const h of newHours) {
      const row = await BlockedSlot.create({
        field_id: targetFieldId,
        booking_date: targetDate,
        hour: h,
        reason,
        created_by: req.user.id
      });
      created.push(row);
    }

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'BLOKIR_SLOT',
      entityType: 'slot',
      entityId: created[0]?.id || targetDate,
      detail: { field_id: targetFieldId, date: targetDate, hours: newHours, reason },
      req
    });

    return res.status(201).json({
      success: true,
      message: `${created.length} slot jam berhasil dinonaktifkan/diblokir.`,
      data: created.length === 1 ? created[0] : created
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/admin/blocked-slots/:id
 */
async function unblockSlot(req, res, next) {
  try {
    const blocked = await BlockedSlot.findByPk(req.params.id);
    if (!blocked) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Data blokir slot tidak ditemukan.' });
    }

    await blocked.destroy();

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'BUKA_BLOKIR_SLOT',
      entityType: 'slot',
      entityId: req.params.id,
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Blokir slot berhasil dibuka kembali.'
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/users
 */
async function getUsers(req, res, next) {
  try {
    const { q, category, role, page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    // Default to standard 'user' accounts so staff/superadmin aren't accidentally altered from User Management
    const where = { role: role || 'user' };
    if (category) where.category = category;
    if (q) {
      where[Op.or] = [
        { full_name: { [Op.like]: `%${q.trim()}%` } },
        { email: { [Op.like]: `%${q.trim()}%` } },
        { phone: { [Op.like]: `%${q.trim()}%` } },
        { identity_number: { [Op.like]: `%${q.trim()}%` } }
      ];
    }

    const { count, rows } = await User.findAndCountAll({
      where,
      attributes: { exclude: ['password'] },
      include: [{ model: Booking, as: 'bookings', attributes: ['id', 'payment_status'] }],
      order: [['created_at', 'DESC']],
      limit: limitNum,
      offset
    });

    // Pulihkan akun civitas lama yang sempat tersimpan sebagai 'umum'
    for (const u of rows) {
      if (u.role === 'user' && u.category === 'umum') {
        const lowerEmail = String(u.email || '').toLowerCase();
        const derived = lowerEmail.endsWith('@student.polinela.ac.id')
          ? 'mahasiswa'
          : lowerEmail.endsWith('@polinela.ac.id')
            ? 'karyawan'
            : null;
        if (derived) {
          u.category = derived;
          await u.save().catch(() => {});
        }
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        users: rows,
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
 * PATCH /api/admin/users/:id/identity
 * Supports updating identity_status, category (superadmin/admin), or toggling is_active
 */
async function verifyUserIdentity(req, res, next) {
  try {
    const { status, category, toggle_active, is_active, reason = null } = req.body || {};
    const user = await User.findByPk(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Pengguna tidak ditemukan.' });
    }

    if (user.role !== 'user' && req.user.role !== 'superadmin') {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Tidak diizinkan mengubah akun pengelola/superadmin dari menu ini.'
      });
    }

    const changes = {};

    if (category) {
      const catLower = String(category).toLowerCase();
      if (user.role === 'user' && !['mahasiswa', 'karyawan'].includes(catLower)) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Akun terdaftar hanya mendukung kategori Mahasiswa atau Karyawan (Umum tidak memiliki akun).'
        });
      }
      if (['umum', 'mahasiswa', 'karyawan'].includes(catLower)) {
        user.category = catLower;
        changes.category = user.category;
      }
    }

    if (toggle_active) {
      if (user.id === req.user.id) {
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN',
          message: 'Tidak dapat menonaktifkan akun Anda sendiri.'
        });
      }
      user.is_active = !user.is_active;
      changes.is_active = user.is_active;
    } else if (typeof is_active === 'boolean') {
      user.is_active = is_active;
      changes.is_active = user.is_active;
    }

    if (status && ['none', 'pending', 'verified', 'rejected'].includes(status)) {
      user.identity_status = status;
      user.identity_verified_at = status === 'verified' ? new Date() : null;
      changes.identity_status = user.identity_status;
    }

    await user.save();

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'PERBARUI_USER',
      entityType: 'user',
      entityId: user.id,
      detail: { ...changes, reason },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Data akun pengguna berhasil diperbarui.',
      data: {
        id: user.id,
        category: user.category,
        is_active: user.is_active,
        status: user.identity_status
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/users/:id/reset-password
 * Admin resets a user's password (e.g. if user forgot and contacted helpdesk)
 */
async function resetUserPassword(req, res, next) {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Pengguna tidak ditemukan.'
      });
    }

    if (user.role !== 'user' && req.user.role !== 'superadmin') {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Hanya Superadmin yang dapat mereset kata sandi akun staf/admin.'
      });
    }

    // Default reset password: Poli1234#
    const temporaryPassword = req.body.new_password || 'Poli1234#';
    const salt = await bcrypt.genSalt(12);
    user.password = await bcrypt.hash(temporaryPassword, salt);
    user.must_change_password = true;
    await user.save();

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'RESET_USER_PASSWORD_BY_ADMIN',
      entityType: 'user',
      entityId: user.id,
      detail: { email: user.email, name: user.full_name },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Password pengguna berhasil direset menjadi '${temporaryPassword}'. Pengguna diminta mengganti password saat login berikutnya.`,
      temporary_password: temporaryPassword
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/files/:type/:filename
 * Secure private file download gateway via JWT authentication
 */
async function getPrivateFile(req, res, next) {
  try {
    const { type, filename } = req.params;
    if (!['identity', 'receipts'].includes(type)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Kategori berkas tidak valid.'
      });
    }

    const cleanFilename = path.basename(filename);
    const filePath = path.join(__dirname, '../uploads', type, cleanFilename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Berkas tidak ditemukan.'
      });
    }

    const ext = path.extname(cleanFilename).toLowerCase();
    const mimeTypes = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf'
    };

    res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${cleanFilename}"`);

    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
  } catch (err) {
    next(err);
  }
}

// News CRUD for Admin
async function getAdminNews(req, res, next) {
  try {
    const list = await News.findAll({
      include: [{ model: GalleryImage, as: 'images', attributes: ['id', 'image_path', 'is_cover', 'sort_order'] }],
      order: [['created_at', 'DESC']]
    });
    const formatted = list.map((n) => {
      const json = n.toJSON();
      return {
        ...json,
        category: json.type || json.category || 'berita'
      };
    });
    return res.status(200).json({
      success: true,
      data: formatted
    });
  } catch (err) {
    next(err);
  }
}

async function createNews(req, res, next) {
  try {
    const { title, content, type = 'berita', category, event_date = null, is_published = 1 } = req.body;
    const finalType = type || category || 'berita';
    let coverPath = null;
    if (req.file) {
      coverPath = `/uploads/news/${req.file.filename}`;
    } else if (req.files && Array.isArray(req.files) && req.files.length > 0) {
      coverPath = `/uploads/news/${req.files[0].filename}`;
    }

    const news = await News.create({
      title: title.trim(),
      content: content.trim(),
      type: finalType,
      event_date: event_date || null,
      is_published: is_published == 1,
      image_path: coverPath,
      created_by: req.user.id
    });

    // If multi photos
    if (req.files && Array.isArray(req.files) && req.files.length > 0) {
      const gallery = req.files.map((f, idx) => ({
        news_id: news.id,
        image_path: `/uploads/news/${f.filename}`,
        is_cover: idx === 0,
        sort_order: idx + 1
      }));
      await GalleryImage.bulkCreate(gallery);
    }

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'BUAT_BERITA',
      entityType: 'news',
      entityId: news.id,
      detail: { title },
      req
    });

    return res.status(201).json({
      success: true,
      message: 'Berita/kegiatan berhasil dipublikasikan.',
      data: news
    });
  } catch (err) {
    next(err);
  }
}

async function updateNews(req, res, next) {
  try {
    const news = await News.findByPk(req.params.id);
    if (!news) return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Berita tidak ditemukan.' });

    const { title, content, type, event_date, is_published } = req.body;
    if (title) news.title = title.trim();
    if (content) news.content = content.trim();
    if (type) news.type = type;
    if (event_date !== undefined) news.event_date = event_date || null;
    if (is_published !== undefined) news.is_published = is_published == 1;

    if (req.file) {
      news.image_path = `/uploads/news/${req.file.filename}`;
    }
    await news.save();

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'UPDATE_BERITA',
      entityType: 'news',
      entityId: news.id,
      req
    });

    return res.status(200).json({ success: true, message: 'Berita berhasil diperbarui.', data: news });
  } catch (err) {
    next(err);
  }
}

async function deleteNews(req, res, next) {
  try {
    const news = await News.findByPk(req.params.id);
    if (!news) return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Berita tidak ditemukan.' });

    const deletedTitle = news.title;
    await news.destroy();

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'HAPUS_BERITA',
      entityType: 'news',
      entityId: req.params.id,
      detail: { title: deletedTitle },
      req
    });

    return res.status(200).json({ success: true, message: 'Berita berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/admin/bookings/scan/:code
 * Scan & validate ticket by booking code for match admission
 */
async function scanTicket(req, res, next) {
  try {
    const code = (req.params.code || req.query.code || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Kode tiket booking wajib dimasukkan.'
      });
    }

    const booking = await Booking.findOne({
      where: { booking_code: code },
      include: [
        { model: Field, as: 'field', attributes: ['id', 'name'] },
        {
          model: BookingMember,
          as: 'members',
          include: [{
            model: User,
            as: 'user',
            attributes: ['id', 'full_name', 'email', 'category', 'identity_number', 'identity_card_path', 'identity_status']
          }]
        }
      ]
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: `Tiket dengan kode ${code} tidak ditemukan di sistem.`
      });
    }

    const todayStr = getTodayWIB();
    const bookingDateStr = String(booking.booking_date);
    const isToday = bookingDateStr === todayStr;
    const isFuture = bookingDateStr > todayStr;
    const isPast = bookingDateStr < todayStr;

    const totalPrice = Number(booking.total_price);
    const paidAmount = Number(booking.paid_amount);
    const remainingBalance = Math.max(0, totalPrice - paidAmount);
    const isPaidValid = booking.payment_status === 'dp_paid_50' || booking.payment_status === 'fully_paid';

    let validationStatus = 'VALID';
    let statusMessage = 'Tiket valid dan siap digunakan.';

    if (booking.is_checked_in) {
      validationStatus = 'ALREADY_CHECKED_IN';
      statusMessage = `Tiket ini sudah dicheck-in pada ${booking.checked_in_at ? new Date(booking.checked_in_at).toLocaleString('id-ID') : 'sebelumnya'} oleh petugas ${booking.checked_in_by || 'Admin'}.`;
    } else if (booking.payment_status === 'expired_cancelled') {
      validationStatus = 'CANCELLED';
      statusMessage = 'Tiket ini telah dibatalkan atau kedaluwarsa.';
    } else if (booking.payment_status === 'pending_hold') {
      validationStatus = 'UNPAID';
      statusMessage = 'Tiket ini belum menyelesaikan pembayaran.';
    } else if (!isToday) {
      if (isFuture) {
        statusMessage = `Perhatian: Jadwal bermain adalah ${bookingDateStr} (belum hari ini).`;
      } else {
        statusMessage = `Perhatian: Jadwal bermain telah berlalu (${bookingDateStr}).`;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        id: booking.id,
        booking_code: booking.booking_code,
        customer_name: booking.customer_name,
        whatsapp: booking.whatsapp,
        field_name: booking.field?.name || 'Lapangan Mini Soccer Polinela',
        booking_date: booking.booking_date,
        start_hour: booking.start_hour,
        end_hour: booking.end_hour,
        hours_count: booking.hours_count,
        tariff_tier: booking.tariff_tier,
        total_price: totalPrice,
        paid_amount: paidAmount,
        remaining_balance: remainingBalance,
        payment_status: booking.payment_status,
        payment_type: booking.payment_type,
        proof_of_payment: booking.proof_of_payment || null,
        identity_card_path: booking.identity_card_path || null,
        is_checked_in: Boolean(booking.is_checked_in),
        checked_in_at: booking.checked_in_at,
        checked_in_by: booking.checked_in_by,
        settlement_method: booking.settlement_method || null,
        settled_at: booking.settled_at || null,
        members: Array.isArray(booking.members)
          ? booking.members.map((m) => ({
              id: m.id,
              role_in_team: m.role_in_team,
              user_id: m.user_id || null,
              full_name: m.member_name || m.user?.full_name || '-',
              email: m.user?.email || null,
              category: m.user?.category || booking.tariff_tier || '-',
              identity_number: m.identity_number || m.user?.identity_number || '-',
              identity_card_path: m.user?.identity_card_path || null,
              identity_status: m.user?.identity_status || 'verified'
            }))
          : [],
        is_today: isToday,
        is_future: isFuture,
        is_past: isPast,
        can_check_in: !booking.is_checked_in && isPaidValid,
        can_settle: booking.payment_status === 'dp_paid_50',
        validation_status: validationStatus,
        message: statusMessage
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/bookings/check-in
 * Check in &/or settle remaining DP 50% balance at the field after scanning QR
 */
async function checkInTicket(req, res, next) {
  try {
    const { booking_code, settle_remaining = false, settlement_method = 'cash' } = req.body;
    if (!booking_code) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Kode booking wajib dimasukkan.'
      });
    }

    const booking = await Booking.findOne({
      where: { booking_code: booking_code.trim().toUpperCase() },
      include: [
        { model: Field, as: 'field', attributes: ['id', 'name'] },
        {
          model: BookingMember,
          as: 'members',
          include: [{
            model: User,
            as: 'user',
            attributes: ['id', 'full_name', 'email', 'category', 'identity_number', 'identity_card_path', 'identity_status']
          }]
        }
      ]
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Data reservasi tidak ditemukan.'
      });
    }

    if (booking.payment_status === 'expired_cancelled' || booking.payment_status === 'pending_hold') {
      return res.status(400).json({
        success: false,
        code: 'INVALID_STATUS',
        message: 'Reservasi belum terkonfirmasi DP/Lunas atau sudah dibatalkan.'
      });
    }

    const todayStr = getTodayWIB();
    const bookingDateStr = String(booking.booking_date);
    const isToday = bookingDateStr === todayStr;
    const isFuture = bookingDateStr > todayStr;
    const isPast = bookingDateStr < todayStr;

    if (!settle_remaining && booking.payment_status === 'dp_paid_50') {
      return res.status(400).json({
        success: false,
        code: 'PAYMENT_INCOMPLETE',
        message: 'Pesanan masih berstatus DP 50%. Lunasi sisa pembayaran terlebih dahulu sebelum check-in.'
      });
    }

    if (!settle_remaining && !isToday) {
      return res.status(400).json({
        success: false,
        code: isFuture ? 'WRONG_DATE' : 'PAST_BOOKING',
        message: isFuture
          ? `Jadwal bermain tiket ini bukan hari ini (${bookingDateStr}). Check-in masuk lapangan hanya dilakukan pada hari pertandingan.`
          : `Jadwal bermain tiket ini sudah berlalu (${bookingDateStr}).`
      });
    }

    // Process onsite settlement if DP 50% -> Lunas 100%
    let didSettle = false;
    if (settle_remaining && booking.payment_status === 'dp_paid_50') {
      booking.payment_status = 'fully_paid';
      booking.paid_amount = booking.total_price;
      booking.settlement_method = ['cash', 'qris'].includes(settlement_method) ? settlement_method : 'cash';
      booking.settled_by = req.user.id;
      booking.settled_at = new Date();
      didSettle = true;

      await BookingSlot.update(
        { status: 'fully_paid' },
        { where: { booking_id: booking.id, is_active: true } }
      );
    }

    // Only check in on the actual match day (early settlement H-1 keeps is_checked_in = false until match day)
    let didCheckIn = false;
    if (isToday && !booking.is_checked_in) {
      booking.is_checked_in = true;
      booking.checked_in_at = new Date();
      booking.checked_in_by = req.user.full_name || req.user.email || 'Admin';
      didCheckIn = true;
    }
    await booking.save();

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: didSettle ? 'PELUNASAN_LAPANGAN' : 'CHECK_IN_LAPANGAN',
      entityType: 'booking',
      entityId: booking.id,
      detail: {
        booking_code: booking.booking_code,
        customer_name: booking.customer_name,
        settled: didSettle,
        checked_in: didCheckIn,
        settlement_method: booking.settlement_method || null
      },
      req
    });

    const totalPrice = Number(booking.total_price);
    const paidAmount = Number(booking.paid_amount);

    const responseMsg = didSettle
      ? (didCheckIn
          ? `Pelunasan 100% & Check-in untuk ${booking.booking_code} berhasil diverifikasi! Struk Lunas siap dikirim ke WA.`
          : `Pelunasan 100% untuk ${booking.booking_code} berhasil diverifikasi! Check-in masuk lapangan dilakukan pada hari bermain (${bookingDateStr}).`)
      : `Check-in reservasi ${booking.booking_code} berhasil diverifikasi!`;

    return res.status(200).json({
      success: true,
      message: responseMsg,
      data: {
        id: booking.id,
        booking_code: booking.booking_code,
        customer_name: booking.customer_name,
        whatsapp: booking.whatsapp,
        field_name: booking.field?.name || 'Lapangan Mini Soccer Polinela',
        booking_date: booking.booking_date,
        start_hour: booking.start_hour,
        end_hour: booking.end_hour,
        hours_count: booking.hours_count,
        tariff_tier: booking.tariff_tier,
        total_price: totalPrice,
        paid_amount: paidAmount,
        remaining_balance: Math.max(0, totalPrice - paidAmount),
        payment_status: booking.payment_status,
        settlement_method: booking.settlement_method || null,
        settled_at: booking.settled_at || null,
        is_checked_in: Boolean(booking.is_checked_in),
        checked_in_at: booking.checked_in_at,
        checked_in_by: booking.checked_in_by,
        is_today: isToday,
        is_future: isFuture,
        is_past: isPast,
        can_check_in: !booking.is_checked_in && isToday && booking.payment_status === 'fully_paid',
        can_settle: booking.payment_status === 'dp_paid_50',
        members: Array.isArray(booking.members)
          ? booking.members.map((m) => ({
              id: m.id,
              role_in_team: m.role_in_team,
              user_id: m.user_id || null,
              full_name: m.member_name || m.user?.full_name || '-',
              email: m.user?.email || null,
              category: m.user?.category || booking.tariff_tier || '-',
              identity_number: m.identity_number || m.user?.identity_number || '-',
              identity_card_path: m.user?.identity_card_path || null,
              identity_status: m.user?.identity_status || 'verified'
            }))
          : []
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/bookings/:id/reschedule
 * Reschedules an active booking to a new date and/or hour range safely inside a transaction
 */
async function rescheduleBooking(req, res, next) {
  const transaction = await sequelize.transaction();
  try {
    const { booking_date, start_hour, end_hour, reason = 'Permintaan geser jadwal' } = req.body || {};

    const booking = await Booking.findByPk(req.params.id, { transaction });
    if (!booking) {
      await transaction.rollback();
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Booking tidak ditemukan.' });
    }

    if (booking.payment_status === 'expired_cancelled') {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'INVALID_STATUS',
        message: 'Booking yang sudah dibatalkan tidak dapat digeser jadwalnya.'
      });
    }

    if (booking.is_checked_in) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'ALREADY_CHECKED_IN',
        message: 'Tiket yang sudah check-in tidak dapat digeser jadwalnya.'
      });
    }

    const targetDate = String(booking_date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Format tanggal baru tidak valid (YYYY-MM-DD).'
      });
    }

    const todayStr = getTodayWIB();
    const currentHour = getCurrentHourWIB();
    if (targetDate < todayStr) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Tidak dapat menggeser jadwal ke tanggal yang sudah lewat.'
      });
    }

    const s = parseInt(start_hour, 10);
    const defaultDuration = parseInt(booking.hours_count, 10) || Math.max(1, (booking.end_hour - booking.start_hour) || 1);
    const e = end_hour !== undefined && end_hour !== null && end_hour !== ''
      ? parseInt(end_hour, 10)
      : s + defaultDuration;

    if (Number.isNaN(s) || Number.isNaN(e) || e <= s) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Jam mulai dan jam selesai tidak valid.'
      });
    }

    const hours = [];
    for (let h = s; h < e; h++) hours.push(h);

    if (hours.length < 1 || hours.length > 3) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Durasi jadwal harus antara 1 hingga 3 jam berurutan.'
      });
    }

    if (targetDate === todayStr && hours.some((h) => h < currentHour)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Jam baru yang dipilih sudah lewat waktu operasional hari ini.'
      });
    }

    const field = await Field.findByPk(booking.field_id, { transaction });
    const openHour = parseInt(field?.day_start_hour, 10) || 6;
    const closeHour = parseInt(field?.close_hour, 10) || 24;
    for (const h of hours) {
      if (h < openHour || h >= closeHour) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: `Jam ${String(h).padStart(2, '0')}:00 di luar jam operasional (${String(openHour).padStart(2, '0')}:00–${String(closeHour).padStart(2, '0')}:00 WIB).`
        });
      }
    }

    // Check collisions against OTHER bookings (exclude this booking.id)
    const conflicts = await BookingSlot.findAll({
      where: {
        field_id: booking.field_id,
        booking_date: targetDate,
        hour: { [Op.in]: hours },
        is_active: true,
        booking_id: { [Op.ne]: booking.id }
      },
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    if (conflicts.length > 0) {
      await transaction.rollback();
      return res.status(409).json({
        success: false,
        code: 'SLOT_TAKEN',
        message: 'Jadwal baru bentrok dengan pesanan lain yang sudah aktif.'
      });
    }

    const blockedConflicts = await BlockedSlot.findAll({
      where: {
        field_id: booking.field_id,
        booking_date: targetDate,
        hour: { [Op.in]: hours }
      },
      transaction
    });

    if (blockedConflicts.length > 0) {
      await transaction.rollback();
      return res.status(409).json({
        success: false,
        code: 'SLOT_BLOCKED',
        message: 'Salah satu jam pada jadwal baru sedang diblokir / perawatan.'
      });
    }

    const oldSchedule = {
      booking_date: booking.booking_date,
      start_hour: booking.start_hour,
      end_hour: booking.end_hour,
      total_price: Number(booking.total_price || 0)
    };

    // Recalculate tariff for new hour range & duration (handles Siang <-> Malam & duration changes)
    const newQuote = calculateTariffQuote({
      field,
      hours,
      hoursCount: hours.length,
      paymentType: booking.payment_type || 'dp_50',
      tariffTier: booking.tariff_tier || 'umum'
    });
    const newTotal = Number(newQuote.total);
    const paidAmount = Number(booking.paid_amount || 0);
    let nextStatus = booking.payment_status;

    if (booking.payment_status === 'fully_paid' && paidAmount < newTotal) {
      // Price increased (e.g. shifted Siang -> Malam or added hours): remaining balance must be settled
      nextStatus = 'dp_paid_50';
      booking.settled_by = null;
      booking.settled_at = null;
    } else if (booking.payment_status === 'dp_paid_50' && paidAmount >= newTotal && newTotal > 0) {
      // Price decreased and existing paid amount now covers 100% of new total
      nextStatus = 'fully_paid';
      booking.settled_by = req.user.id;
      booking.settled_at = new Date();
    }

    // Clear any temporary lock timers on the new target slots
    await LockTimer.destroy({
      where: {
        field_id: booking.field_id,
        booking_date: targetDate,
        hour: { [Op.in]: hours }
      },
      transaction
    });

    // Release old slots cleanly before creating new slots (prevents self-collision on same date)
    await BookingSlot.destroy({
      where: { booking_id: booking.id },
      transaction
    });

    const newSlots = hours.map((h) => ({
      booking_id: booking.id,
      field_id: booking.field_id,
      booking_date: targetDate,
      hour: h,
      is_active: true,
      active_flag: 1,
      status: nextStatus
    }));

    await BookingSlot.bulkCreate(newSlots, { transaction });

    booking.booking_date = targetDate;
    booking.start_hour = s;
    booking.end_hour = e;
    booking.hours_count = hours.length;
    booking.price_per_hour = newQuote.price_per_hour;
    booking.total_price = newTotal;
    booking.payment_status = nextStatus;
    await booking.save({ transaction });

    await transaction.commit();

    const remainingBalance = Math.max(0, newTotal - paidAmount);
    const refundDue = Math.max(0, paidAmount - newTotal);

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'RESCHEDULE_BOOKING',
      entityType: 'booking',
      entityId: booking.id,
      detail: {
        code: booking.booking_code,
        old_schedule: oldSchedule,
        new_schedule: { booking_date: targetDate, start_hour: s, end_hour: e, total_price: newTotal },
        payment_status: nextStatus,
        remaining_balance: remainingBalance,
        refund_due: refundDue,
        reason: String(reason || '').trim()
      },
      req
    });

    let priceNote = '';
    if (newTotal !== oldSchedule.total_price) {
      if (remainingBalance > 0) {
        priceNote = ` Total biaya disesuaikan menjadi Rp ${newTotal.toLocaleString('id-ID')} (sisa bayar Rp ${remainingBalance.toLocaleString('id-ID')}).`;
      } else if (refundDue > 0) {
        priceNote = ` Total biaya turun menjadi Rp ${newTotal.toLocaleString('id-ID')} (kelebihan bayar Rp ${refundDue.toLocaleString('id-ID')}).`;
      } else {
        priceNote = ` Total biaya disesuaikan menjadi Rp ${newTotal.toLocaleString('id-ID')} (Lunas).`;
      }
    }

    return res.status(200).json({
      success: true,
      message: `Jadwal ${booking.booking_code} berhasil digeser ke ${targetDate} (${String(s).padStart(2, '0')}:00–${String(e).padStart(2, '0')}:00 WIB).${priceNote}`,
      data: {
        ...booking.toJSON(),
        price_summary: {
          old_total: oldSchedule.total_price,
          new_total: newTotal,
          paid_amount: paidAmount,
          remaining_balance: remainingBalance,
          refund_due: refundDue
        }
      }
    });
  } catch (err) {
    await transaction.rollback();
    next(err);
  }
}

module.exports = {
  getAdminSummary,
  getBookings,
  getBookingDetail,
  scanTicket,
  checkInTicket,
  confirmDp,
  confirmFullPayment,
  rejectProof,
  verifyIdentity,
  changeToUmum,
  rescheduleBooking,
  cancelBooking,
  manualBooking,
  getSchedule,
  blockSlot,
  unblockSlot,
  getUsers,
  verifyUserIdentity,
  resetUserPassword,
  getPrivateFile,
  getAdminNews,
  createNews,
  updateNews,
  deleteNews
};
