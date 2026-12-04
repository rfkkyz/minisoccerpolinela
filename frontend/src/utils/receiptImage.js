import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import QRCode from 'react-qr-code';

/**
 * HD PNG Receipt / Bukti Reservasi Generator for PoliSoccer
 * QR-first modern boarding-pass layout (900x1320px) with a BIG centered scannable QR Code,
 * concise details, and zero wasted whitespace.
 */

function formatRupiahPlain(val) {
  return 'Rp ' + Number(val || 0).toLocaleString('id-ID');
}

function formatDateIndoLong(dateStr) {
  if (!dateStr) return '-';
  try {
    const clean = String(dateStr).slice(0, 10);
    const dt = new Date(`${clean}T00:00:00`);
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dt);
  } catch {
    return String(dateStr);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = typeof r === 'number' ? { tl: r, tr: r, br: r, bl: r } : r;
  ctx.beginPath();
  ctx.moveTo(x + radius.tl, y);
  ctx.lineTo(x + w - radius.tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius.tr);
  ctx.lineTo(x + w, y + h - radius.br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius.br, y + h);
  ctx.lineTo(x + radius.bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius.bl);
  ctx.lineTo(x, y + radius.tl);
  ctx.quadraticCurveTo(x, y, x + radius.tl, y);
  ctx.closePath();
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function generateQrImage(textValue, size = 320) {
  try {
    const svgString = renderToStaticMarkup(
      React.createElement(QRCode, {
        value: textValue,
        size,
        bgColor: '#FFFFFF',
        fgColor: '#0E2A20',
        level: 'M',
      })
    );
    const svgWithXmlns = svgString.includes('xmlns=')
      ? svgString
      : svgString.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    const dataUri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgWithXmlns);
    return await loadImage(dataUri);
  } catch {
    return null;
  }
}

function getStatusMeta(status) {
  switch (status) {
    case 'fully_paid':
    case 'confirmed':
      return { label: 'LUNAS 100%', bg: '#34D399', fg: '#062C20' };
    case 'dp_paid_50':
      return { label: 'DP 50%', bg: '#38BDF8', fg: '#082F49' };
    case 'cancelled':
    case 'expired_cancelled':
    case 'expired':
      return { label: 'DIBATALKAN', bg: '#FB7185', fg: '#4C0519' };
    default:
      return { label: 'MENUNGGU', bg: '#FBBF24', fg: '#451A03' };
  }
}

function normalizeWaPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('62')) return digits;
  return '62' + digits;
}

