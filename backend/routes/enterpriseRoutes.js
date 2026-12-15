const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/enterpriseController');
const { requireAuth, requireRole } = require('../middlewares/authMiddleware');
const { requirePermission } = require('../middlewares/securityEnterprise');

// --- Publik / Cuaca & Pencarian FULLTEXT Berita ---
router.get('/weather', ctrl.getFieldWeather);
router.get('/news/fulltext', ctrl.fulltextSearchNews);
router.post('/oauth/google', ctrl.googleOAuthLogin);
router.post('/webhooks/payment-sim', ctrl.simulatePaymentWebhook);

// --- Pengguna Login (Sesi, Riwayat, 2FA, Google Link, Privasi, Notifikasi, Komentar) ---
router.get('/sessions', requireAuth, ctrl.getMySessions);
router.post('/sessions/revoke-all', requireAuth, ctrl.revokeAllSessions);
router.patch('/sessions/:id/trust', requireAuth, ctrl.toggleTrustDevice);
router.delete('/sessions/:id', requireAuth, ctrl.revokeSession);
router.get('/login-history', requireAuth, ctrl.getMyLoginHistory);
router.post('/2fa/toggle', requireAuth, ctrl.toggleTwoFactor);
router.get('/oauth/google/links', requireAuth, ctrl.getLinkedExternalIdentities);
router.post('/oauth/google/link', requireAuth, ctrl.linkGoogleAccount);
router.delete('/oauth/google/unlink', requireAuth, ctrl.unlinkGoogleAccount);

router.post('/privacy/consent', requireAuth, ctrl.savePrivacyConsent);
router.get('/privacy/export', requireAuth, ctrl.exportMyPersonalData);
router.post('/privacy/anonymize', requireAuth, ctrl.requestDataAnonymization);

router.get('/notifications', requireAuth, ctrl.getNotifications);
router.patch('/notifications/:id/read', requireAuth, ctrl.markNotificationRead);
router.post('/notifications/read-all', requireAuth, ctrl.markAllNotificationsRead);
router.patch('/notifications/prefs', requireAuth, ctrl.updateNotificationPrefs);
router.get('/my-activities', requireAuth, ctrl.getMyRecentActivities);

router.get('/bookings/:id/comments', requireAuth, ctrl.getBookingComments);
router.post('/bookings/:id/comments', requireAuth, ctrl.addBookingComment);

// --- Admin & Super Admin (Master Data, Ledger, Analitik SQL View/Pivot/Window, Audit) ---
router.get('/master/campus-units', requireAuth, requireRole('admin', 'superadmin'), ctrl.getCampusUnitsTree);
router.get('/master/trash', requireAuth, requireRole('admin', 'superadmin'), ctrl.getSoftDeletedRecords);
router.post('/master/restore', requireAuth, requireRole('admin', 'superadmin'), ctrl.restoreSoftDeleted);
router.get('/master/fields/:id/versions', requireAuth, requireRole('admin', 'superadmin'), ctrl.getFieldVersionHistory);
router.post('/master/fields/:id/versions', requireAuth, requireRole('admin', 'superadmin'), ctrl.snapshotOrRestoreFieldVersion);
router.post('/master/import-csv', requireAuth, requireRole('admin', 'superadmin'), ctrl.importMasterCsv);
router.get('/master/export', requireAuth, requireRole('admin', 'superadmin'), ctrl.exportMasterData);

router.get('/ledger', requireAuth, requireRole('admin', 'superadmin'), ctrl.getFinancialLedger);
router.get('/bookings/overdue', requireAuth, requireRole('admin', 'superadmin'), ctrl.getOverdueBookings);
router.post('/bookings/run-overdue-cursor', requireAuth, requireRole('admin', 'superadmin'), ctrl.runOverdueCursorBatch);
router.post('/bookings/:id/verify-sp', requireAuth, requireRole('admin', 'superadmin'), ctrl.verifyOrCancelViaStoredProc);

router.get('/reports/dashboard-view', requireAuth, requireRole('admin', 'superadmin'), ctrl.getViewDashboard);
router.get('/reports/comparison', requireAuth, requireRole('admin', 'superadmin'), ctrl.getPeriodComparison);
router.get('/reports/pivot', requireAuth, requireRole('admin', 'superadmin'), ctrl.getPivotReport);
router.get('/reports/window-trend', requireAuth, requireRole('admin', 'superadmin'), ctrl.getWindowFunctionTrend);
router.get('/reports/saved-filters', requireAuth, requireRole('admin', 'superadmin'), ctrl.getSavedFilters);
router.post('/reports/saved-filters', requireAuth, requireRole('admin', 'superadmin'), ctrl.saveReportFilter);
router.delete('/reports/saved-filters/:id', requireAuth, requireRole('admin', 'superadmin'), ctrl.deleteSavedFilter);

router.get('/audit/timeline/:entityType/:entityId', requireAuth, requireRole('admin', 'superadmin'), ctrl.getDocumentTimeline);

// --- Super Admin Eksklusif (RBAC Dinamis, Tutup Periode, Audit Hash Chain, Error/Alerts, API Key, Queues, Health) ---
router.get('/rbac', requireAuth, requirePermission('rbac.manage'), ctrl.getRbacOverview);
router.post('/rbac/entries', requireAuth, requirePermission('rbac.manage'), ctrl.createRbacEntry);
router.post('/rbac/approval-request', requireAuth, requireRole('admin', 'superadmin'), ctrl.requestRoleChange);
router.patch('/rbac/approval-request/:id', requireAuth, requirePermission('rbac.manage'), ctrl.decideRoleChange);

router.post('/period/close', requireAuth, requirePermission('period.close'), ctrl.closeAccountingPeriod);
router.post('/period/reopen', requireAuth, requirePermission('period.close'), ctrl.reopenAccountingPeriod);
router.post('/webhooks/sign-demo', requireAuth, requireRole('superadmin'), ctrl.signWebhookDemo);

router.get('/audit/verify-chain', requireAuth, requirePermission('audit.view'), ctrl.verifyAuditHashChain);
router.get('/audit/errors', requireAuth, requirePermission('audit.view'), ctrl.getErrorLogs);
router.get('/audit/security-alerts', requireAuth, requirePermission('audit.view'), ctrl.getSecurityAlerts);
router.get('/health/system', requireAuth, requireRole('admin', 'superadmin'), ctrl.getSystemHealth);

router.get('/api-keys', requireAuth, requireRole('superadmin'), ctrl.listApiKeys);
router.post('/api-keys', requireAuth, requireRole('superadmin'), ctrl.createApiKey);
router.delete('/api-keys/:id', requireAuth, requireRole('superadmin'), ctrl.revokeApiKey);

router.get('/queues', requireAuth, requireRole('superadmin'), ctrl.listQueues);
router.post('/queues', requireAuth, requireRole('superadmin'), ctrl.enqueueQueueItem);
router.post('/queues/process-now', requireAuth, requireRole('superadmin'), ctrl.processQueuesNow);

module.exports = router;
