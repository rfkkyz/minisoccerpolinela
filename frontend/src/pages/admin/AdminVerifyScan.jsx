import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { adminMenuItems } from './adminMenu';
import { superMenuItems } from '../superadmin/superMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah, formatDateIndo } from '../../utils/format';
import { getErrorMessage } from '../../utils/errorMessage';
import {
  generateReceiptPhoto,
  downloadReceiptPhoto,
  shareReceiptPhotoToCustomer,
} from '../../utils/receiptImage';
import {
  QrCode,
  Camera,
  CameraOff,
  Search,
  CheckCircle2,
  AlertCircle,
  Users,
  Clock,
  Wallet,
  Banknote,
  Share2,
  ImageDown,
  ShieldCheck,
  ImageUp,
} from 'lucide-react';

function extractBookingCode(rawText) {
  const txt = String(rawText || '').trim();
  if (!txt) return '';
  // If QR contains URL like https://.../admin/verifikasi-scan/PS-20261201-0001
  const urlMatch = txt.match(/verifikasi-scan\/([A-Za-z0-9\-_]+)/i);
  if (urlMatch && urlMatch[1]) return urlMatch[1].toUpperCase();
  // Fallback if QR contains raw booking code like PS-20261201-0001
  const codeMatch = txt.match(/(PS-[0-9A-Za-z\-]+)/i);
  if (codeMatch && codeMatch[1]) return codeMatch[1].toUpperCase();
  return txt.toUpperCase();
}

