/**
 * AI Assistant & Governance Controller (Fitur 118-122, 124-128)
 */
const { EnterpriseRecord } = require('../models');
const aiService = require('../services/ai.service');

exports.chat = async (req, res, next) => {
  try {
    const question = String(req.body?.question || req.body?.prompt || '').trim();
    if (!question || question.length < 2) {
      return res.status(400).json({ success: false, message: 'Pertanyaan tidak boleh kosong.' });
    }
    const result = await aiService.askAssistant({ question, user: req.user || null });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

exports.textToSql = async (req, res, next) => {
  try {
    const question = String(req.body?.question || '').trim();
    const customSql = req.body?.sql ? String(req.body.sql).trim() : null;
    if (!question && !customSql) {
      return res.status(400).json({ success: false, message: 'Masukkan pertanyaan data atau kueri SELECT pada VIEW aman.' });
    }
    const result = await aiService.runTextToSql({ question, customSql, user: req.user });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

exports.getQuota = async (req, res, next) => {
  try {
    const quota = await aiService.checkAndGetAiQuota(req.user || null);
    res.json({ success: true, data: quota });
  } catch (err) {
    next(err);
  }
};

exports.getLogs = async (req, res, next) => {
  try {
    const logs = await EnterpriseRecord.findAll({
      where: { domain: 'ai_log' },
      order: [['created_at', 'DESC']],
      limit: Math.min(100, Number(req.query.limit) || 50)
    });
    const totalCostUsd = logs.reduce((acc, r) => acc + Number(r.numeric_metric || 0), 0);
    res.json({
      success: true,
      data: {
        count: logs.length,
        total_est_cost_usd: Number(totalCostUsd.toFixed(6)),
        logs
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.generateSummary = async (req, res, next) => {
  try {
    const periodMonth = req.body?.period || req.query?.period || null;
    const rec = await aiService.generateReportSummary({ periodMonth, user: req.user });
    res.json({ success: true, data: rec });
  } catch (err) {
    next(err);
  }
};

exports.listSummaries = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: { domain: 'ai_summary' },
      order: [['created_at', 'DESC']],
      limit: 20
    });
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

exports.submitSummaryFeedback = async (req, res, next) => {
  try {
    const rec = await EnterpriseRecord.findOne({ where: { id: req.params.id, domain: 'ai_summary' } });
    if (!rec) return res.status(404).json({ success: false, message: 'Ringkasan AI tidak ditemukan.' });
    const score = Number(req.body?.score || 0);
    if (score < 1 || score > 5) {
      return res.status(400).json({ success: false, message: 'Skor umpan balik harus antara 1 sampai 5.' });
    }
    rec.payload = {
      ...(rec.payload || {}),
      feedback_score: score,
      feedback_note: String(req.body?.note || '').trim().slice(0, 300),
      feedback_by: req.user.id,
      feedback_at: new Date().toISOString()
    };
    await rec.save();
    res.json({ success: true, message: 'Umpan balik ringkasan AI berhasil disimpan.', data: rec });
  } catch (err) {
    next(err);
  }
};

exports.createLabel = async (req, res, next) => {
  try {
    const text = String(req.body?.text || '').trim();
    if (!text) return res.status(400).json({ success: false, message: 'Teks ulasan/catatan wajib diisi.' });
    const rec = await aiService.autoLabelEntry({
      sourceType: req.body?.source_type || 'feedback',
      sourceId: req.body?.source_id || null,
      text,
      user: req.user
    });
    res.status(201).json({ success: true, data: rec });
  } catch (err) {
    next(err);
  }
};

exports.listLabels = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: { domain: 'ai_label' },
      order: [['created_at', 'DESC']],
      limit: 50
    });
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

exports.correctLabel = async (req, res, next) => {
  try {
    const rec = await EnterpriseRecord.findOne({ where: { id: req.params.id, domain: 'ai_label' } });
    if (!rec) return res.status(404).json({ success: false, message: 'Label AI tidak ditemukan.' });
    rec.status = 'corrected';
    rec.payload = {
      ...(rec.payload || {}),
      human_corrected: true,
      final_category: req.body?.category || rec.payload?.final_category,
      final_sentiment: req.body?.sentiment || rec.payload?.final_sentiment,
      corrected_by: req.user.id,
      corrected_at: new Date().toISOString()
    };
    await rec.save();
    res.json({ success: true, message: 'Koreksi label oleh pengelola disimpan.', data: rec });
  } catch (err) {
    next(err);
  }
};

exports.listApprovals = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: { domain: 'ai_approval' },
      order: [['created_at', 'DESC']],
      limit: 50
    });
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

exports.decideApproval = async (req, res, next) => {
  try {
    const rec = await EnterpriseRecord.findOne({ where: { id: req.params.id, domain: 'ai_approval' } });
    if (!rec) return res.status(404).json({ success: false, message: 'Antrean persetujuan AI tidak ditemukan.' });
    const decision = String(req.body?.decision || '').toLowerCase();
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ success: false, message: 'Keputusan harus approved atau rejected.' });
    }
    rec.status = decision;
    rec.payload = {
      ...(rec.payload || {}),
      decided_by: req.user.id,
      decided_at: new Date().toISOString(),
      decision_note: String(req.body?.note || '').trim().slice(0, 300)
    };
    await rec.save();
    res.json({ success: true, message: `Usulan aksi AI telah berstatus ${decision}.`, data: rec });
  } catch (err) {
    next(err);
  }
};

exports.runEvaluation = async (req, res, next) => {
  try {
    const report = await aiService.runAndStoreAiEvaluation(req.user);
    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
};

exports.listEvaluations = async (req, res, next) => {
  try {
    const rows = await EnterpriseRecord.findAll({
      where: { domain: 'ai_eval' },
      order: [['created_at', 'DESC']],
      limit: 10
    });
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};
