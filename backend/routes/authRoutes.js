const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { requireAuth } = require('../middlewares/authMiddleware');
const { issueCsrfToken } = require('../middlewares/securityEnterprise');
const { loginLimiter, registerLimiter, otpLimiter } = require('../middlewares/rateLimiter');
const upload = require('../middlewares/uploadMiddleware');
const { magicBytesGuard } = upload;

router.get('/csrf-token', (req, res) => {
  const token = issueCsrfToken(req, res);
  res.json({ success: true, csrf_token: token });
});

router.post('/send-register-otp', otpLimiter, authController.sendRegisterOtp);
router.post('/verify-register-otp', loginLimiter, authController.verifyRegisterOtp);
router.post('/register', registerLimiter, upload.single('identity_card'), magicBytesGuard, authController.register);
router.post('/login', loginLimiter, authController.login);
router.post('/logout', authController.logout);
router.post('/forgot-password', otpLimiter, authController.forgotPassword);
router.post('/forgot-password/verify-otp', loginLimiter, authController.verifyForgotPasswordOtp);
router.post('/reset-password', loginLimiter, authController.resetPassword);
router.get('/me', requireAuth, authController.me);
router.patch('/profile', requireAuth, authController.updateProfile);
router.patch('/password', requireAuth, authController.changePassword);

module.exports = router;