export async function generateReceiptPhoto(booking) {
  const W = 900;
  const H = 1310;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 1. Soft Mint Outer Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#EBF9F2');
  bgGrad.addColorStop(1, '#D7EDE1');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Main White Card
  const cardX = 48;
  const cardY = 44;
  const cardW = W - 96;
  const cardH = H - 88;

  ctx.save();
  ctx.shadowColor = 'rgba(8, 38, 32, 0.16)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  roundRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.clip();

  // 3. Compact Dark Emerald Header
  const headerH = 148;
  const hdrGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  hdrGrad.addColorStop(0, '#0E3A32');
  hdrGrad.addColorStop(0.55, '#0F5C43');
  hdrGrad.addColorStop(1, '#0F7D55');
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
  ctx.beginPath();
  ctx.arc(cardX + cardW - 30, cardY + 20, 110, 0, Math.PI * 2);
  ctx.fill();

  const logoImg = await loadImage('/logo-polinela.png');
  if (logoImg) {
    roundRect(ctx, cardX + 38, cardY + 42, 64, 64, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.drawImage(logoImg, cardX + 46, cardY + 50, 48, 48);
  }

  const brandX = logoImg ? cardX + 120 : cardX + 38;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText('POLISOCCER', brandX, cardY + 73);

  ctx.fillStyle = 'rgba(209, 250, 229, 0.85)';
  ctx.font = '600 14px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText('POLITEKNIK NEGERI LAMPUNG', brandX, cardY + 98);

  const statusStr = booking.payment_status || booking.status || '';
  const statusMeta = getStatusMeta(statusStr);
  ctx.font = '800 16px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  const badgeTextW = ctx.measureText(statusMeta.label).width;
  const badgeW = badgeTextW + 40;
  const badgeH = 42;
  const badgeX = cardX + cardW - 38 - badgeW;
  const badgeY = cardY + 53;
  roundRect(ctx, badgeX, badgeY, badgeW, badgeH, 21);
  ctx.fillStyle = statusMeta.bg;
  ctx.fill();
  ctx.fillStyle = statusMeta.fg;
  ctx.fillText(statusMeta.label, badgeX + 20, badgeY + 27);

  // Payment figures (needed for QR caption & payment bar)
  const totalPrice = Number(booking.total_price || 0);
  const paidAmount =
    statusStr === 'fully_paid'
      ? totalPrice
      : Number(booking.paid_amount ?? (statusStr === 'dp_paid_50' ? Math.round(totalPrice * 0.5) : 0));
  const remaining = Math.max(0, totalPrice - paidAmount);

  // 4. HERO BIG CENTERED QR CODE
  const qrSectionY = cardY + headerH + 34;
  const qrBoxSize = 356;
  const qrBoxX = (W - qrBoxSize) / 2;

  // Soft mint halo around QR
  roundRect(ctx, qrBoxX - 16, qrSectionY - 10, qrBoxSize + 32, qrBoxSize + 20, 30);
  ctx.fillStyle = '#F2FBF6';
  ctx.fill();
  ctx.strokeStyle = '#CBEAD8';
  ctx.lineWidth = 2;
  ctx.stroke();

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const verifyUrl = `${origin}/admin/verifikasi-scan/${encodeURIComponent(booking.booking_code || '')}`;
  const qrImg = await generateQrImage(verifyUrl, 330);

  roundRect(ctx, qrBoxX, qrSectionY + 4, qrBoxSize, qrBoxSize - 8, 22);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  if (qrImg) {
    ctx.drawImage(qrImg, qrBoxX + 16, qrSectionY + 16, qrBoxSize - 32, qrBoxSize - 32);
  }

  // Booking Code centered right below big QR
  const codeTextY = qrSectionY + qrBoxSize + 52;
  ctx.fillStyle = '#0E2A20';
  ctx.font = '800 34px "Consolas", "Courier New", monospace';
  const codeStr = booking.booking_code || '-';
  ctx.fillText(codeStr, (W - ctx.measureText(codeStr).width) / 2, codeTextY);

  ctx.fillStyle = remaining > 0 ? '#D97706' : '#0F7D55';
  ctx.font = '700 17px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  const qrHint =
    remaining > 0
      ? `Scan QR ini saat pelunasan sisa ${formatRupiahPlain(remaining)} di lapangan`
      : 'LUNAS 100% · Tunjukkan QR ini ke petugas saat check-in';
  ctx.fillText(qrHint, (W - ctx.measureText(qrHint).width) / 2, codeTextY + 30);

  // 5. Perforated Ticket Divider + Side Notches
  const divY = codeTextY + 62;
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 24, divY);
  ctx.lineTo(cardX + cardW - 24, divY);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#E0F2E8';
  ctx.beginPath();
  ctx.arc(cardX, divY, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cardX + cardW, divY, 20, 0, Math.PI * 2);
  ctx.fill();

  // 6. Concise Reservation Details
  const customerName = booking.customer_name || booking.user?.full_name || '-';
  const tierRaw = String(booking.tariff_tier || booking.category || 'umum').toLowerCase();
  const memberCount = Array.isArray(booking.members) ? booking.members.length : 0;
  const tierLabel =
    tierRaw === 'mahasiswa'
      ? `Mahasiswa Polinela${memberCount >= 5 ? ` (${memberCount} KTM)` : ''}`
      : tierRaw === 'karyawan'
        ? `Karyawan Polinela${memberCount >= 5 ? ` (${memberCount} Civitas)` : ''}`
        : 'Umum';
  const playDate = formatDateIndoLong(booking.booking_date || booking.play_date);
  const startHr = Number(booking.start_hour ?? 0);
  const endHr = Number(booking.end_hour ?? startHr + Number(booking.hours_count || 1));
  const dur = Number(booking.hours_count || Math.max(1, endHr - startHr));
  const timeRange = `${String(startHr).padStart(2, '0')}:00 – ${String(endHr).padStart(2, '0')}:00 WIB (${dur} Jam)`;

  const rows = [
    ['Pemesan', customerName],
    ['Kategori', tierLabel],
    ['Tanggal', playDate],
    ['Jam Main', timeRange],
  ];

  let rowStartY = divY + 38;
  rows.forEach(([label, value], idx) => {
    const rowY = rowStartY + idx * 52;
    if (idx > 0) {
      ctx.strokeStyle = '#EEF4F0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cardX + 42, rowY - 14);
      ctx.lineTo(cardX + cardW - 42, rowY - 14);
      ctx.stroke();
    }

    ctx.fillStyle = '#64748B';
    ctx.font = '600 19px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(label, cardX + 42, rowY + 18);

    ctx.fillStyle = '#0E2A20';
    ctx.font = '700 20px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    const valStr = String(value);
    ctx.fillText(valStr, cardX + cardW - 42 - ctx.measureText(valStr).width, rowY + 18);
  });

  // 7. Compact 3-Column Payment Summary Strip
  const payY = rowStartY + rows.length * 52 + 22;
  const payH = 112;
  const payW = cardW - 84;
  roundRect(ctx, cardX + 42, payY, payW, payH, 22);
  ctx.fillStyle = '#0E3A32';
  ctx.fill();

  const colW = payW / 3;
  const payCols = [
    { lbl: 'TOTAL SEWA', val: formatRupiahPlain(totalPrice), color: '#FFFFFF' },
    { lbl: 'SUDAH DIBAYAR', val: formatRupiahPlain(paidAmount), color: '#6EE7B7' },
    {
      lbl: 'SISA LAPANGAN',
      val: remaining > 0 ? formatRupiahPlain(remaining) : 'LUNAS',
      color: remaining > 0 ? '#FBBF24' : '#34D399',
    },
  ];

  payCols.forEach((c, idx) => {
    const cx = cardX + 42 + colW * idx + colW / 2;
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cardX + 42 + colW * idx, payY + 22);
      ctx.lineTo(cardX + 42 + colW * idx, payY + payH - 22);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(209, 250, 229, 0.72)';
    ctx.font = '700 13px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(c.lbl, cx - ctx.measureText(c.lbl).width / 2, payY + 42);

    ctx.fillStyle = c.color;
    ctx.font = '800 25px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(c.val, cx - ctx.measureText(c.val).width / 2, payY + 82);
  });

  // 8. Clean 1-line Footer Timestamp
  const printedAt = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 15px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  const footNote = `Lapangan Mini Soccer Polinela · Dicetak ${printedAt} WIB`;
  ctx.fillText(footNote, (W - ctx.measureText(footNote).width) / 2, payY + payH + 44);

  ctx.restore();

  const suffix = statusStr === 'fully_paid' ? 'LUNAS' : statusStr === 'dp_paid_50' ? 'DP50' : 'STRUK';
  const filename = `Struk_PoliSoccer_${booking.booking_code || 'Reservasi'}_${suffix}.png`;
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 1.0));
  const dataUrl = canvas.toDataURL('image/png', 1.0);

  return { blob, dataUrl, filename };
}

