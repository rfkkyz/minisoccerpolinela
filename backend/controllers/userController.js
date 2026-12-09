/**
 * User Controller - POLISOCCER
 * User dashboard endpoints (/api/me/*) restricted to logged-in users.
 */
const { Op } = require('sequelize');
const { Booking, BookingSlot, BookingMember, Field, News, User } = require('../models');
const { getSetting } = require('../services/settings.service');
const { logActivity } = require('../services/activity.service');

/**
 * GET /api/me/summary
 */
async function getSummary(req, res, next) {
  try {
    const userId = req.user.id;
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());

    // Include bookings where user is either the creator OR an invited Polinela teammate
    const memberRows = await BookingMember.findAll({
      where: { user_id: userId },
      attributes: ['booking_id']
    });
    const invitedBookingIds = memberRows.map((m) => m.booking_id);
    const ownerOrMemberWhere = invitedBookingIds.length > 0
      ? { [Op.or]: [{ user_id: userId }, { id: { [Op.in]: invitedBookingIds } }] }
      : { user_id: userId };

    const activeBookingsCount = await Booking.count({
      where: {
        ...ownerOrMemberWhere,
        payment_status: { [Op.in]: ['dp_paid_50', 'fully_paid'] },
        booking_date: { [Op.gte]: today }
      }
    });

    const pendingPaymentCount = await Booking.count({
      where: {
        ...ownerOrMemberWhere,
        payment_status: 'pending_hold'
      }
    });

    const totalBookingsCount = await Booking.count({
      where: ownerOrMemberWhere
    });

    const totalExpenditure = await Booking.sum('paid_amount', {
      where: {
        user_id: userId,
        payment_status: { [Op.in]: ['dp_paid_50', 'fully_paid'] }
      }
    }) || 0;

    // Nearest upcoming booking (own or invited)
    const nearestBooking = await Booking.findOne({
      where: {
        ...ownerOrMemberWhere,
        booking_date: { [Op.gte]: today },
        payment_status: { [Op.ne]: 'expired_cancelled' }
      },
      include: [{ model: Field, as: 'field', attributes: ['id', 'name'] }],
      order: [['booking_date', 'ASC'], ['start_hour', 'ASC']]
    });

    // Recent news
    const recentNews = await News.findAll({
      where: { is_published: true },
      order: [['created_at', 'DESC']],
      limit: 3
    });

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: req.user.id,
          full_name: req.user.full_name,
          category: req.user.category,
          identity_status: req.user.identity_status
        },
        stats: {
          active_bookings: activeBookingsCount,
          pending_payment: pendingPaymentCount,
          total_bookings: totalBookingsCount,
          total_expenditure: totalExpenditure
        },
        nearest_booking: nearestBooking,
        recent_news: recentNews
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/me/bookings
 */
