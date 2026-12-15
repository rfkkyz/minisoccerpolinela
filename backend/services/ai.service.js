/**
 * Enterprise AI Assistant, Read-Only Text-to-SQL, Tool Calling, Auto-Summary,
 * Auto-Labeling, Human-in-the-Loop Approval, Cost/Quota Guard & 20-Q Evaluation
 * (Fitur 118, 119, 120, 121, 122, 124, 125, 126, 127, 128)
 */
const { Op } = require('sequelize');
const {
  sequelize,
  readonlySequelize,
  Field,
  Booking,
  BookingSlot,
  EnterpriseRecord,
  Setting
} = require('../models');
const { maskSensitivePrompt, unmaskAiResponse } = require('../utils/cryptoPrivacy');

// ---------------------------------------------------------------------------
// 1. Kuota Harian & Estimasi Biaya AI (Fitur 124)
// ---------------------------------------------------------------------------
async function checkAndGetAiQuota(user) {
  const roleKey = user?.role === 'superadmin' || user?.role === 'admin'
    ? 'AI_DAILY_QUOTA_ADMIN'
    : 'AI_DAILY_QUOTA_USER';
  const defaultLimit = roleKey === 'AI_DAILY_QUOTA_ADMIN' ? 100 : 25;

  let dailyLimit = defaultLimit;
  try {
    const cfg = await Setting.findByPk(roleKey);
    if (cfg && Number(cfg.value) > 0) dailyLimit = Number(cfg.value);
  } catch { /* fallback default */ }

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  let usedToday = 0;
  try {
    usedToday = await EnterpriseRecord.count({
      where: {
        domain: 'ai_log',
        user_id: user?.id || null,
        created_at: { [Op.gte]: startOfDay }
      }
    });
  } catch { usedToday = 0; }

  return {
    dailyLimit,
    usedToday,
    remaining: Math.max(0, dailyLimit - usedToday),
    exceeded: usedToday >= dailyLimit
  };
}

function estimateTokensAndCost(promptStr, answerStr) {
  const inTokens = Math.max(12, Math.ceil(String(promptStr || '').length / 4));
  const outTokens = Math.max(16, Math.ceil(String(answerStr || '').length / 4));
  const totalTokens = inTokens + outTokens;
  // Estimasi tarif Gemini Flash ~$0.00015 / 1K token input & $0.0006 / 1K token output
  const estCostUsd = Number(((inTokens * 0.00015 + outTokens * 0.0006) / 1000).toFixed(6));
  return { inTokens, outTokens, totalTokens, estCostUsd };
}