export async function downloadReceiptPhoto(booking) {
  const { dataUrl, filename } = await generateReceiptPhoto(booking);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return { dataUrl, filename };
}

/**
 * Mobile-friendly receipt share: opens native OS share sheet (WhatsApp, etc.) with PNG file + caption
 * on HTTPS mobile browsers that support Web Share Level 2; falls back to PNG download on desktop.
 */
export async function shareOrDownloadReceiptPhoto(booking, customCaption = '') {
  const { blob, dataUrl, filename } = await generateReceiptPhoto(booking);
  const title = `Struk PoliSoccer ${booking?.booking_code || ''}`.trim();

  try {
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title,
        text: customCaption || `Struk pemesanan lapangan Mini Soccer Polinela (#${booking?.booking_code || '-'}).`,
        files: [file],
      });
      return { shared: true, downloaded: false, filename };
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { shared: false, cancelled: true, filename };
    }
    // Fall through to file download on unsupported devices
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return { shared: false, downloaded: true, filename };
}

export async function shareReceiptPhotoToCustomer(booking) {
  const { blob, dataUrl, filename } = await generateReceiptPhoto(booking);

  const customerName = booking.customer_name || booking.user?.full_name || 'Pelanggan';
  const statusStr = booking.payment_status || booking.status || '';
  const statusText =
    statusStr === 'fully_paid'
      ? 'LUNAS 100%'
      : statusStr === 'dp_paid_50'
        ? 'DP 50% TERKONFIRMASI'
        : 'DIPROSES';
  const startHr = String(booking.start_hour ?? 0).padStart(2, '0');
  const endHr = String(
    booking.end_hour ?? Number(booking.start_hour || 0) + Number(booking.hours_count || 1)
  ).padStart(2, '0');
  const total = Number(booking.total_price || 0);
  const paid =
    statusStr === 'fully_paid'
      ? total
      : Number(booking.paid_amount ?? (statusStr === 'dp_paid_50' ? Math.round(total * 0.5) : 0));
  const remaining = Math.max(0, total - paid);

  const caption =
    `Halo *${customerName}*, berikut struk resmi *PoliSoccer Polinela*:\n\n` +
    `• Kode: *${booking.booking_code || '-'}*\n` +
    `• Status: *${statusText}*\n` +
    `• Jadwal: *${formatDateIndoLong(booking.booking_date)} · ${startHr}:00–${endHr}:00 WIB*\n` +
    (remaining > 0
      ? `• Sisa di Lapangan: *${formatRupiahPlain(remaining)}*\n\nTunjukkan QR pada foto struk ini ke petugas saat pelunasan & check-in. ⚽`
      : `• Sisa: *Rp 0 (LUNAS)*\n\nTunjukkan QR pada foto struk ini saat check-in di lapangan. ⚽`);

  try {
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `Struk PoliSoccer ${booking.booking_code || ''}`,
        text: caption,
        files: [file],
      });
      return { shared: true, filename };
    }
  } catch {
    // Fallback to download + open WA
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  const phone = normalizeWaPhone(booking.whatsapp || booking.user?.phone);
  if (phone) {
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(caption)}`, '_blank', 'noopener,noreferrer');
  }
  return { shared: false, downloaded: true, filename };
}
