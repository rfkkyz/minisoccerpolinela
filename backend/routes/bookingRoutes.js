const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { lockLimiter, reserveLimiter, uploadPaymentLimiter, statusLimiter } = require('../middlewares/rateLimiter');
const { requireAuth, optionalAuth } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');
const { magicBytesGuard } = upload;

router.get('/search-civitas', requireAuth, bookingController.searchCivitas);
router.post('/lock', lockLimiter, optionalAuth, bookingController.lockSlot);
router.post('/lock/extend', lockLimiter, optionalAuth, bookingController.extendLock);
router.post('/lock/release', optionalAuth, bookingController.releaseLock);
router.post('/quote', bookingController.getQuote);
router.post('/reserve', reserveLimiter, optionalAuth, upload.fields([
  { name: 'identity_card', maxCount: 1 },
  { name: 'proof_of_payment', maxCount: 1 }
]), magicBytesGuard, bookingController.reserve);
router.post('/upload-payment', uploadPaymentLimiter, optionalAuth, upload.single('proof_of_payment'), magicBytesGuard, bookingController.uploadPayment);
router.post('/upload-dp', uploadPaymentLimiter, optionalAuth, upload.single('proof_of_payment'), magicBytesGuard, bookingController.uploadPayment);
router.get('/status', statusLimiter, bookingController.checkStatus);

module.exports = router;