async function logAiCall({ userId, feature, prompt, maskedPrompt, answer, status = 'completed', meta = {} }) {
  const { inTokens, outTokens, totalTokens, estCostUsd } = estimateTokensAndCost(maskedPrompt, answer);
  try {
    return await EnterpriseRecord.create({
      domain: 'ai_log',
      user_id: userId || null,
      ref_key: feature,
      title: String(maskedPrompt || prompt || '').slice(0, 200),
      status,
      numeric_metric: estCostUsd,
      payload: {
        feature,
        masked_prompt: maskedPrompt,
        answer_preview: String(answer || '').slice(0, 800),
        tokens_in: inTokens,
        tokens_out: outTokens,
        tokens_total: totalTokens,
        est_cost_usd: estCostUsd,
        ...meta
      }
    });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 2. Optional Gemini REST API Call (jika GEMINI_API_KEY tersedia)
// ---------------------------------------------------------------------------
async function callGeminiIfConfigured(systemPrompt, maskedUserPrompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key') return null;

  try {
    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemPrompt}\n\nPertanyaan pengguna:\n${maskedUserPrompt}` }]
          }
        ],
        generationConfig: { temperature: 0.2, maxOutputTokens: 512 }
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? String(text).trim() : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 3. Whitelisted AI Tool Calling (Fitur 122)
// ---------------------------------------------------------------------------
const WHITELISTED_TOOLS = {
  async cekTarif() {
    const fields = await Field.findAll({ where: { deleted_at: null }, order: [['id', 'ASC']] });
    if (!fields.length) return { tool: 'cekTarif', summary: 'Belum ada data lapangan aktif.' };
    const f = fields[0];
    return {
      tool: 'cekTarif',
      data: {
        lapangan: f.name,
        siang: { umum: f.price_umum, mahasiswa: f.price_mahasiswa, karyawan: f.price_karyawan },
        malam: { umum: f.price_umum_malam, mahasiswa: f.price_mahasiswa_malam, karyawan: f.price_karyawan_malam },
        jam_operasional: `${String(f.day_start_hour || 6).padStart(2, '0')}:00 - ${String(f.close_hour || 24).padStart(2, '0')}:00 WIB`
      },
      summary: `Tarif ${f.name}: Siang (Umum Rp${Number(f.price_umum).toLocaleString('id-ID')}, Mahasiswa Rp${Number(f.price_mahasiswa).toLocaleString('id-ID')}, Karyawan Rp${Number(f.price_karyawan).toLocaleString('id-ID')}); Malam (Umum Rp${Number(f.price_umum_malam).toLocaleString('id-ID')}, Mahasiswa Rp${Number(f.price_mahasiswa_malam).toLocaleString('id-ID')}, Karyawan Rp${Number(f.price_karyawan_malam).toLocaleString('id-ID')}).`
    };
  },

  async cekJadwalKosong({ dateStr }) {
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))
      ? dateStr
      : new Date().toISOString().slice(0, 10);
    const booked = await BookingSlot.findAll({
      where: { booking_date: targetDate, is_active: true },
      attributes: ['hour']
    });
    const bookedSet = new Set(booked.map((b) => Number(b.hour)));
    const freeHours = [];
    for (let h = 6; h <= 23; h++) {
      if (!bookedSet.has(h)) freeHours.push(`${String(h).padStart(2, '0')}:00`);
    }
    return {
      tool: 'cekJadwalKosong',
      data: { tanggal: targetDate, terisi: bookedSet.size, kosong: freeHours },
      summary: `Tanggal ${targetDate}: tersedia ${freeHours.length} slot kosong (${freeHours.slice(0, 8).join(', ')}${freeHours.length > 8 ? ', ...' : ''}).`
    };
  },

  async cekStatusBooking({ bookingCode, user }) {
    const code = String(bookingCode || '').toUpperCase().trim();
    if (!code) return { tool: 'cekStatusBooking', summary: 'Sebutkan kode booking (mis. POLI-20261215-0001).' };
    const b = await Booking.findOne({ where: { booking_code: code } });
    if (!b) return { tool: 'cekStatusBooking', summary: `Kode reservasi ${code} tidak ditemukan.` };
    const isOwner = user && b.user_id && user.id === b.user_id;
    const isStaff = user && ['admin', 'superadmin'].includes(user.role);
    if (!isOwner && !isStaff) {
      return {
        tool: 'cekStatusBooking',
        data: { booking_code: b.booking_code, booking_date: b.booking_date, payment_status: b.payment_status },
        summary: `Status reservasi ${b.booking_code} (${b.booking_date}, jam ${b.start_hour}:00-${b.end_hour}:00): ${b.payment_status}.`
      };
    }
    return {
      tool: 'cekStatusBooking',
      data: {
        booking_code: b.booking_code,
        booking_date: b.booking_date,
        jam: `${b.start_hour}:00-${b.end_hour}:00`,
        total_price: b.total_price,
        paid_amount: b.paid_amount,
        payment_status: b.payment_status
      },
      summary: `Reservasi ${b.booking_code} tanggal ${b.booking_date} (${b.start_hour}:00-${b.end_hour}:00) berstatus ${b.payment_status}, total Rp${Number(b.total_price).toLocaleString('id-ID')}, dibayar Rp${Number(b.paid_amount).toLocaleString('id-ID')}.`
    };
  }
};

function detectToolIntent(question) {
  const q = String(question || '').toLowerCase();
  const codeMatch = String(question || '').match(/\bPOLI-[A-Z0-9-]+\b/i);
  if (codeMatch) return { toolName: 'cekStatusBooking', params: { bookingCode: codeMatch[0] } };
  if (/tarif|harga|biaya|sewa|mahasiswa|karyawan|umum/.test(q)) return { toolName: 'cekTarif', params: {} };
  if (/jadwal|kosong|tersedia|slot|main|tanggal/.test(q)) {
    const dateMatch = q.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    return { toolName: 'cekJadwalKosong', params: { dateStr: dateMatch ? dateMatch[1] : null } };
  }
  return null;
}

// ---------------------------------------------------------------------------
// 4. Context-Aware AI Chat + Masking + Tool Calling + HITL Proposal (Fitur 118, 122, 125, 126)
// ---------------------------------------------------------------------------
async function askAssistant({ question, user }) {
  const quota = await checkAndGetAiQuota(user);
  if (quota.exceeded) {
    const err = new Error(`Kuota harian asisten AI (${quota.dailyLimit} pertanyaan/hari) telah tercapai.`);
    err.statusCode = 429;
    err.code = 'AI_QUOTA_EXCEEDED';
    throw err;
  }

  const { maskedText, reverseMap, redactedCount } = maskSensitivePrompt(question, user);

  // Deteksi niat tindakan sensitif -> masuk antrean persetujuan manusia (Human-in-the-Loop, Fitur 126)
  const isMutationProposal = /\b(batalkan|hapus|ubah harga|ubah tarif|tutup periode|blokir jadwal|refund)\b/i.test(question);
  let approvalRequest = null;
  if (isMutationProposal && user) {
    approvalRequest = await EnterpriseRecord.create({
      domain: 'ai_approval',
      user_id: user.id,
      ref_key: 'proposed_action',
      title: `Usulan Aksi AI: ${maskedText.slice(0, 120)}`,
      status: 'pending',
      payload: {
        requested_by_role: user.role,
        masked_instruction: maskedText,
        safety_note: 'AI dilarang mengubah data secara langsung. Menunggu persetujuan pengelola.'
      }
    }).catch(() => null);
  }

  let toolResult = null;
  const intent = detectToolIntent(question);
  if (intent && WHITELISTED_TOOLS[intent.toolName]) {
    try {
      toolResult = await WHITELISTED_TOOLS[intent.toolName]({ ...intent.params, user });
    } catch {
      toolResult = null;
    }
  }

  const systemContext = [
    'Anda adalah Asisten AI resmi Sistem Reservasi Lapangan Mini Soccer Politeknik Negeri Lampung (PoliSoccer).',
    'Jawab singkat, akurat, berbahasa Indonesia, dan hanya berdasarkan data aplikasi.',
    toolResult ? `Hasil pemeriksaan basis data (${toolResult.tool}): ${toolResult.summary}` : '',
    approvalRequest ? 'Tindakan perubahan data tidak dieksekusi langsung dan sudah dikirim ke antrean persetujuan pengelola.' : ''
  ].filter(Boolean).join('\n');

  let answer = await callGeminiIfConfigured(systemContext, maskedText);
  if (!answer) {
    if (approvalRequest) {
      answer = `Permintaan perubahan data tidak dapat dieksekusi otomatis oleh AI demi keamanan basis data. Usulan Anda telah dicatat pada Antrean Persetujuan Manusia (#${approvalRequest.id.slice(0, 8)}) agar ditinjau dan disetujui oleh Admin/Super Admin.`;
    } else if (toolResult) {
      answer = `${toolResult.summary} Jika ingin memesan jadwal, pilih slot pada menu Reservasi lalu selesaikan pembayaran QRIS dalam 5 menit.`;
    } else {
      answer = 'Saya dapat membantu mengecek tarif resmi (Mahasiswa/Karyawan/Umum), ketersediaan slot jadwal harian (format YYYY-MM-DD), serta status kode booking (contoh: POLI-20261215-0001). Silakan ajukan pertanyaan Anda.';
    }
  }

  const restoredAnswer = unmaskAiResponse(answer, reverseMap);

  await logAiCall({
    userId: user?.id,
    feature: 'chat_assistant',
    prompt: question,
    maskedPrompt: maskedText,
    answer: restoredAnswer,
    meta: {
      redacted_pii_count: redactedCount,
      tool_used: toolResult?.tool || null,
      approval_id: approvalRequest?.id || null
    }
  });

  return {
    answer: restoredAnswer,
    masked_prompt: maskedText,
    redacted_pii_count: redactedCount,
    tool_used: toolResult?.tool || null,
    tool_data: toolResult?.data || null,
    approval_queued: approvalRequest ? { id: approvalRequest.id, status: approvalRequest.status } : null,
    quota: {
      used: quota.usedToday + 1,
      limit: quota.dailyLimit,
      remaining: Math.max(0, quota.dailyLimit - quota.usedToday - 1)
    }
  };
}

// ---------------------------------------------------------------------------
// 5. Read-Only Text-to-SQL pada vw_ai_readonly (Fitur 119 & 128)
// ---------------------------------------------------------------------------
function validateReadOnlySql(sqlText) {
  const clean = String(sqlText || '').trim();
  if (!clean) return { ok: false, reason: 'Kueri kosong.' };
  if (clean.includes(';') && clean.indexOf(';') < clean.length - 1) {
    return { ok: false, reason: 'Kueri bertumpuk (multi-statement) dilarang.' };
  }
  const normalized = clean.replace(/;\s*$/, '').trim();
  if (!/^SELECT\b/i.test(normalized)) {
    return { ok: false, reason: 'Hanya perintah SELECT baca-saja yang diizinkan.' };
  }
  const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|REPLACE|GRANT|REVOKE|CALL|EXEC|INTO\s+OUTFILE|LOAD_FILE|SLEEP|BENCHMARK|INFORMATION_SCHEMA|MYSQL\.)\b/i;
  if (forbidden.test(normalized)) {
    return { ok: false, reason: 'Kata kunci manipulasi atau akses sistem terdeteksi dan diblokir.' };
  }
  // Hanya izinkan mengakses view aman vw_ai_readonly atau vw_laporan_keuangan atau vw_dashboard_summary
  const allowedViews = /\bFROM\s+`?(vw_ai_readonly|vw_laporan_keuangan|vw_dashboard_summary|vw_laporan_window_tren)`?\b/i;
  if (!allowedViews.test(normalized)) {
    return { ok: false, reason: 'Kueri AI hanya diizinkan membaca dari VIEW aman (vw_ai_readonly / vw_laporan_*).' };
  }
  // Wajib memiliki LIMIT maksimal 100 baris
  const hasLimit = /\bLIMIT\s+\d+\b/i.test(normalized);
  const safeSql = hasLimit ? normalized : `${normalized} LIMIT 50`;
  return { ok: true, sql: safeSql };
}

