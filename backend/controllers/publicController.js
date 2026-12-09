/**
 * Public Controller - POLISOCCER
 * Public endpoints: fields, hourly slot availability, monthly calendar availability, system summary, and news.
 */
const { Op } = require('sequelize');
const { Field, BookingSlot, LockTimer, BlockedSlot, News, GalleryImage } = require('../models');
const { getSetting } = require('../services/settings.service');
const { applyFieldDiscount } = require('../services/pricing.service');

/**
 * GET /api/fields
 */
async function getFields(req, res, next) {
  try {
    const fields = await Field.findAll({
      order: [['id', 'ASC']]
    });
    const [settingWa, merchantName, merchantNmid, bankName, maintenanceMode] = await Promise.all([
      getSetting('ADMIN_WHATSAPP', '6285832303702'),
      getSetting('BANK_ACCOUNT_NAME', 'BPU POLITEKNIK NEGERI LAMPUNG'),
      getSetting('BANK_ACCOUNT_NO', 'ID1020240987123'),
      getSetting('BANK_NAME', 'QRIS RESMI POLINELA'),
      getSetting('MAINTENANCE_MODE', '0')
    ]);
    const formatted = fields.map(f => {
      const pUmum = Math.round(parseFloat(f.price_umum) || 150000);
      const pMhs = Math.round(parseFloat(f.price_mahasiswa) || 100000);
      const pKar = Math.round(parseFloat(f.price_karyawan) || 120000);

      const pUmumMalam = Math.round(parseFloat(f.price_umum_malam) || 200000);
      const pMhsMalam = Math.round(parseFloat(f.price_mahasiswa_malam) || 135000);
      const pKarMalam = Math.round(parseFloat(f.price_karyawan_malam) || 160000);

      return {
        id: f.id,
        name: f.name || f.nama,
        status: f.status,
        day_start_hour: parseInt(f.day_start_hour, 10) || 6,
        night_start_hour: parseInt(f.night_start_hour, 10) || 15,
        close_hour: parseInt(f.close_hour, 10) || 24,
        qris_image_path: f.qris_image_path || null,
        admin_whatsapp: f.admin_whatsapp || settingWa || '6285832303702',
        merchant_name: merchantName || 'POLISOCCER POLINELA',
        merchant_nmid: merchantNmid || 'ID1020240987123',
        bank_name: bankName || 'QRIS RESMI POLINELA',
        maintenance_mode: String(maintenanceMode) === '1',
        discount_active: Boolean(f.discount_active),
        discount_percent: parseInt(f.discount_percent, 10) || 0,
        discount_amount: Math.round(parseFloat(f.discount_amount) || 0),
        discount_label: f.discount_label || '',
        prices: {
          umum: pUmum,
          mahasiswa: pMhs,
          karyawan: pKar
        },
        prices_malam: {
          umum: pUmumMalam,
          mahasiswa: pMhsMalam,
          karyawan: pKarMalam
        },
        final_prices: {
          umum: applyFieldDiscount(pUmum, f).final_price,
          mahasiswa: applyFieldDiscount(pMhs, f).final_price,
          karyawan: applyFieldDiscount(pKar, f).final_price
        },
        final_prices_malam: {
          umum: applyFieldDiscount(pUmumMalam, f).final_price,
          mahasiswa: applyFieldDiscount(pMhsMalam, f).final_price,
          karyawan: applyFieldDiscount(pKarMalam, f).final_price
        },
        price_umum: pUmum,
        price_mahasiswa: pMhs,
        price_karyawan: pKar,
        price_umum_malam: pUmumMalam,
        price_mahasiswa_malam: pMhsMalam,
        price_karyawan_malam: pKarMalam,
        jenis_rumput: f.jenis_rumput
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

/**
 * GET /api/availability?field_id=&date=
 * Zero PII. Returns hourly status: available | locked | booked | blocked | past
 */
async function getAvailability(req, res, next) {
  try {
    const { field_id = 1, date } = req.query;
    if (!date) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Parameter tanggal (date) wajib diisi (format: YYYY-MM-DD).'
      });
    }

    const fieldId = parseInt(field_id, 10);
    const dateStr = String(date).trim();
    const fieldRecord = await Field.findByPk(fieldId);
    const openHour = fieldRecord?.day_start_hour
      ? parseInt(fieldRecord.day_start_hour, 10)
      : parseInt(await getSetting('OPEN_HOUR', 6), 10);
    const closeHour = fieldRecord?.close_hour
      ? parseInt(fieldRecord.close_hour, 10)
      : parseInt(await getSetting('CLOSE_HOUR', 24), 10);

    // 1. Fetch active booked slots
    const bookedSlots = await BookingSlot.findAll({
      where: {
        field_id: fieldId,
        booking_date: dateStr,
        is_active: true
      },
      attributes: ['hour', 'status']
    });
    const bookedHours = new Map();
    bookedSlots.forEach(s => bookedHours.set(s.hour, s.status));

    // 2. Fetch blocked slots
    const blockedSlots = await BlockedSlot.findAll({
      where: {
        field_id: fieldId,
        booking_date: dateStr
      },
      attributes: ['hour']
    });
    const blockedHours = new Set(blockedSlots.map(s => s.hour));

    // 3. Fetch active lock timers
    const now = new Date();
    const lockTimers = await LockTimer.findAll({
      where: {
        field_id: fieldId,
        booking_date: dateStr,
        expires_at: { [Op.gt]: now }
      },
      attributes: ['hour']
    });
    const lockedHours = new Set(lockTimers.map(s => s.hour));

    // Determine current local date & hour in Asia/Jakarta (WIB) for accurate past slot detection
    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
    const currentHour = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: 'numeric', hour12: false }).format(now), 10);
    // Admin walk-in route sets req.allowCurrentHour = true so teams arriving mid-hour (e.g. 19:05) can play the 19:00-20:00 slot
    const allowOngoing = Boolean(req.allowCurrentHour);

    const slots = [];
    for (let h = openHour; h < closeHour; h++) {
      let status = 'available';
      const isOngoing = dateStr === todayStr && h === currentHour;
      const isPastSlot = dateStr < todayStr || (dateStr === todayStr && (allowOngoing ? h < currentHour : h <= currentHour));

      if (isPastSlot) {
        status = 'past';
      } else if (blockedHours.has(h)) {
        status = 'blocked';
      } else if (bookedHours.has(h)) {
        status = 'booked';
      } else if (lockedHours.has(h)) {
        status = 'locked';
      }

      slots.push({
        hour: h,
        time_label: `${String(h).padStart(2, '0')}:00 - ${String(h + 1).padStart(2, '0')}:00 WIB`,
        status,
        is_ongoing: isOngoing
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        field_id: fieldId,
        date: dateStr,
        slots
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/availability/month?field_id=&month=YYYY-MM
 * Monthly availability overview with color levels (green/yellow/red/gray)
 */
async function getMonthAvailability(req, res, next) {
  try {
    const { field_id = 1, month } = req.query;
    const now = new Date();
    const todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);

    const targetMonth = month || todayStr.slice(0, 7);
    const fieldId = parseInt(field_id, 10);

    const fieldRecord = await Field.findByPk(fieldId);
    const openHour = fieldRecord?.day_start_hour
      ? parseInt(fieldRecord.day_start_hour, 10)
      : parseInt(await getSetting('OPEN_HOUR', 6), 10);
    const closeHour = fieldRecord?.close_hour
      ? parseInt(fieldRecord.close_hour, 10)
      : parseInt(await getSetting('CLOSE_HOUR', 24), 10);
    const totalDailyHours = Math.max(1, closeHour - openHour);

    const startDate = `${targetMonth}-01`;
    const [year, m] = targetMonth.split('-').map(Number);
    const daysInMonth = new Date(year, m, 0).getDate();
    const endDate = `${targetMonth}-${String(daysInMonth).padStart(2, '0')}`;

    // Get all active bookings & blocked slots in this month
    const [booked, blocked] = await Promise.all([
      BookingSlot.findAll({
        where: {
          field_id: fieldId,
          booking_date: { [Op.between]: [startDate, endDate] },
          is_active: true
        },
        attributes: ['booking_date', 'hour'],
        order: [['booking_date', 'ASC'], ['hour', 'ASC']]
      }),
      BlockedSlot.findAll({
        where: {
          field_id: fieldId,
          booking_date: { [Op.between]: [startDate, endDate] }
        },
        attributes: ['booking_date', 'hour'],
        order: [['booking_date', 'ASC'], ['hour', 'ASC']]
      })
    ]);

    const currentHour = parseInt(
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: 'numeric', hour12: false }).format(now),
      10
    );

    // Helper: merge consecutive hours [16, 17, 19] -> ['16:00–18:00', '19:00–20:00']
    const mergeRanges = (hoursArr) => {
      if (!hoursArr || hoursArr.length === 0) return [];
      const sorted = [...new Set(hoursArr)].sort((a, b) => a - b);
      const ranges = [];
      let start = sorted[0];
      let prev = sorted[0];
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] === prev + 1) {
          prev = sorted[i];
        } else {
          ranges.push(`${String(start).padStart(2, '0')}:00–${String(prev + 1).padStart(2, '0')}:00`);
          start = sorted[i];
          prev = sorted[i];
        }
      }
      ranges.push(`${String(start).padStart(2, '0')}:00–${String(prev + 1).padStart(2, '0')}:00`);
      return ranges;
    };

    // Group booked & blocked hours by date
    const bookedHoursByDate = {};
    for (const b of booked) {
      const d = b.booking_date;
      if (!bookedHoursByDate[d]) bookedHoursByDate[d] = [];
      bookedHoursByDate[d].push(Number(b.hour));
    }

    const blockedHoursByDate = {};
    for (const bl of blocked) {
      const d = bl.booking_date;
      if (!blockedHoursByDate[d]) blockedHoursByDate[d] = [];
      blockedHoursByDate[d].push(Number(bl.hour));
    }

    const days = [];
    const booked_summary = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dStr = `${targetMonth}-${String(day).padStart(2, '0')}`;
      const hoursList = bookedHoursByDate[dStr] || [];
      const blockedList = blockedHoursByDate[dStr] || [];
      const bookedCount = hoursList.length;
      const blockedCount = blockedList.length;
      const bookedRanges = mergeRanges(hoursList);

      // Compute truly available operational hours (excluding booked, blocked, and today's passed hours)
      const unavailableSet = new Set();
      for (const h of hoursList) {
        if (h >= openHour && h < closeHour) unavailableSet.add(h);
      }
      for (const h of blockedList) {
        if (h >= openHour && h < closeHour) unavailableSet.add(h);
      }
      if (dStr === todayStr) {
        for (let h = openHour; h < closeHour; h++) {
          if (h <= currentHour) unavailableSet.add(h);
        }
      }
      const availableCount = dStr < todayStr ? 0 : Math.max(0, totalDailyHours - unavailableSet.size);

      let level = 'green';
      if (dStr < todayStr) {
        level = 'gray'; // Past date
      } else if (availableCount === 0) {
        level = 'red'; // Fully booked, fully blocked, or operational hours passed today
      } else if (bookedCount > 0 || blockedCount > 0) {
        level = 'yellow'; // Partially booked or partially blocked
      }

      days.push({
        date: dStr,
        day,
        total_slots: totalDailyHours,
        booked_slots: bookedCount,
        blocked_slots: blockedCount,
        available_slots: availableCount,
        booked_hours: hoursList,
        booked_ranges: bookedRanges,
        level
      });

      if (bookedCount > 0 && dStr >= todayStr) {
        booked_summary.push({
          date: dStr,
          booked_slots: bookedCount,
          booked_ranges: bookedRanges
        });
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        field_id: fieldId,
        month: targetMonth,
        days,
        booked_summary
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/public/summary
 * Real-time landing hero stats
 */
async function getPublicSummary(req, res, next) {
  try {
    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    const fields = await Field.findAll({ where: { status: 'active' } });
    const primaryField = fields[0];
    const openHour = primaryField?.day_start_hour
      ? parseInt(primaryField.day_start_hour, 10)
      : parseInt(await getSetting('OPEN_HOUR', 6), 10);
    const closeHour = primaryField?.close_hour
      ? parseInt(primaryField.close_hour, 10)
      : parseInt(await getSetting('CLOSE_HOUR', 24), 10);
    const totalDailyHours = Math.max(1, closeHour - openHour) * (fields.length || 1);

    const activeBookingsCount = await BookingSlot.count({
      where: {
        booking_date: todayStr,
        is_active: true
      }
    });

    return res.status(200).json({
      success: true,
      data: {
        today: todayStr,
        open_hour: `${openHour}:00 WIB`,
        close_hour: `${closeHour}:00 WIB`,
        total_fields: fields.length,
        free_slots_today: Math.max(0, totalDailyHours - activeBookingsCount),
        field_status: fields.length > 0 ? 'Normal / Beroperasi' : 'Perawatan'
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/news
 */
async function getNews(req, res, next) {
  try {
    const { type, page = 1, limit = 6 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(20, Math.max(1, parseInt(limit, 10) || 6));
    const offset = (pageNum - 1) * limitNum;

    const where = { is_published: true };
    if (type && type !== 'all') {
      where.type = type;
    }

    const { count, rows } = await News.findAndCountAll({
      where,
      order: [['created_at', 'DESC']],
      limit: limitNum,
      offset,
      include: [{ model: GalleryImage, as: 'images', required: false }]
    });

    return res.status(200).json({
      success: true,
      data: {
        news: rows,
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
 * GET /api/news/:id
 */
async function getNewsDetail(req, res, next) {
  try {
    const news = await News.findOne({
      where: { id: req.params.id, is_published: true },
      include: [{ model: GalleryImage, as: 'images', required: false }]
    });

    if (!news) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Artikel atau berita tidak ditemukan.'
      });
    }

    return res.status(200).json({
      success: true,
      data: news
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getFields,
  getAvailability,
  getMonthAvailability,
  getPublicSummary,
  getNews,
  getNewsDetail
};

