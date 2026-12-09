import React, { useState, useEffect } from 'react';
import QRCode from 'react-qr-code';
import { formatRupiah } from '../../utils/format';
import { apiClient } from '../../api';
import { Smartphone, ShieldCheck, Download } from 'lucide-react';

export function QRISCard({ 
  amount, 
  bookingCode = '', 
  merchantName = '', 
  nmid = '',
  qrisImage = null
}) {
  const [customQrisPath, setCustomQrisPath] = useState(qrisImage);
  const [resolvedMerchantName, setResolvedMerchantName] = useState(merchantName || 'POLISOCCER POLINELA');
  const [resolvedNmid, setResolvedNmid] = useState(nmid || 'ID1020240987123');

  useEffect(() => {
    if (merchantName) setResolvedMerchantName(merchantName);
    if (nmid) setResolvedNmid(nmid);
    if (qrisImage !== undefined && qrisImage !== null) {
      setCustomQrisPath(qrisImage);
    }

    apiClient.public.fields()
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.fields) ? res.data.fields : [];
        if (list.length > 0) {
          const first = list[0];
          if ((qrisImage === undefined || qrisImage === null) && first.qris_image_path) {
            setCustomQrisPath(first.qris_image_path);
          }
          if (!merchantName && first.merchant_name) {
            setResolvedMerchantName(first.merchant_name);
          }
          if (!nmid && first.merchant_nmid) {
            setResolvedNmid(first.merchant_nmid);
          }
        }
      })
      .catch(() => {});
  }, [qrisImage, merchantName, nmid]);

  const backendOrigin = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');
  const resolvedQrisUrl = customQrisPath
    ? (customQrisPath.startsWith('http') ? customQrisPath : `${backendOrigin}${customQrisPath}`)
    : null;

  // Construct dynamic QR string simulating national QRIS standard format
  const qrData = `00020101021226600016ID.CO.QRIS.WWW01189360099900000000000215${resolvedNmid}0303UME51440014ID.LINKAJA.WWW0118936009990000000000520458125303360540${amount ? String(amount) : '0'}5802ID59${String(resolvedMerchantName.length).padStart(2, '0')}${resolvedMerchantName}6013BANDAR LAMPUNG61053514462${String((bookingCode || 'POLI').length + 4).padStart(2, '0')}0703${bookingCode || 'POLI'}6304A1B2`;

  const handleDownloadQR = () => {
    if (resolvedQrisUrl) {
      window.open(resolvedQrisUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const svg = document.getElementById('qris-svg-code');
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width + 40;
      canvas.height = img.height + 40;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 20, 20);
      const pngFile = canvas.toDataURL('image/png');
      const downloadLink = document.createElement('a');
      downloadLink.download = `QRIS-POLISOCCER-${bookingCode || 'PAY'}.png`;
      downloadLink.href = `${pngFile}`;
      downloadLink.click();
    };
    img.src = `data:image/svg+xml;base64,${btoa(svgData)}`;
  };

  return (
    <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border-2 border-emerald-500/30 bg-white p-5 sm:p-6 shadow-[0_10px_35px_rgba(18,161,80,0.12)] space-y-4">
      {/* Decorative top header styled after National QRIS banner */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#ED1C24] text-white px-2.5 py-1 rounded font-extrabold text-[12px] tracking-wider shadow-xs">
            <span>QRIS</span>
          </div>
          <span className="text-[11px] font-bold text-slate-700 tracking-tight uppercase">
            Standar Pembayaran Nasional
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-emerald-800 font-bold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
          <ShieldCheck className="w-3.5 h-3.5 text-[#12A150]" />
          <span>RESMI POLINELA</span>
        </div>
      </div>

      {/* Merchant Title & NMID */}
      <div className="text-center space-y-0.5">
        <h4 className="font-sans font-extrabold text-base sm:text-lg text-[#0E2A20] tracking-tight">
          {resolvedMerchantName}
        </h4>
        <p className="text-[11px] font-medium text-slate-500 font-mono">
          NMID: <span className="text-slate-700 font-semibold">{resolvedNmid}</span>
        </p>
      </div>

      {/* QR Code Container (Official Uploaded Image OR Generated QR) */}
      <div className="flex flex-col items-center justify-center py-2">
        <div className="p-4 bg-white rounded-2xl border-2 border-slate-200/90 shadow-md flex items-center justify-center">
          {resolvedQrisUrl ? (
            <img
              src={resolvedQrisUrl}
              alt="QRIS Resmi Polinela"
              className="max-h-64 w-auto object-contain rounded-lg"
            />
          ) : (
            <QRCode
              id="qris-svg-code"
              value={qrData}
              size={190}
              level="M"
              className="rounded"
            />
          )}
        </div>
        <p className="text-[11px] font-semibold text-slate-600 mt-2.5 flex items-center gap-1">
          <Smartphone className="w-3.5 h-3.5 text-[#12A150]" />
          <span>Pindai menggunakan aplikasi E-Wallet atau Mobile Banking</span>
        </p>
      </div>

      {/* Nominal Tag */}
      {amount && (
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50/50 to-emerald-50 p-3.5 rounded-xl border border-emerald-200/80 text-center space-y-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            TOTAL YANG HARUS DIBAYAR (SCAN QRIS)
          </span>
          <div className="text-2xl sm:text-3xl font-extrabold font-sans text-[#0B7A3B] tracking-tight">
            {formatRupiah(amount)}
          </div>
          <span className="text-[10px] text-slate-500">
            Pastikan nominal yang Anda masukkan sesuai saat melakukan scan QRIS
          </span>
        </div>
      )}

      {/* Supported Payment Logos / Apps */}
      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 text-[10px] text-slate-500 font-semibold font-sans">
        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">GoPay</span>
        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">OVO</span>
        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">DANA</span>
        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">ShopeePay</span>
        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">BCA</span>
        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">Livin</span>
        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">BRImo</span>
        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">BSI</span>
      </div>

      {/* Action Download QR */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={handleDownloadQR}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-xs font-semibold text-slate-700 hover:text-[#0B7A3B] transition-all cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Simpan / Unduh Gambar QRIS</span>
        </button>
      </div>
    </div>
  );
}

export default QRISCard;