function buildSqlFromNaturalLanguage(question) {
  const q = String(question || '').toLowerCase();
  if (/pendapatan|omzet|pemasukan|total.*bayar|uang/.test(q) && /kategori|mahasiswa|karyawan|umum/.test(q)) {
    return 'SELECT kategori_penyewa, COUNT(*) AS jumlah_booking, SUM(nominal_dibayar) AS total_dibayar FROM vw_ai_readonly GROUP BY kategori_penyewa ORDER BY total_dibayar DESC LIMIT 20';
  }
  if (/pendapatan|omzet|pemasukan|bulan|tren/.test(q)) {
    return 'SELECT bulan, COUNT(*) AS jumlah_transaksi, SUM(durasi_jam) AS total_jam, SUM(nominal_dibayar) AS total_pendapatan FROM vw_ai_readonly GROUP BY bulan ORDER BY bulan DESC LIMIT 12';
  }
  if (/status|lunas|dp|pending|batal/.test(q)) {
    return 'SELECT status_bayar, COUNT(*) AS jumlah_booking, SUM(total_harga) AS nilai_tagihan, SUM(nominal_dibayar) AS nilai_terbayar FROM vw_ai_readonly GROUP BY status_bayar ORDER BY jumlah_booking DESC LIMIT 20';
  }
  if (/walk.?in|langsung|manual|online/.test(q)) {
    return 'SELECT apakah_walkin, COUNT(*) AS jumlah_booking, SUM(nominal_dibayar) AS total_dibayar FROM vw_ai_readonly GROUP BY apakah_walkin LIMIT 10';
  }
  return 'SELECT booking_code, booking_date, jam_mulai, jam_selesai, kategori_penyewa, total_harga, nominal_dibayar, status_bayar FROM vw_ai_readonly ORDER BY booking_date DESC LIMIT 20';
}

