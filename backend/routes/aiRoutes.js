const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const { requireAuth, optionalAuth, requireRole } = require('../middlewares/authMiddleware');

// Chat & Kuota (bisa diakses publik terbatas atau pengguna login)
router.post('/chat', optionalAuth, aiController.chat);
router.get('/quota', optionalAuth, aiController.getQuota);

// Read-Only Text-to-SQL (Admin & Super Admin)
router.post('/text-to-sql', requireAuth, requireRole('admin', 'superadmin'), aiController.textToSql);

// Ringkasan Otomatis & Umpan Balik
router.get('/summaries', requireAuth, requireRole('admin', 'superadmin'), aiController.listSummaries);
router.post('/summaries/generate', requireAuth, requireRole('admin', 'superadmin'), aiController.generateSummary);
router.post('/summaries/:id/feedback', requireAuth, requireRole('admin', 'superadmin'), aiController.submitSummaryFeedback);

// Penandaan Otomatis Sentimen/Kategori & Koreksi
router.get('/labels', requireAuth, requireRole('admin', 'superadmin'), aiController.listLabels);
router.post('/labels', requireAuth, aiController.createLabel);
router.patch('/labels/:id/correct', requireAuth, requireRole('admin', 'superadmin'), aiController.correctLabel);

// Human-in-the-Loop Approval Queue
router.get('/approvals', requireAuth, requireRole('admin', 'superadmin'), aiController.listApprovals);
router.patch('/approvals/:id/decide', requireAuth, requireRole('admin', 'superadmin'), aiController.decideApproval);

// Log & Biaya AI + Evaluasi 20 Pertanyaan
router.get('/logs', requireAuth, requireRole('admin', 'superadmin'), aiController.getLogs);
router.get('/evaluations', requireAuth, requireRole('admin', 'superadmin'), aiController.listEvaluations);
router.post('/evaluations/run', requireAuth, requireRole('admin', 'superadmin'), aiController.runEvaluation);

module.exports = router;
