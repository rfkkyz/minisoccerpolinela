const cron = require('node-cron');
const { Op } = require('sequelize');
const { sequelize, LockTimer, Booking, BookingSlot, ActivityLog, EmailVerification } = require('../models');

/**
 * Clean up expired lock_timers, expired pending_hold bookings, and stale OTP rows
 */
async function runCleanupJobs() {
  const now = new Date();
  let deletedLocks = 0;
  let expiredBookingsCount = 0;
  let deletedOtps = 0;

  // 1. Delete expired lock_timers (> 5 minutes)
  try {
    deletedLocks = await LockTimer.destroy({
      where: {
        expires_at: {
          [Op.lte]: now
        }
      }
    });
  } catch (err) {
    console.error('⚠️ [CRON] Error clearing expired lock_timers:', err.message);
  }

  // 2. Expire pending_hold bookings:
  //    a) Without uploaded proof after hold_expires_at (e.g. 30-60 mins)
  //    b) Safety cap: WITH uploaded proof if still unverified after 24 hours AND match date already passed
  try {
    const cutoff24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const todayWib = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(now);

    const expiredBookings = await Booking.findAll({
      where: {
        payment_status: 'pending_hold',
        [Op.or]: [
          {
            hold_expires_at: { [Op.lte]: now },
            [Op.or]: [
              { proof_of_payment: null },
              { proof_of_payment: '' }
            ]
          },
          {
            created_at: { [Op.lte]: cutoff24h },
            booking_date: { [Op.lt]: todayWib }
          }
        ]
      }
    });

    if (expiredBookings.length > 0) {
      for (const b of expiredBookings) {
        const transaction = await sequelize.transaction();
        try {
          b.payment_status = 'expired_cancelled';
          b.cancel_reason = b.proof_of_payment
            ? 'Kedaluwarsa otomatis (tidak diverifikasi melewati jadwal bermain)'
            : 'Kedaluwarsa otomatis';
          b.hold_expires_at = null;
          await b.save({ transaction });

          // Deactivate slots and set active_flag to NULL (frees the slot immediately)
          await BookingSlot.update(
            { is_active: false, active_flag: null, status: 'expired_cancelled' },
            { where: { booking_id: b.id }, transaction }
          );

          // Write system activity log
          await ActivityLog.create({
            actor_id: null,
            actor_role: 'system',
            action: 'KEDALUWARSA_OTOMATIS',
            entity_type: 'booking',
            entity_id: b.id,
            detail: {
              booking_code: b.booking_code,
              reason: b.cancel_reason,
              field_id: b.field_id,
              date: b.booking_date
            }
          }, { transaction });

          await transaction.commit();
          expiredBookingsCount++;
        } catch (e) {
          if (transaction && !transaction.finished) await transaction.rollback();
          console.error(`⚠️ [CRON] Gagal meng-expire booking ${b.booking_code}:`, e.message);
        }
      }
    }
  } catch (err) {
    console.error('⚠️ [CRON] Error expiring pending_hold bookings:', err.message);
  }

  // 3. Prune expired OTP records older than 24 hours so email_verifications never bloats
  try {
    const otpCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    deletedOtps = await EmailVerification.destroy({
      where: {
        expires_at: { [Op.lte]: otpCutoff }
      }
    });
  } catch (err) {
    console.error('⚠️ [CRON] Error pruning old email_verifications:', err.message);
  }

  if (deletedLocks > 0 || expiredBookingsCount > 0 || deletedOtps > 0) {
    console.log(`🧹 [CRON CLEANUP] Berhasil membersihkan ${deletedLocks} lock, ${expiredBookingsCount} booking kedaluwarsa, & ${deletedOtps} OTP lama.`);
  }

  return { deletedLocks, expiredBookingsCount, deletedOtps };
}

/**
 * Start cron job to auto-run every 1 minute
 */
function startLockCleanupCron() {
  const task = cron.schedule('* * * * *', async () => {
    await runCleanupJobs();
  });

  console.log('⏰ [CRON] Job auto-cleanup expired locks & pending bookings aktif (interval: setiap 1 menit).');
  return task;
}

module.exports = {
  runCleanupJobs,
  startLockCleanupCron
};