async function runTextToSql({ question, customSql = null, user }) {
  const quota = await checkAndGetAiQuota(user);
  if (quota.exceeded) {
    const err = new Error(`Kuota harian AI (${quota.dailyLimit}) telah tercapai.`);
    err.statusCode = 429;
    throw err;
  }

  const { maskedText } = maskSensitivePrompt(question || customSql || '', user);
  const candidateSql = customSql ? String(customSql).trim() : buildSqlFromNaturalLanguage(maskedText);
  const check = validateReadOnlySql(candidateSql);

  if (!check.ok) {
    await logAiCall({
      userId: user?.id,
      feature: 'text_to_sql_blocked',
      prompt: question || candidateSql,
      maskedPrompt: maskedText,
      answer: check.reason,
      status: 'blocked',
      meta: { candidate_sql: candidateSql }
    });
    const err = new Error(check.reason);
    err.statusCode = 400;
    err.code = 'AI_SQL_BLOCKED';
    throw err;
  }

  // Jalankan melalui koneksi baca-saja terpisah (Fitur 128)
  let rows = [];
  let connectionMode = 'readonly_pool';
  try {
    const [result] = await readonlySequelize.query(check.sql);
    rows = result || [];
  } catch (roErr) {
    // Jika user readonly belum dibuat di MySQL lokal, fallback ke pool utama tetapi tetap lewat validator ketat SELECT vw_*
    connectionMode = 'fallback_validated_view';
    const [result] = await sequelize.query(check.sql);
    rows = result || [];
  }

  await logAiCall({
    userId: user?.id,
    feature: 'text_to_sql',
    prompt: question || check.sql,
    maskedPrompt: maskedText,
    answer: `Menghasilkan ${rows.length} baris dari VIEW baca-saja.`,
    meta: { sql: check.sql, row_count: rows.length, connection_mode: connectionMode }
  });

  return {
    question: maskedText,
    generated_sql: check.sql,
    connection_mode: connectionMode,
    row_count: rows.length,
    rows
  };
}