async function getBookings(req, res, next) {
  try {
    const userId = req.user.id;
    const { status, from, to, q, page = 1, limit = 10 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
    const offset = (pageNum - 1) * limitNum;

    const memberRows = await BookingMember.findAll({
      where: { user_id: userId },
      attributes: ['booking_id']
    });
    const invitedBookingIds = memberRows.map((m) => m.booking_id);

    const conditions = [];
    if (invitedBookingIds.length > 0) {
      conditions.push({ [Op.or]: [{ user_id: userId }, { id: { [Op.in]: invitedBookingIds } }] });
    } else {
      conditions.push({ user_id: userId });
    }

    if (status && status !== 'all') {
      conditions.push({ payment_status: status });
    }
    if (from && to) {
      conditions.push({ booking_date: { [Op.between]: [from, to] } });
    } else if (from) {
      conditions.push({ booking_date: { [Op.gte]: from } });
    } else if (to) {
      conditions.push({ booking_date: { [Op.lte]: to } });
    }
    if (q) {
      conditions.push({
        [Op.or]: [
          { booking_code: { [Op.like]: `%${q.trim()}%` } },
          { customer_name: { [Op.like]: `%${q.trim()}%` } }
        ]
      });
    }

    const where = conditions.length === 1 ? conditions[0] : { [Op.and]: conditions };

    const { count, rows } = await Booking.findAndCountAll({
      where,
      include: [
        { model: Field, as: 'field', attributes: ['id', 'name', 'price_umum', 'price_mahasiswa', 'price_karyawan'] },
        {
          model: BookingMember,
          as: 'members',
          include: [{
            model: User,
            as: 'user',
            attributes: ['id', 'full_name', 'email', 'category', 'identity_number']
          }]
        }
      ],
      distinct: true,
      order: [['booking_date', 'DESC'], ['start_hour', 'DESC']],
      limit: limitNum,
      offset
    });

    const formattedRows = rows.map((r) => {
      const json = r.toJSON();
      return {
        ...json,
        is_invited_member: json.user_id !== userId
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        bookings: formattedRows,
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
 * GET /api/me/bookings/:id
 */
async function getBookingDetail(req, res, next) {
  try {
    const booking = await Booking.findOne({
      where: { id: req.params.id },
      include: [
        { model: Field, as: 'field' },
        { model: BookingSlot, as: 'slots' },
        { model: BookingMember, as: 'members' }
      ]
    });

    const isMember = booking && Array.isArray(booking.members)
      ? booking.members.some((m) => String(m.user_id) === String(req.user.id))
      : false;

    if (!booking || (String(booking.user_id) !== String(req.user.id) && !isMember)) {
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
 * PATCH /api/me/bookings/:id/cancel
 * Self-cancellation with strict policy enforcement
 */
async function cancelBooking(req, res, next) {
  try {
    const { reason = 'Dibatalkan oleh pemesan' } = req.body;
    const booking = await Booking.findOne({
      where: { id: req.params.id, user_id: req.user.id }
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Data booking tidak ditemukan.'
      });
    }

    if (booking.payment_status === 'expired_cancelled') {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Booking ini sudah dibatalkan sebelumnya.'
      });
    }

    if (booking.is_checked_in) {
      return res.status(400).json({
        success: false,
        code: 'ALREADY_CHECKED_IN',
        message: 'Tiket yang sudah check-in tidak dapat dibatalkan.'
      });
    }

    const matchDateTime = new Date(`${booking.booking_date}T${String(booking.start_hour).padStart(2, '0')}:00:00+07:00`);
    const diffHours = (matchDateTime.getTime() - Date.now()) / (1000 * 3600);

    if (diffHours <= 0) {
      return res.status(400).json({
        success: false,
        code: 'MATCH_STARTED',
        message: 'Jadwal pertandingan sudah dimulai atau telah berlalu sehingga tidak dapat dibatalkan.'
      });
    }

    // Cancellation Policy:
    // If pending_hold, can cancel immediately before match starts.
    // If dp_paid_50 or fully_paid, must be >= CANCEL_BEFORE_HOURS (24 hours) before match time.
    if (booking.payment_status !== 'pending_hold') {
      const cancelBeforeHours = parseInt(await getSetting('CANCEL_BEFORE_HOURS', 24), 10);

      if (diffHours < cancelBeforeHours) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          message: `Pembatalan mandiri hanya diizinkan maksimal ${cancelBeforeHours} jam sebelum jadwal pertandingan. Hubungi admin untuk bantuan.`
        });
      }
    }

    booking.payment_status = 'expired_cancelled';
    booking.cancel_reason = reason;
    booking.cancelled_by = req.user.id;
    booking.hold_expires_at = null;
    await booking.save();

    // Deactivate slots and set active_flag to NULL (frees the slot immediately)
    await BookingSlot.update(
      { is_active: false, active_flag: null, status: 'expired_cancelled' },
      { where: { booking_id: booking.id } }
    );

    await logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'PEMBATALAN',
      entityType: 'booking',
      entityId: booking.id,
      detail: { code: booking.booking_code, reason },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Booking berhasil dibatalkan dan jadwal telah dilepaskan.'
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/me/notifications
 */
async function getNotifications(req, res, next) {
  try {
    const user = req.user;
    const notifications = [];

    if (user.must_change_password) {
      notifications.push({
        id: 'notif_force_password',
        type: 'warning',
        title: 'Perbarui Kata Sandi Anda',
        message: 'Kata sandi Anda baru saja direset. Silakan segera ganti kata sandi di halaman Profil.'
      });
    }

    if (user.identity_status === 'verified') {
      notifications.push({
        id: 'notif_id_verified',
        type: 'success',
        title: 'Akun Terverifikasi',
        message: `Akun kategori ${user.category} Anda aktif dan siap digunakan untuk reservasi.`
      });
    }

    return res.status(200).json({
      success: true,
      data: notifications
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSummary,
  getBookings,
  getBookingDetail,
  cancelBooking,
  getNotifications
};

