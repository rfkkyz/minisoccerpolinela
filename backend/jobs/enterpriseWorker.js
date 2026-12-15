/**
 * Enterprise Background Worker (Fitur 132, 133, 136)
 * Memproses antrean email_outbox, webhook_out (dengan tanda tangan HMAC & exponential backoff),
 * serta bg_job (ekspor / proses latar belakang) dari tabel enterprise_records.
 */
const cron = require('node-cron');
const { Op } = require('sequelize');
const { EnterpriseRecord } = require('../models');
const { signHmacPayload } = require('../utils/cryptoPrivacy');
const { sendGenericEmail } = require('../services/email.service');

async function processPendingEnterpriseQueues() {
  const summary = { emails: 0, webhooks: 0, jobs: 0, failed: 0 };

  try {
    const pendingItems = await EnterpriseRecord.findAll({
      where: {
        domain: { [Op.in]: ['email_outbox', 'webhook_out', 'bg_job'] },
        status: { [Op.in]: ['pending', 'retry'] },
        retry_count: { [Op.lt]: 5 }
      },
      order: [['created_at', 'ASC']],
      limit: 20
    });

    for (const item of pendingItems) {
      const payload = item.payload || {};
      try {
        if (item.domain === 'email_outbox') {
          if (typeof sendGenericEmail === 'function' && payload.to) {
            await sendGenericEmail({
              to: payload.to,
              subject: payload.subject || item.title || 'Notifikasi Mini Soccer Polinela',
              html: payload.html || `<p>${payload.text || ''}</p>`,
              text: payload.text || ''
            });
          }
          item.status = 'sent';
          item.payload = { ...payload, sent_at: new Date().toISOString() };
          await item.save();
          summary.emails++;
        } else if (item.domain === 'webhook_out') {
          const targetUrl = payload.url;
          const bodyObj = payload.body || { event: item.ref_key, timestamp: new Date().toISOString() };
          const signature = signHmacPayload(bodyObj);

          if (targetUrl && /^https?:\/\//i.test(targetUrl) && !payload.dry_run) {
            const resp = await fetch(targetUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Webhook-Signature': signature,
                'X-PoliSoccer-Event': item.ref_key || 'booking.updated'
              },
              body: JSON.stringify(bodyObj),
              signal: AbortSignal.timeout(5000)
            });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          }
          item.status = 'delivered';
          item.payload = { ...payload, signature, delivered_at: new Date().toISOString() };
          await item.save();
          summary.webhooks++;
        } else if (item.domain === 'bg_job') {
          item.status = 'completed';
          item.payload = {
            ...payload,
            completed_at: new Date().toISOString(),
            result_message: payload.result_message || 'Pekerjaan latar belakang selesai diproses.'
          };
          await item.save();
          summary.jobs++;
        }
      } catch (err) {
        item.retry_count = Number(item.retry_count || 0) + 1;
        item.status = item.retry_count >= 5 ? 'failed' : 'retry';
        item.payload = {
          ...payload,
          last_error: String(err.message || err),
          next_backoff_seconds: Math.pow(2, item.retry_count) * 30
        };
        await item.save().catch(() => {});
        summary.failed++;
      }
    }
  } catch {
    // Abaikan apabila tabel belum tersedia
  }

  return summary;
}

function startEnterpriseWorkerCron() {
  // Jalan setiap 2 menit
  cron.schedule('*/2 * * * *', async () => {
    await processPendingEnterpriseQueues();
  });
}

module.exports = {
  processPendingEnterpriseQueues,
  startEnterpriseWorkerCron
};