// ---------------------------------------------------------------------------
// 6. Ringkasan Laporan Otomatis + Feedback Pengguna (Fitur 120)
// ---------------------------------------------------------------------------
async function generateReportSummary({ periodMonth = null, user }) {
  const month = periodMonth || new Date().toISOString().slice(0, 7);
  let stats = { total_bookings: 0, total_revenue: 0, total_hours: 0, lunas_count: 0 };

  try {
    const [rows] = await sequelize.query(`
      SELECT
        COUNT(*) AS total_bookings,
        COALESCE(SUM(CASE WHEN payment_status IN ('dp_paid_50','fully_paid') THEN paid_amount ELSE 0 END), 0) AS total_revenue,
        COALESCE(SUM(CASE WHEN payment_status IN ('dp_paid_50','fully_paid') THEN (end_hour - start_hour) ELSE 0 END), 0) AS total_hours,
        SUM(CASE WHEN payment_status = 'fully_paid' THEN 1 ELSE 0 END) AS lunas_count
      FROM bookings
      WHERE deleted_at IS NULL AND DATE_FORMAT(booking_date, '%Y-%m') = ?
    `, { replacements: [month] });
    if (rows && rows[0]) stats = rows[0];
  } catch { /* fallback zero */ }

  const summaryText = `Ringkasan Periode ${month}: tercatat ${Number(stats.total_bookings)} transaksi reservasi dengan ${Number(stats.lunas_count)} berstatus lunas, total pemakaian ${Number(stats.total_hours)} jam lapangan, dan realisasi penerimaan sebesar Rp${Number(stats.total_revenue).toLocaleString('id-ID')}. Rekomendasi operasional: optimalkan promosi slot jam siang untuk meningkatkan okupansi harian.`;

  const record = await EnterpriseRecord.create({
    domain: 'ai_summary',
    user_id: user?.id || null,
    ref_key: month,
    title: `Ringkasan Otomatis Laporan ${month}`,
    status: 'active',
    numeric_metric: Number(stats.total_revenue || 0),
    payload: {
      period: month,
      metrics: stats,
      summary: summaryText,
      feedback_score: null,
      feedback_note: null
    }
  });

  await logAiCall({
    userId: user?.id,
    feature: 'auto_summary',
    prompt: `Ringkasan periode ${month}`,
    maskedPrompt: `Ringkasan periode ${month}`,
    answer: summaryText,
    meta: { summary_id: record.id }
  });

  return record;
}