export function AdminVerifyScan() {
  const { code: routeCode } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [codeInput, setCodeInput] = useState(routeCode ? routeCode.toUpperCase() : '');
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Settlement controls
  const [settlementMethod, setSettlementMethod] = useState('cash'); // 'cash' | 'qris'
  const [settling, setSettling] = useState(false);

  // Live HD PNG receipt preview
  const [receiptUrl, setReceiptUrl] = useState('');

  // Camera QR Scanner state
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const [scanningFile, setScanningFile] = useState(false);
  const qrScannerRef = useRef(null);
  const fileInputRef = useRef(null);

  const fetchBookingByCode = async (targetCode) => {
    const clean = extractBookingCode(targetCode);
    if (!clean) return;
    setLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiClient.admin.scanBooking(clean);
      if (res.data) {
        setBooking(res.data);
        setCodeInput(clean);
      }
    } catch (err) {
      setBooking(null);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (routeCode) {
      fetchBookingByCode(routeCode);
    }
  }, [routeCode]);

  // Regenerate live HD PNG Receipt whenever booking updates (DP -> LUNAS!)
  useEffect(() => {
    let mounted = true;
    if (booking) {
      generateReceiptPhoto(booking)
        .then((res) => {
          if (mounted && res?.dataUrl) setReceiptUrl(res.dataUrl);
        })
        .catch(() => {});
    } else {
      setReceiptUrl('');
    }
    return () => {
      mounted = false;
    };
  }, [booking]);

  // Cleanup camera scanner on unmount
  useEffect(() => {
    return () => {
      if (qrScannerRef.current) {
        qrScannerRef.current.stop().catch(() => {});
        qrScannerRef.current = null;
      }
    };
  }, []);

  const startScanner = async () => {
    setScannerError('');
    if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      setScannerError('Kamera membutuhkan koneksi HTTPS. Buka melalui https://polisoccer.web.id atau gunakan tombol "Scan dari Foto".');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScannerError('Browser ini tidak mendukung akses kamera. Gunakan Chrome/Safari atau tombol "Scan dari Foto".');
      return;
    }

    setScannerActive(true);
    setTimeout(async () => {
      try {
        if (qrScannerRef.current) {
          try { await qrScannerRef.current.stop(); } catch {}
          try { qrScannerRef.current.clear(); } catch {}
          qrScannerRef.current = null;
        }

        const scanner = new Html5Qrcode('qr-reader-region', { verbose: false });
        qrScannerRef.current = scanner;

        const config = {
          fps: 15,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.min(260, Math.max(170, Math.floor(minEdge * 0.72)));
            return { width: size, height: size };
          },
          aspectRatio: 1.0,
        };

        const onScanSuccess = async (decodedText) => {
          const code = extractBookingCode(decodedText);
          if (code) {
            await stopScanner();
            navigate(`/admin/verifikasi-scan/${code}`, { replace: true });
            fetchBookingByCode(code);
          }
        };

        // Try rear camera first, then fall back to available camera list / front camera (e.g. laptop webcam)
        try {
          await scanner.start({ facingMode: 'environment' }, config, onScanSuccess, () => {});
        } catch (firstErr) {
          const cameras = await Html5Qrcode.getCameras().catch(() => []);
          if (cameras && cameras.length > 0) {
            const backCam = cameras.find((c) => /back|rear|environment/i.test(c.label || ''));
            const chosenId = (backCam || cameras[0]).id;
            await scanner.start(chosenId, config, onScanSuccess, () => {});
          } else {
            await scanner.start({ facingMode: 'user' }, config, onScanSuccess, () => {});
          }
        }
      } catch (err) {
        const msg = String(err?.message || err || '');
        if (/Permission|NotAllowed/i.test(msg)) {
          setScannerError('Izin kamera ditolak browser. Aktifkan izin kamera di pengaturan situs browser (ikon gembok di address bar), atau gunakan "Scan dari Foto".');
        } else if (/NotFound|DevicesNotFound/i.test(msg)) {
          setScannerError('Kamera tidak ditemukan di perangkat ini. Gunakan tombol "Scan dari Foto" atau ketik Kode Booking.');
        } else {
          setScannerError(`Kamera gagal dibuka (${msg || 'periksa izin kamera'}). Anda tetap bisa menggunakan "Scan dari Foto" atau ketik Kode Booking.`);
        }
        setScannerActive(false);
      }
    }, 180);
  };

  const stopScanner = async () => {
    if (qrScannerRef.current) {
      try {
        await qrScannerRef.current.stop();
      } catch {}
      try {
        qrScannerRef.current.clear();
      } catch {}
      qrScannerRef.current = null;
    }
    setScannerActive(false);
  };

  const handleScanImageFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScannerError('');
    setScanningFile(true);
    try {
      await stopScanner();
      const fileScanner = new Html5Qrcode('qr-file-scanner-hidden', { verbose: false });
      const decodedText = await fileScanner.scanFile(file, false);
      try { fileScanner.clear(); } catch {}
      const code = extractBookingCode(decodedText);
      if (code) {
        navigate(`/admin/verifikasi-scan/${code}`, { replace: true });
        fetchBookingByCode(code);
      } else {
        setScannerError('QR terbaca tetapi kode reservasi tidak dikenali.');
      }
    } catch {
      setScannerError('QR tidak terdeteksi di gambar tersebut. Pastikan gambar struk QR terlihat jelas dan tidak terpotong.');
    } finally {
      setScanningFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleManualSearch = (e) => {
    e.preventDefault();
    const clean = extractBookingCode(codeInput);
    if (!clean) return;
    navigate(`/admin/verifikasi-scan/${clean}`, { replace: true });
    fetchBookingByCode(clean);
  };

  const handleSettleAndCheckIn = async (settleRemaining) => {
    if (!booking) return;
    setSettling(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiClient.admin.settleOrCheckIn({
        booking_code: booking.booking_code,
        settle_remaining: settleRemaining,
        settlement_method: settlementMethod,
      });
      const updated = res.data || res;
      setBooking((prev) => ({
        ...prev,
        ...updated,
        remaining_balance: updated.remaining_balance ?? 0,
      }));
      setSuccessMsg(
        res?.message ||
          (settleRemaining
            ? 'Pelunasan 100% berhasil diverifikasi! Foto Struk LUNAS sudah otomatis diperbarui dan siap dikirim ke WA pemesan.'
            : 'Check-in lapangan berhasil diverifikasi!')
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSettling(false);
    }
  };

  const isSuper = user?.role === 'superadmin';
  const isPending = booking?.payment_status === 'pending_hold';
  const isDp = booking?.payment_status === 'dp_paid_50';
  const isLunas = booking?.payment_status === 'fully_paid';
  const isCancelled = booking?.payment_status === 'expired_cancelled';
  const members = Array.isArray(booking?.members) ? booking.members : [];

  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  const buildReceiptUrl = (rawPath) => {
    if (!rawPath) return null;
    if (/^https?:\/\//i.test(rawPath)) return rawPath;
    const filename = String(rawPath).replace(/^\/+/, '').split('/').pop();
    return `${apiBase}/admin/files/receipts/${filename}`;
  };

  const handleConfirmInitialPayment = async (type) => {
    if (!booking?.id) return;
    setSettling(true);
    setError('');
    setSuccessMsg('');
    try {
      if (type === 'dp') {
        await apiClient.admin.confirmDp(booking.id);
      } else {
        await apiClient.admin.confirmPayment(booking.id);
      }
      await fetchBookingByCode(booking.booking_code);
      setSuccessMsg(
        type === 'dp'
          ? 'DP 50% berhasil dikonfirmasi! Foto Struk DP + QR siap dikirim ke WA pemesan.'
          : 'Pembayaran Lunas 100% berhasil dikonfirmasi! Foto Struk LUNAS + QR siap dikirim ke WA pemesan.'
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSettling(false);
    }
  };

  return (
    <DashboardLayout
      role={isSuper ? 'superadmin' : 'admin'}
      menuItems={isSuper ? superMenuItems : adminMenuItems}
      title="Scan QR, Pelunasan & Check-In"
      user={user}
    >
      <PageHeader
        title="Scan QR, Pelunasan & Check-In"
        highlightWord="Check-In"
        subtitle="Scan QR struk untuk cek keaslian tiket & tim, pelunasan DP 50%, serta Check-In masuk lapangan."
        breadcrumbs={[
          { label: 'BERANDA', path: '/' },
          { label: isSuper ? 'SUPER ADMIN' : 'ADMIN', path: isSuper ? '/superadmin' : '/admin' },
          { label: 'SCAN QR' },
        ]}
      />

      <div className="-mt-6 space-y-6 max-w-5xl pb-12">
        {/* Scanner & Manual Search Card */}
        <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <form onSubmit={handleManualSearch} className="flex-1 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="Ketik Kode Booking (mis. PS-20261201-0001)..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#0F7D55]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="h-11 px-5 rounded-xl bg-[#0F7D55] hover:bg-[#0B6644] text-white font-bold text-xs uppercase tracking-wide cursor-pointer shrink-0 transition-colors"
              >
                {loading ? 'Mencari...' : 'Cari'}
              </button>
            </form>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={scannerActive ? stopScanner : startScanner}
                className={`h-11 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0 ${
                  scannerActive
                    ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                    : 'bg-[#0E3A32] text-white hover:bg-[#0B2D27]'
                }`}
              >
                {scannerActive ? (
                  <>
                    <CameraOff className="w-4 h-4" />
                    <span>Tutup Kamera</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4" />
                    <span>Scan Kamera</span>
                  </>
                )}
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleScanImageFile}
                className="hidden"
              />
              <button
                type="button"
                disabled={scanningFile}
                onClick={() => fileInputRef.current?.click()}
                className="h-11 px-3.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0 bg-emerald-50 text-[#0F7D55] border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50"
              >
                <ImageUp className="w-4 h-4" />
                <span>{scanningFile ? 'Membaca...' : 'Scan Foto'}</span>
              </button>
            </div>
          </div>

          <div id="qr-file-scanner-hidden" className="hidden" />

          {scannerError && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{scannerError}</span>
            </div>
          )}

          {scannerActive && (
            <div className="rounded-2xl overflow-hidden border-2 border-[#0F7D55] bg-black max-w-sm mx-auto">
              <div id="qr-reader-region" className="w-full" />
            </div>
          )}
        </div>

        {/* Alerts */}
        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-semibold flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs sm:text-sm font-semibold flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-[#0F7D55] shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Scanned Booking Result */}
        {booking && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Booking Info, 5 Civitas Members, & Settlement Action */}
            <div className="lg:col-span-7 space-y-5">
              {/* Status & Details Card */}
              <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block">
                      KODE RESERVASI
                    </span>
                    <h3 className="font-mono font-extrabold text-xl sm:text-2xl text-[#0E2A20]">
                      {booking.booking_code}
                    </h3>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase ${
                      isLunas
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : isDp
                        ? 'bg-sky-100 text-sky-800 border border-sky-300'
                        : isCancelled
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}
                  >
                    {isLunas
                      ? 'LUNAS 100%'
                      : isDp
                      ? 'DP 50% (BELUM LUNAS)'
                      : isCancelled
                      ? 'DIBATALKAN / KEDALUWARSA'
                      : 'MENUNGGU VERIFIKASI'}
                  </span>
                </div>

                {/* Date / Cancellation Warning Banner */}
                {isCancelled && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{booking.message || 'Tiket ini telah dibatalkan atau kedaluwarsa dan tidak dapat digunakan.'}</span>
                  </div>
                )}

                {!isCancelled && (booking.is_future || booking.is_past) && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      {booking.is_future
                        ? `Perhatian: Jadwal bermain tiket ini belum tiba (${formatDateIndo(booking.booking_date)}). Check-in hanya aktif pada hari bermain.`
                        : `Perhatian: Jadwal bermain tiket ini sudah berlalu (${formatDateIndo(booking.booking_date)}).`}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
                  <div className="p-3 rounded-xl bg-slate-50">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Pemesan</span>
                    <span className="font-bold text-[#0E2A20]">{booking.customer_name}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">WhatsApp</span>
                    <span className="font-mono font-bold text-[#0E2A20]">{booking.whatsapp}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Tanggal &amp; Jam</span>
                    <span className="font-bold text-[#0E2A20]">
                      {formatDateIndo(booking.booking_date)} · {String(booking.start_hour).padStart(2, '0')}:00–
                      {String(booking.end_hour).padStart(2, '0')}:00
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Kategori Tarif</span>
                    <span className="font-bold uppercase text-[#0F7D55]">{booking.tariff_tier}</span>
                  </div>
                </div>

                {/* Financial Breakdown */}
                <div className="p-4 rounded-2xl bg-[#F2FBF6] border border-emerald-200 space-y-2 text-xs sm:text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Biaya Sewa</span>
                    <span className="font-bold text-[#0E2A20]">{formatRupiah(booking.total_price)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Sudah Dibayar</span>
                    <span className="font-bold text-[#0F7D55]">{formatRupiah(booking.paid_amount)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-emerald-200 text-sm sm:text-base">
                    <span className="font-bold text-[#0E2A20]">Sisa Bayar di Lapangan</span>
                    <span className={`font-extrabold ${booking.remaining_balance > 0 ? 'text-amber-600' : 'text-[#0F7D55]'}`}>
                      {booking.remaining_balance > 0 ? formatRupiah(booking.remaining_balance) : 'Rp 0 (LUNAS)'}
                    </span>
                  </div>
                </div>

                {/* Initial Pending Verification Box (from WA Quick-Link!) */}
                {isPending && (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
                    <div className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                      Menunggu Verifikasi Bukti Pembayaran QRIS
                    </div>

                    {booking.proof_of_payment ? (
                      <div className="rounded-xl overflow-hidden border border-amber-200 bg-slate-900">
                        <img
                          src={buildReceiptUrl(booking.proof_of_payment)}
                          alt="Bukti QRIS"
                          className="w-full max-h-64 object-contain"
                        />
                      </div>
                    ) : (
                      <div className="text-xs text-amber-800">Belum ada bukti QRIS diunggah.</div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={settling}
                        onClick={() => handleConfirmInitialPayment('dp')}
                        className="py-3 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs uppercase cursor-pointer disabled:opacity-50"
                      >
                        Konfirmasi DP 50%
                      </button>
                      <button
                        type="button"
                        disabled={settling}
                        onClick={() => handleConfirmInitialPayment('full')}
                        className="py-3 px-3 rounded-xl bg-[#0F7D55] hover:bg-[#0B6644] text-white font-bold text-xs uppercase cursor-pointer disabled:opacity-50"
                      >
                        Konfirmasi Lunas 100%
                      </button>
                    </div>
                  </div>
                )}

                {/* Settlement / Check-in Action Box */}
                {isDp && (
                  <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-3">
                    <div className="text-xs font-bold text-sky-900 uppercase tracking-wide flex items-center gap-1.5">
                      <Wallet className="w-4 h-4 text-sky-600" />
                      <span>Verifikasi Pelunasan Sisa {formatRupiah(booking.remaining_balance)}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSettlementMethod('cash')}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          settlementMethod === 'cash'
                            ? 'bg-[#0F7D55] text-white border-[#0F7D55]'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        <Banknote className="w-4 h-4" />
                        <span>Tunai di Lapangan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettlementMethod('qris')}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          settlementMethod === 'qris'
                            ? 'bg-[#0F7D55] text-white border-[#0F7D55]'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        <QrCode className="w-4 h-4" />
                        <span>Scan QRIS</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={settling}
                      onClick={() => handleSettleAndCheckIn(true)}
                      className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#0F7D55] to-[#0A6443] hover:from-[#129666] hover:to-[#0C7850] text-white font-extrabold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      <span>
                        {settling
                          ? 'Memproses Pelunasan...'
                          : booking.is_future
                          ? 'Verifikasi Pelunasan Awal 100% (Belum Check-In)'
                          : 'Verifikasi Lunas 100% & Perbarui Struk'}
                      </span>
                    </button>
                  </div>
                )}

                {isLunas && !booking.is_checked_in && (
                  <div className="space-y-2.5">
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium leading-relaxed">
                      Pembayaran sudah <strong>Lunas 100%</strong> saat reservasi (tidak ada sisa tagihan). Fungsi QR di sini untuk validasi keaslian struk, pengecekan data tim, dan Check-In masuk lapangan.
                    </div>
                    {booking.is_today === false ? (
                      <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 text-xs font-semibold flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                        <span>
                          {booking.is_future
                            ? `Tombol Check-In akan aktif pada hari bermain (${formatDateIndo(booking.booking_date)}).`
                            : `Jadwal bermain (${formatDateIndo(booking.booking_date)}) telah lewat.`}
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={settling}
                        onClick={() => handleSettleAndCheckIn(false)}
                        className="w-full py-3 px-4 rounded-xl bg-[#0E3A32] hover:bg-[#092923] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#34D399]" />
                        <span>Konfirmasi Check-In Masuk Lapangan</span>
                      </button>
                    )}
                  </div>
                )}

                {booking.is_checked_in && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0F7D55] shrink-0" />
                    <span>
                      Sudah Check-In pada{' '}
                      {booking.checked_in_at ? new Date(booking.checked_in_at).toLocaleString('id-ID') : '-'} oleh{' '}
                      {booking.checked_in_by || 'Admin'}.
                    </span>
                  </div>
                )}
              </div>

              {/* 5 Civitas Polinela Members Card (for Mahasiswa / Karyawan) */}
              {(booking.tariff_tier === 'mahasiswa' || booking.tariff_tier === 'karyawan' || members.length > 0) && (
                <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-sans font-bold text-sm text-[#0E2A20] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#0F7D55]" />
                      <span>Daftar Anggota Tim Polinela ({members.length} Orang)</span>
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-[#0F7D55]">
                      {members.length >= 5 ? 'Memenuhi Syarat ≥5' : `${members.length}/5`}
                    </span>
                  </div>

                  {members.length === 0 ? (
                    <p className="text-xs text-slate-400">Tidak ada data anggota tim terhubung.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {members.map((m, idx) => (
                        <div key={m.id || idx} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-bold text-[#0E2A20] flex items-center gap-1.5">
                              <span>{idx + 1}. {m.full_name}</span>
                              {m.role_in_team === 'leader' && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                  Ketua
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono truncate">
                              {m.email ? `${m.email} · ` : ''}NPM/NIP: {m.identity_number || '-'}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-600 shrink-0">
                            {m.category}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Live Updated PNG Receipt + 1-Click Send to Customer WA */}
            <div className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-sans font-bold text-sm text-[#0E2A20]">
                  Foto Struk Terbaru ({isLunas ? 'LUNAS 100%' : 'DP 50%'})
                </h4>
              </div>

              {receiptUrl && (
                <div className="rounded-2xl overflow-hidden border border-emerald-200 shadow-xs bg-slate-50">
                  <img
                    src={receiptUrl}
                    alt={`Struk ${booking.booking_code}`}
                    className="w-full h-auto block"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => shareReceiptPhotoToCustomer(booking)}
                  className="w-full py-3 px-4 rounded-xl bg-[#12A150] hover:bg-[#0E8A43] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Kirim Foto Struk {isLunas ? 'LUNAS ' : ''}ke WA Pemesan</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadReceiptPhoto(booking)}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#0B7A3B] border border-emerald-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <ImageDown className="w-4 h-4" />
                  <span>Unduh Foto Struk (.PNG)</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default AdminVerifyScan;
