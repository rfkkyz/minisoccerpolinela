const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const superadminController = require('../controllers/superadminController');
const publicController = require('../controllers/publicController');
const { requireAuth, requireRole, requireExactRole } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');
const { magicBytesGuard } = upload;

// All admin routes require authenticated admin or superadmin
router.use(requireAuth);
router.use(requireRole('admin', 'superadmin'));

router.get('/summary', adminController.getAdminSummary);
router.get('/stats', adminController.getAdminSummary); // Alias
router.get('/bookings', adminController.getBookings);
// Operasional reservasi, scan QR, check-in, walk-in, dan jadwal khusus Admin (Super Admin dilarang)
router.get('/bookings/scan/:code', requireExactRole('admin'), adminController.scanTicket);
router.get('/bookings/scan', requireExactRole('admin'), adminController.scanTicket);
router.post('/bookings/check-in', requireExactRole('admin'), adminController.checkInTicket);
router.get('/bookings/:id', adminController.getBookingDetail);

router.patch('/bookings/:id/confirm-dp', requireExactRole('admin'), adminController.confirmDp);
router.patch('/bookings/:id/confirm-payment', requireExactRole('admin'), adminController.confirmFullPayment);
router.patch('/bookings/:id/reject-proof', requireExactRole('admin'), adminController.rejectProof);
router.patch('/bookings/:id/verify-identity', requireExactRole('admin'), adminController.verifyIdentity);
router.patch('/bookings/:id/change-to-umum', requireExactRole('admin'), adminController.changeToUmum);
router.patch('/bookings/:id/reschedule', requireExactRole('admin'), adminController.rescheduleBooking);
router.patch('/bookings/:id/cancel', requireExactRole('admin'), adminController.cancelBooking);
router.post('/bookings/manual', requireExactRole('admin'), adminController.manualBooking);

router.get('/schedule', adminController.getSchedule);
router.get('/availability', (req, res, next) => {
  req.allowCurrentHour = true;
  return publicController.getAvailability(req, res, next);
});
router.post('/blocked-slots', requireExactRole('admin'), adminController.blockSlot);
router.delete('/blocked-slots/:id', requireExactRole('admin'), adminController.unblockSlot);

router.get('/users', adminController.getUsers);
router.patch('/users/:id/identity', adminController.verifyUserIdentity);
router.post('/users/:id/reset-password', adminController.resetUserPassword);

// Secure private file streaming
router.get('/files/:type/:filename', adminController.getPrivateFile);

// Pengaturan Tarif, Nama Lapangan, No WA, Jam & Diskon: Admin hanya lihat (GET), ubah khusus Super Admin!
router.get('/fields', publicController.getFields);
router.patch('/fields/:id', requireExactRole('superadmin'), superadminController.updateFieldTariff);
router.post('/fields/:id/qris', requireExactRole('superadmin'), upload.single('qris_image'), magicBytesGuard, superadminController.uploadFieldQris);

// News CRUD
router.get('/news', adminController.getAdminNews);
router.post('/news', upload.array('photos', 10), magicBytesGuard, adminController.createNews);
router.put('/news/:id', upload.single('photo'), magicBytesGuard, adminController.updateNews);
router.delete('/news/:id', adminController.deleteNews);

module.exports = router;