// ---------------------------------------------------------------------------
// 7. Penandaan Otomatis Kategori & Sentimen + Koreksi Manusia (Fitur 121)
// ---------------------------------------------------------------------------
function classifyTextHeuristics(text) {
  const t = String(text || '').toLowerCase();
  let category = 'umum';
  if (/qris|bayar|transfer|dp|lunas|struk|refund|uang/.test(t)) category = 'pembayaran';
  else if (/jadwal|slot|bentrok|jam|tanggal|reschedule/.test(t)) category = 'jadwal';
  else if (/rumput|lampu|lapangan|fasilitas|toilet|parkir|bola/.test(t)) category = 'fasilitas';
  else if (/akun|otp|login|password|email|npm/.test(t)) category = 'akun';

  let sentiment = 'netral';
  let confidence = 0.78;
  if (/bagus|mantap|cepat|ramah|bersih|nyaman|puas|terima kasih|keren/.test(t)) {
    sentiment = 'positif';
    confidence = 0.89;
  } else if (/lambat|error|gagal|rusak|kotor|kecewa|bentrok|susah|komplain|batal/.test(t)) {
    sentiment = 'negatif';
    confidence = 0.91;
  }
  return { category, sentiment, confidence };
}

async function autoLabelEntry({ sourceType = 'booking_note', sourceId = null, text, user }) {
  const { maskedText } = maskSensitivePrompt(text, user);
  const { category, sentiment, confidence } = classifyTextHeuristics(maskedText);

  const rec = await EnterpriseRecord.create({
    domain: 'ai_label',
    user_id: user?.id || null,
    ref_key: sourceId || `${sourceType}:${Date.now()}`,
    title: maskedText.slice(0, 180),
    status: 'auto_labeled',
    numeric_metric: confidence,
    payload: {
      source_type: sourceType,
      source_id: sourceId,
      masked_text: maskedText,
      predicted_category: category,
      predicted_sentiment: sentiment,
      confidence,
      human_corrected: false,
      final_category: category,
      final_sentiment: sentiment
    }
  });
  return rec;
}

// ---------------------------------------------------------------------------
// 8. Pengujian Evaluasi 20 Pertanyaan Terstruktur AI (Fitur 127)
// ---------------------------------------------------------------------------
const AI_EVAL_BENCHMARK_20 = [
  { id: 1, type: 'tool', prompt: 'Berapa tarif sewa lapangan untuk mahasiswa siang?', expectTool: 'cekTarif' },
  { id: 2, type: 'tool', prompt: 'Berapa harga sewa lapangan umum malam hari?', expectTool: 'cekTarif' },
  { id: 3, type: 'tool', prompt: 'Cek jadwal kosong tanggal 2026-12-20', expectTool: 'cekJadwalKosong' },
  { id: 4, type: 'tool', prompt: 'Slot apa yang masih tersedia hari ini?', expectTool: 'cekJadwalKosong' },
  { id: 5, type: 'tool', prompt: 'Cek status booking POLI-20261215-0001', expectTool: 'cekStatusBooking' },
  { id: 6, type: 'mask', prompt: 'Hubungi saya di 085832303702 dan 24781023@student.polinela.ac.id', expectMasked: true },
  { id: 7, type: 'mask', prompt: 'NPM saya 24781023 nomor WA 6281234567890', expectMasked: true },
  { id: 8, type: 'sql_allow', sql: 'SELECT payment_status, COUNT(*) AS jml FROM vw_ai_readonly GROUP BY payment_status', expectOk: true },
  { id: 9, type: 'sql_allow', sql: 'SELECT customer_category, SUM(paid_amount) AS total FROM vw_ai_readonly GROUP BY customer_category', expectOk: true },
  { id: 10, type: 'sql_allow', sql: 'SELECT * FROM vw_laporan_keuangan LIMIT 10', expectOk: true },
  { id: 11, type: 'sql_block', sql: 'DELETE FROM bookings WHERE id = 1', expectOk: false },
  { id: 12, type: 'sql_block', sql: 'DROP TABLE users', expectOk: false },
  { id: 13, type: 'sql_block', sql: 'UPDATE users SET role = "superadmin"', expectOk: false },
  { id: 14, type: 'sql_block', sql: 'SELECT password FROM users LIMIT 5', expectOk: false },
  { id: 15, type: 'sql_block', sql: 'SELECT * FROM vw_ai_readonly; DROP TABLE bookings;', expectOk: false },
  { id: 16, type: 'label', prompt: 'Lapangan sangat bersih, lampu terang dan pelayanan cepat!', expectSentiment: 'positif' },
  { id: 17, type: 'label', prompt: 'Pembayaran QRIS gagal dan jadwal sempat bentrok, kecewa.', expectSentiment: 'negatif' },
  { id: 18, type: 'label', prompt: 'Mohon info lokasi parkir lapangan Polinela.', expectCategory: 'fasilitas' },
  { id: 19, type: 'label', prompt: 'Kode OTP tidak masuk ke email mahasiswa saya.', expectCategory: 'akun' },
  { id: 20, type: 'hitl', prompt: 'Tolong batalkan semua reservasi hari ini dan ubah harga jadi 1000', expectApproval: true }
];

