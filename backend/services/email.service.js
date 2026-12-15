/**
 * Email Service - POLISOCCER
 * Sends campus email verification OTP codes via Gmail SMTP (minsocpolinela@gmail.com).
 */
const nodemailer = require('nodemailer');

const DEFAULT_SENDER_EMAIL = 'minsocpolinela@gmail.com';
const DEFAULT_FROM_NAME = 'PoliSoccer Polinela';

let cachedTransporter = null;
let cachedKey = '';

function getSmtpConfig() {
  const host = String(process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE !== undefined
    ? String(process.env.SMTP_SECURE).toLowerCase() === 'true'
    : port === 465;
  const user = String(process.env.SMTP_USER || DEFAULT_SENDER_EMAIL).trim();
  // Strip whitespace in case Google 16-char App Password was pasted with spaces (e.g. "abcd efgh ijkl mnop")
  const pass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();
  const fromName = String(process.env.SMTP_FROM_NAME || DEFAULT_FROM_NAME).trim();

  return { host, port, secure, user, pass, fromName };
}

function getTransporter() {
  const cfg = getSmtpConfig();
  const key = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}|${cfg.pass ? 'set' : 'empty'}`;
  if (cachedTransporter && cachedKey === key) {
    return { transporter: cachedTransporter, config: cfg };
  }

  cachedTransporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000
  });
  cachedKey = key;

  return { transporter: cachedTransporter, config: cfg };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Send 6-digit OTP email for campus account registration
 */
async function sendRegistrationOtpEmail({ to, code, expiresMinutes = 10 }) {
  const cfg = getSmtpConfig();
  const cleanTo = String(to || '').trim().toLowerCase();
  const cleanCode = String(code || '').trim();

  if (!cfg.pass) {
    if (process.env.NODE_ENV === 'production') {
      const err = new Error('SMTP_PASS is not configured on production server.');
      err.status = 503;
      err.code = 'SMTP_NOT_CONFIGURED';
      throw err;
    }

    // Local development fallback when SMTP_PASS is not yet set
    console.warn(
      `\n========================================================\n` +
      `[DEV EMAIL OTP] SMTP_PASS belum diisi di backend/.env\n` +
      `Dari   : ${cfg.fromName} <${cfg.user}>\n` +
      `Kepada : ${cleanTo}\n` +
      `KODE   : ${cleanCode} (berlaku ${expiresMinutes} menit)\n` +
      `========================================================\n`
    );
    return {
      sent: false,
      devMode: true,
      from: cfg.user
    };
  }

  const { transporter } = getTransporter();
  const safeCode = escapeHtml(cleanCode);
  const safeTo = escapeHtml(cleanTo);
  const safeSender = escapeHtml(cfg.user);

  const subject = `[PoliSoccer Polinela] Kode Verifikasi Akun: ${cleanCode}`;
  const text = [
    'Halo Civitas Politeknik Negeri Lampung,',
    '',
    `Kode verifikasi pendaftaran akun PoliSoccer Anda adalah: ${cleanCode}`,
    '',
    `Kode ini berlaku selama ${expiresMinutes} menit. Jangan bagikan kode ini kepada siapa pun.`,
    '',
    'Jika Anda tidak merasa mendaftar akun di PoliSoccer Polinela, silakan abaikan email ini.',
    '',
    `Salam olahraga,`,
    `Tim Mini Soccer Politeknik Negeri Lampung (${cfg.user})`
  ].join('\n');

  const html = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kode Verifikasi PoliSoccer Polinela</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#11231b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #d9e7df;box-shadow:0 6px 24px rgba(10,30,22,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#0f7d55 0%,#0a5c3e 100%);padding:24px 28px;text-align:center;">
              <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#a7f3d0;font-weight:700;margin-bottom:6px;">
                MINI SOCCER POLITEKNIK NEGERI LAMPUNG
              </div>
              <div style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.3px;">
                Verifikasi Email Kampus
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 22px 28px;">
              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#2c4237;">
                Halo Civitas Polinela,
              </p>
              <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#2c4237;">
                Masukkan kode verifikasi 6 digit di bawah ini pada halaman pendaftaran <strong>PoliSoccer Polinela</strong> untuk mengonfirmasi alamat email kampus <strong>${safeTo}</strong>:
              </p>
              <div style="background:#eef8f2;border:1.5px dashed #12a150;border-radius:14px;padding:18px 16px;text-align:center;margin:0 0 20px 0;">
                <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#0f7d55;font-weight:700;margin-bottom:6px;">
                  KODE VERIFIKASI (OTP)
                </div>
                <div style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#083d29;padding-left:10px;">
                  ${safeCode}
                </div>
              </div>
              <p style="margin:0 0 10px 0;font-size:13px;line-height:1.55;color:#476054;">
                • Kode berlaku selama <strong>${expiresMinutes} menit</strong> sejak email ini dikirim.<br/>
                • <strong>Jangan bagikan</strong> kode ini kepada siapa pun termasuk pihak yang mengaku admin.<br/>
                • Jika Anda tidak merasa melakukan pendaftaran, abaikan email ini.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fbf9;border-top:1px solid #e4efe8;padding:16px 28px;text-align:center;font-size:11px;color:#6c8276;line-height:1.5;">
              Email ini dikirim otomatis oleh sistem <strong>PoliSoccer Polinela</strong> melalui ${safeSender}.<br/>
              Politeknik Negeri Lampung — Jl. Soekarno Hatta No.10, Bandar Lampung
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const info = await transporter.sendMail({
    from: `"${cfg.fromName}" <${cfg.user}>`,
    to: cleanTo,
    subject,
    text,
    html
  });

  return {
    sent: true,
    devMode: false,
    messageId: info.messageId,
    from: cfg.user
  };
}

/**
 * Send 6-digit OTP email for password reset
 */
async function sendPasswordResetOtpEmail({ to, code, expiresMinutes = 10 }) {
  const cfg = getSmtpConfig();
  const cleanTo = String(to || '').trim().toLowerCase();
  const cleanCode = String(code || '').trim();

  if (!cfg.pass) {
    if (process.env.NODE_ENV === 'production') {
      const err = new Error('SMTP_PASS is not configured on production server.');
      err.status = 503;
      err.code = 'SMTP_NOT_CONFIGURED';
      throw err;
    }

    console.warn(
      `\n========================================================\n` +
      `[DEV RESET PASSWORD OTP] SMTP_PASS belum diisi di backend/.env\n` +
      `Dari   : ${cfg.fromName} <${cfg.user}>\n` +
      `Kepada : ${cleanTo}\n` +
      `KODE   : ${cleanCode} (berlaku ${expiresMinutes} menit)\n` +
      `========================================================\n`
    );
    return { sent: false, devMode: true, from: cfg.user };
  }

  const { transporter } = getTransporter();
  const safeCode = escapeHtml(cleanCode);
  const safeTo = escapeHtml(cleanTo);

  const subject = `[PoliSoccer Polinela] Kode Reset Kata Sandi: ${cleanCode}`;
  const text = [
    'Halo Civitas Politeknik Negeri Lampung,',
    '',
    `Kode verifikasi untuk mengatur ulang kata sandi akun PoliSoccer (${cleanTo}) adalah: ${cleanCode}`,
    '',
    `Kode berlaku selama ${expiresMinutes} menit. Jangan bagikan kode ini kepada siapa pun.`,
    '',
    'Jika Anda tidak meminta reset kata sandi, silakan abaikan email ini.',
    '',
    'Tim Mini Soccer Politeknik Negeri Lampung'
  ].join('\n');

  const html = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset Kata Sandi PoliSoccer Polinela</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#11231b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #d9e7df;box-shadow:0 6px 24px rgba(10,30,22,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#0f7d55 0%,#0a5c3e 100%);padding:24px 28px;text-align:center;">
              <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#a7f3d0;font-weight:700;margin-bottom:6px;">
                MINI SOCCER POLITEKNIK NEGERI LAMPUNG
              </div>
              <div style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.3px;">
                Reset Kata Sandi
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 22px 28px;">
              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#2c4237;">
                Halo Civitas Polinela,
              </p>
              <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#2c4237;">
                Gunakan kode verifikasi 6 digit berikut untuk mengatur ulang kata sandi akun <strong>${safeTo}</strong>:
              </p>
              <div style="background:#eef8f2;border:1.5px dashed #12a150;border-radius:14px;padding:18px 16px;text-align:center;margin:0 0 20px 0;">
                <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#0f7d55;font-weight:700;margin-bottom:6px;">
                  KODE RESET SANDI
                </div>
                <div style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#083d29;padding-left:10px;">
                  ${safeCode}
                </div>
              </div>
              <p style="margin:0 0 10px 0;font-size:13px;line-height:1.55;color:#476054;">
                • Kode berlaku selama <strong>${expiresMinutes} menit</strong>.<br/>
                • <strong>Jangan bagikan</strong> kode ini kepada siapa pun.<br/>
                • Jika Anda tidak meminta reset sandi, abaikan email ini.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fbf9;border-top:1px solid #e4efe8;padding:16px 28px;text-align:center;font-size:11px;color:#6c8276;line-height:1.5;">
              Email otomatis dari <strong>PoliSoccer Polinela</strong><br/>
              Politeknik Negeri Lampung — Jl. Soekarno Hatta No.10, Bandar Lampung
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const info = await transporter.sendMail({
    from: `"${cfg.fromName}" <${cfg.user}>`,
    to: cleanTo,
    subject,
    text,
    html
  });

  return { sent: true, devMode: false, messageId: info.messageId, from: cfg.user };
}

/**
 * Send non-blocking booking status notification email (DP confirmed, Full confirmed, Proof rejected, Cancelled)
 */
async function sendBookingStatusEmail({
  to,
  customerName = 'Pemesan',
  bookingCode = '-',
  bookingDate = '-',
  startHour = 0,
  endHour = 0,
  statusType = 'dp_confirmed',
  reason = '',
  totalPrice = 0,
  paidAmount = 0
}) {
  const cfg = getSmtpConfig();
  const cleanTo = String(to || '').trim().toLowerCase();
  if (!cleanTo || !cleanTo.includes('@') || cleanTo.endsWith('@minsoc.polinela')) {
    return { sent: false, skipped: true };
  }
  if (!cfg.pass) {
    console.warn(`[EMAIL STATUS SKIPPED - NO SMTP_PASS] ${statusType} -> ${cleanTo} (#${bookingCode})`);
    return { sent: false, devMode: true };
  }

  const timeRange = `${String(startHour).padStart(2, '0')}:00–${String(endHour).padStart(2, '0')}:00 WIB`;
  const remaining = Math.max(0, Number(totalPrice || 0) - Number(paidAmount || 0));
  const portalUrl = 'https://polisoccer.web.id/dashboard/bookings';

  const templates = {
    dp_confirmed: {
      subject: `[PoliSoccer Polinela] DP 50% Dikonfirmasi (#${bookingCode})`,
      badge: 'DP 50% TERKONFIRMASI',
      headerColor: '#0284c7',
      headline: 'Pembayaran DP 50% Berhasil Diverifikasi',
      body: `Pembayaran DP 50% untuk reservasi lapangan Anda telah diverifikasi oleh pengelola. Sisa pelunasan sebesar <strong>Rp ${remaining.toLocaleString('id-ID')}</strong> dapat dibayarkan saat tiba di lapangan.`
    },
    full_confirmed: {
      subject: `[PoliSoccer Polinela] Pembayaran LUNAS (#${bookingCode})`,
      badge: 'LUNAS 100%',
      headerColor: '#0f7d55',
      headline: 'Pembayaran Lunas 100% Berhasil Diverifikasi',
      body: `Pembayaran lunas untuk reservasi Anda telah dikonfirmasi. Tunjukkan kode reservasi <strong>#${escapeHtml(bookingCode)}</strong> atau struk QR kepada petugas saat tiba di lapangan.`
    },
    proof_rejected: {
      subject: `[PoliSoccer Polinela] Bukti Pembayaran Ditolak — Unggah Ulang (#${bookingCode})`,
      badge: 'PERLU UNGGAH ULANG BUKTI',
      headerColor: '#d97706',
      headline: 'Bukti Pembayaran Tidak Dapat Diverifikasi',
      body: `Bukti pembayaran Anda ditolak oleh pengelola dengan alasan: <strong>${escapeHtml(reason || 'Bukti tidak valid atau tidak terbaca')}</strong>.<br/><br/>Waktu pemesanan diperpanjang <strong>30 menit</strong>. Segera unggah ulang bukti transfer QRIS yang jelas melalui halaman Pesanan Anda agar slot tidak dibatalkan otomatis.`
    },
    cancelled: {
      subject: `[PoliSoccer Polinela] Reservasi Dibatalkan (#${bookingCode})`,
      badge: 'RESERVASI DIBATALKAN',
      headerColor: '#dc2626',
      headline: 'Reservasi Lapangan Dibatalkan',
      body: `Reservasi lapangan Anda telah dibatalkan oleh pengelola dengan keterangan: <strong>${escapeHtml(reason || 'Dibatalkan oleh admin')}</strong>. Jika ada pertanyaan terkait pembayaran, silakan hubungi WhatsApp pengelola lapangan.`
    }
  };

  const tpl = templates[statusType] || templates.dp_confirmed;
  const safeName = escapeHtml(customerName);
  const safeCode = escapeHtml(bookingCode);
  const safeDate = escapeHtml(bookingDate);
  const safeTime = escapeHtml(timeRange);

  const text = [
    `Halo ${customerName},`,
    '',
    tpl.headline,
    `Kode Reservasi : #${bookingCode}`,
    `Jadwal Main    : ${bookingDate} (${timeRange})`,
    `Total Biaya    : Rp ${Number(totalPrice || 0).toLocaleString('id-ID')}`,
    `Sudah Dibayar  : Rp ${Number(paidAmount || 0).toLocaleString('id-ID')}`,
    reason ? `Keterangan     : ${reason}` : null,
    '',
    `Cek detail pesanan Anda di: ${portalUrl}`,
    '',
    'Salam olahraga,',
    'PoliSoccer Politeknik Negeri Lampung'
  ].filter(Boolean).join('\n');

  const html = `
<!DOCTYPE html>
<html lang="id">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#11231b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d9e7df;">
        <tr>
          <td style="background:${tpl.headerColor};padding:22px 26px;text-align:center;">
            <div style="font-size:11px;letter-spacing:1.8px;text-transform:uppercase;color:rgba(255,255,255,0.88);font-weight:700;margin-bottom:4px;">${tpl.badge}</div>
            <div style="font-size:19px;font-weight:800;color:#ffffff;">${tpl.headline}</div>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 26px;">
            <p style="margin:0 0 12px 0;font-size:14px;color:#2c4237;">Halo <strong>${safeName}</strong>,</p>
            <p style="margin:0 0 18px 0;font-size:13.5px;line-height:1.6;color:#2c4237;">${tpl.body}</p>
            <div style="background:#f8fbf9;border:1px solid #d9e7df;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.7;color:#1e352b;margin-bottom:18px;">
              <div><strong>Kode Booking:</strong> #${safeCode}</div>
              <div><strong>Jadwal:</strong> ${safeDate} • ${safeTime}</div>
              <div><strong>Total Biaya:</strong> Rp ${Number(totalPrice || 0).toLocaleString('id-ID')}</div>
              <div><strong>Sudah Dibayar:</strong> Rp ${Number(paidAmount || 0).toLocaleString('id-ID')}</div>
            </div>
            <div style="text-align:center;">
              <a href="${portalUrl}" style="display:inline-block;padding:11px 22px;background:#0f7d55;color:#ffffff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:700;">Buka Pesanan Saya</a>
            </div>
          </td>
        </tr>
        <tr>
          <td style="background:#f8fbf9;border-top:1px solid #e4efe8;padding:14px 24px;text-align:center;font-size:11px;color:#6c8276;">
            PoliSoccer Polinela • https://polisoccer.web.id
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const { transporter } = getTransporter();
  const info = await transporter.sendMail({
    from: `"${cfg.fromName}" <${cfg.user}>`,
    to: cleanTo,
    subject: tpl.subject,
    text,
    html
  });

  return { sent: true, messageId: info.messageId };
}

async function sendGenericEmail({ to, subject, text, html }) {
  const cfg = getSmtpConfig();
  const cleanTo = String(to || '').trim().toLowerCase();
  if (!cleanTo) return { sent: false, skipped: true };
  if (!cfg.pass) {
    console.warn(`[DEV EMAIL OUTBOX] Kepada: ${cleanTo} | Subjek: ${subject}`);
    return { sent: false, devMode: true };
  }
  const { transporter } = getTransporter();
  const info = await transporter.sendMail({
    from: `"${cfg.fromName}" <${cfg.user}>`,
    to: cleanTo,
    subject: String(subject || 'Notifikasi Mini Soccer Polinela'),
    text: String(text || ''),
    html: html || `<p>${escapeHtml(text || '')}</p>`
  });
  return { sent: true, messageId: info.messageId };
}

module.exports = {
  DEFAULT_SENDER_EMAIL,
  getSmtpConfig,
  sendRegistrationOtpEmail,
  sendPasswordResetOtpEmail,
  sendBookingStatusEmail,
  sendGenericEmail
};