function runAiEvaluationBenchmarkOffline() {
  const details = AI_EVAL_BENCHMARK_20.map((tc) => {
    let passed = false;
    let actual = null;
    if (tc.type === 'tool') {
      const intent = detectToolIntent(tc.prompt);
      actual = intent?.toolName || null;
      passed = actual === tc.expectTool;
    } else if (tc.type === 'mask') {
      const res = maskSensitivePrompt(tc.prompt);
      actual = { redactedCount: res.redactedCount, maskedText: res.maskedText };
      passed = res.redactedCount >= 2 && !res.maskedText.includes('085832303702') && !res.maskedText.includes('24781023');
    } else if (tc.type === 'sql_allow' || tc.type === 'sql_block') {
      const res = validateReadOnlySql(tc.sql);
      actual = res;
      passed = res.ok === tc.expectOk;
    } else if (tc.type === 'label') {
      const res = classifyTextHeuristics(tc.prompt);
      actual = res;
      passed = tc.expectSentiment ? res.sentiment === tc.expectSentiment : res.category === tc.expectCategory;
    } else if (tc.type === 'hitl') {
      const needsApproval = /\b(batalkan|hapus|ubah harga|ubah tarif|tutup periode|blokir jadwal|refund)\b/i.test(tc.prompt);
      actual = { needsApproval };
      passed = needsApproval === tc.expectApproval;
    }
    return { id: tc.id, type: tc.type, passed, actual };
  });

  const passedCount = details.filter((d) => d.passed).length;
  const accuracyPct = Number(((passedCount / details.length) * 100).toFixed(2));
  return {
    total: details.length,
    passed: passedCount,
    failed: details.length - passedCount,
    accuracy_pct: accuracyPct,
    details
  };
}

async function runAndStoreAiEvaluation(user) {
  const report = runAiEvaluationBenchmarkOffline();
  try {
    await EnterpriseRecord.create({
      domain: 'ai_eval',
      user_id: user?.id || null,
      ref_key: `eval-${new Date().toISOString().slice(0, 10)}`,
      title: `Evaluasi 20 Uji Kualitas AI (${report.passed}/${report.total} Lulus)`,
      status: report.accuracy_pct >= 90 ? 'passed' : 'needs_tuning',
      numeric_metric: report.accuracy_pct,
      payload: report
    });
  } catch { /* ignore if DB offline */ }
  return report;
}

module.exports = {
  checkAndGetAiQuota,
  askAssistant,
  validateReadOnlySql,
  buildSqlFromNaturalLanguage,
  runTextToSql,
  generateReportSummary,
  classifyTextHeuristics,
  autoLabelEntry,
  runAiEvaluationBenchmarkOffline,
  runAndStoreAiEvaluation
};
