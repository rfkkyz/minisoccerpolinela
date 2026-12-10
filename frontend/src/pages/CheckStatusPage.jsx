import React, { useState, useEffect } from 'react';
import {
  Search, Calendar, Clock, MapPin, User,
  Printer, ArrowRight, ShieldCheck, Upload, AlertCircle, MessageCircle, Sparkles
} from 'lucide-react';
import { apiClient } from '../api';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { downloadReceiptPhoto } from '../utils/receiptImage';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Timeline } from '../components/ui/Timeline';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { Modal } from '../components/ui/Modal';
import { FileUpload } from '../components/ui/FileUpload';
import { QRISCard } from '../components/ui/QRISCard';
import { Countdown } from '../components/ui/Countdown';
import { formatRupiah, formatDateIndo } from '../utils/format';

export default function CheckStatusPage() {
  const [bookingCode, setBookingCode] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('code') || '';
  });
  const [whatsappDigits, setWhatsappDigits] = useState('');
  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [adminWa, setAdminWa] = useState('6285832303702');

  // Re-upload proof state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [newProofFile, setNewProofFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    apiClient.public.fields()
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.fields) ? res.data.fields : [];
        if (list.length > 0 && list[0].admin_whatsapp) {
          setAdminWa(list[0].admin_whatsapp.replace(/\D/g, '').replace(/^0/, '62'));
        }
      })
      .catch(() => {});
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get('code');
    const wa = urlParams.get('wa') || urlParams.get('whatsapp');
    if (code && wa) {
      setBookingCode(code);
      setWhatsappDigits(wa.slice(-4));
      triggerSearch(code, wa.slice(-4));
    }
  }, []);

  const triggerSearch = async (code, wa) => {
    const cleanCode = (code || '').trim().toUpperCase();
    const cleanWa = (wa || '').trim().replace(/\D/g, '');

    if (!cleanCode || cleanWa.length !== 4) {
      setErrorMsg('Harap masukkan Kode Reservasi lengkap dan tepat 4 digit terakhir nomor WhatsApp pemesan.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setBooking(null);

    try {
      const res = await apiClient.bookings.checkStatus(cleanCode, cleanWa);
      if (res.data) {
        setBooking(res.data);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Data pemesanan tidak ditemukan atau nomor WhatsApp tidak cocok.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    triggerSearch(bookingCode, whatsappDigits);
  };

  const handleReuploadProof = async (e) => {
    e.preventDefault();
    if (!newProofFile || !booking) return;

    setIsUploading(true);
    setUploadError('');
    try {
      const formData = new FormData();
      formData.append('booking_code', booking.booking_code);
      formData.append('whatsapp', whatsappDigits);
      formData.append('proof_of_payment', newProofFile);
      await apiClient.bookings.uploadPayment(formData);
      setUploadSuccess(true);
      setTimeout(() => {
        setShowUploadModal(false);
        setUploadSuccess(false);
        setUploadError('');
        triggerSearch(bookingCode, whatsappDigits);
      }, 1500);
    } catch (err) {
      setUploadError(err.response?.data?.message || err.message || 'Gagal mengunggah bukti pembayaran.');
    } finally {
      setIsUploading(false);
    }
  };

  // Build timeline items from booking data
  const getBookingStatus = (b) => b?.payment_status || b?.status || 'pending_hold';
  const getBookingDate = (b) => b?.booking_date || b?.play_date || null;
  const getBookingTimeRange = (b) => {
    if (b?.start_hour !== undefined && b?.end_hour !== undefined) {
      return `${String(b.start_hour).padStart(2, '0')}:00 - ${String(b.end_hour).padStart(2, '0')}:00 WIB`;
    }
    if (b?.start_time && b?.end_time) {
      return `${b.start_time.slice(0, 5)} - ${b.end_time.slice(0, 5)} WIB`;
    }
    return '-';
  };
  const getBookingPaid = (b) => Number(b?.paid_amount ?? b?.dp_paid ?? 0);
  const getAmountDueNow = (b) => {
    if (!b) return 0;
    const total = Number(b.total_price || 0);
    const paid = getBookingPaid(b);
    const st = getBookingStatus(b);
    if (st === 'pending_hold' && paid === 0) {
      return b.payment_type === 'dp_50' ? Math.round(total * 0.5) : total;
    }
    return Math.max(0, total - paid);
  };

  const getTimelineItems = (b) => {
    if (!b) return [];
    const st = getBookingStatus(b);
    const isCancelled = st === 'cancelled' || st === 'expired_cancelled' || st === 'rejected';

    if (isCancelled) {
      return [
        { title: 'Reservasi Dibuat', description: `Kode: ${b.booking_code}`, status: 'completed' },
        { title: 'Dibatalkan / Kadaluarsa', description: 'Reservasi telah dibatalkan oleh sistem atau admin.', status: 'danger' }
      ];
    }

    const isDp = st === 'dp_paid_50' || st === 'dp_paid';
    const isFully = st === 'fully_paid' || st === 'confirmed';
    const isCompleted = st === 'completed';

    return [
      {
        title: 'Reservasi Dibuat',
        description: 'Menunggu pembayaran QRIS',
        status: 'completed'
      },
      {
        title: 'Pembayaran DP / Lunas QRIS',
        description: isDp ? 'DP 50% telah diterima' : isFully ? 'Pembayaran lunas terkonfirmasi' : 'Unggah bukti pembayaran QRIS',
        status: isDp || isFully || isCompleted ? 'completed' : 'current'
      },
      {
        title: 'Verifikasi WhatsApp Admin',
        description: isDp || isFully || isCompleted ? 'Jadwal terkunci resmi di lapangan' : 'Admin memeriksa pembayaran & konfirmasi WA',
        status: isDp || isFully || isCompleted ? 'completed' : 'upcoming'
      },
      {
        title: 'Pertandingan Selesai',
        description: 'Terima kasih telah menggunakan fasilitas Polinela',
        status: isCompleted ? 'completed' : 'upcoming'
      }
    ];
  };

  return (
    <AuthLayout
      title="Cek Status Reservasi"
      subtitle="Periksa status jadwal bermain, sisa tagihan, dan konfirmasi langsung ke WhatsApp Admin"
      badge="LACAK RESERVASI"
      className={booking ? "max-w-4xl transition-all duration-300" : "max-w-[620px] transition-all duration-300"}
    >
      {/* Search Form */}
      <form onSubmit={handleSearch} className="space-y-4">
        <Input
          label="Kode Booking"
          type="text"
          required
          placeholder="Contoh: POLI-261116-XXXX"
          icon={Search}
          value={bookingCode}
          onChange={(e) => setBookingCode(e.target.value.toUpperCase())}
        />

        <Input
          label="4 Digit Terakhir No. WhatsApp"
          type="text"
          maxLength={4}
          required
          placeholder="Contoh: 1234"
          icon={Search}
          value={whatsappDigits}
          onChange={(e) => setWhatsappDigits(e.target.value.replace(/\D/g, ''))}
          hint="Verifikasi keamanan nomor WhatsApp yang digunakan saat memesan"
        />

        {errorMsg && (
          <div className="p-3.5 rounded-[12px] bg-rose-50 border border-rose-200 text-[var(--danger)] text-xs font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <Button
          type="submit"
          variant="accent"
          size="lg"
          block
          loading={loading}
          icon={<Search className="w-4 h-4" />}
        >
          Lacak Status Pemesanan
        </Button>
      </form>

      {/* Booking Result Card */}
      {booking && (
        <div className="mt-8 pt-6 border-t border-[var(--line)] space-y-6 animate-in fade-in duration-200">
          {/* Header Result */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-[16px] bg-[var(--surface-tint)] border border-[var(--line-strong)]">
            <div>
              <div className="font-mono text-xs text-[var(--ink-3)] uppercase tracking-wider">
                KODE BOOKING
              </div>
              <div className="font-mono text-base sm:text-lg font-bold text-[var(--ink)]">
                {booking.booking_code}
              </div>
            </div>
            <StatusBadge status={getBookingStatus(booking)} />
          </div>

          {/* Proof Status / Rejection / Cancellation Notice */}
          {getBookingStatus(booking) === 'pending_hold' && booking.proof_of_payment && (
            <div className="p-3.5 rounded-[14px] bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Bukti pembayaran QRIS sudah kami terima dan sedang menunggu verifikasi admin.</span>
            </div>
          )}

          {getBookingStatus(booking) === 'pending_hold' && !booking.proof_of_payment && (
            <div className={`p-3.5 rounded-[14px] border text-xs space-y-2 ${booking.cancel_reason ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {booking.cancel_reason
                      ? `Bukti sebelumnya ditolak admin: ${booking.cancel_reason}. Silakan unggah ulang bukti transfer QRIS yang jelas.`
                      : 'Belum ada bukti pembayaran QRIS yang diunggah. Segera unggah bukti sebelum waktu habis.'}
                  </span>
                </div>
                {booking.hold_expires_at && (
                  <Countdown targetDate={booking.hold_expires_at} label="Sisa:" />
                )}
              </div>
            </div>
          )}

          {['cancelled', 'expired_cancelled', 'rejected'].includes(getBookingStatus(booking)) && booking.cancel_reason && (
            <div className="p-3.5 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>Keterangan pembatalan: {booking.cancel_reason}</span>
            </div>
          )}

          {/* Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-[14px] bg-[var(--paper-2)] space-y-1">
              <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">LAPANGAN</span>
              <span className="font-semibold text-[var(--ink)] block">
                {booking.field?.name || booking.field_name || 'Lapangan Utama'}
              </span>
            </div>

            <div className="p-3.5 rounded-[14px] bg-[var(--paper-2)] space-y-1">
              <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">KATEGORI TARIF</span>
              <Chip tier={booking.tariff_tier || 'umum'} size="md" />
            </div>

            <div className="p-3.5 rounded-[14px] bg-[var(--paper-2)] space-y-1">
              <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">TANGGAL MAIN</span>
              <span className="font-semibold text-[var(--ink)] block">
                {getBookingDate(booking) ? formatDateIndo(getBookingDate(booking)) : '-'}
              </span>
            </div>

            <div className="p-3.5 rounded-[14px] bg-[var(--paper-2)] space-y-1">
              <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">WAKTU & DURASI</span>
              <span className="font-semibold text-[var(--ink)] block">
                {getBookingTimeRange(booking)} ({booking.hours_count || 1} Jam)
              </span>
            </div>
          </div>

          {/* Pricing summary */}
          <div className="p-4 rounded-[16px] border border-[var(--line)] bg-[var(--surface)] space-y-2">
            <div className="flex justify-between text-xs text-[var(--ink-2)]">
              <span>Tarif Lapangan:</span>
              <span className="font-mono font-semibold text-[var(--ink)]">{formatRupiah(booking.total_price)}</span>
            </div>
            {getBookingPaid(booking) > 0 && (
              <div className="flex justify-between text-xs text-[var(--accent-strong)]">
                <span>Telah Dibayarkan:</span>
                <span className="font-mono font-bold">-{formatRupiah(getBookingPaid(booking))}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-[var(--ink)] pt-2 border-t border-[var(--line)]">
              <span>Sisa Pembayaran:</span>
              <span className="font-mono text-[var(--danger)]">
                {formatRupiah(Math.max(0, Number(booking.total_price || 0) - getBookingPaid(booking)))}
              </span>
            </div>
          </div>

          {/* Timeline of progress */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className="w-1.5 h-3.5 rounded-full bg-[var(--accent-strong)] shrink-0" />
              <h4 className="font-sans text-xs uppercase tracking-wider text-[var(--ink-2)] font-bold">
                Status Progres Reservasi
              </h4>
            </div>
            <Timeline items={getTimelineItems(booking)} />
          </div>

          {/* WhatsApp Verification & Confirmation Box */}
          <div className="pt-2 space-y-3">
            <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-transparent border border-emerald-500/20 space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-3.5 rounded-full bg-[var(--accent-strong)] shrink-0" />
                <h4 className="font-sans text-xs uppercase tracking-wider text-[var(--ink-2)] font-bold">
                  Verifikasi &amp; Konfirmasi WhatsApp
                </h4>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                Tiket fisik ditiadakan. Seluruh verifikasi pembayaran QRIS dan konfirmasi resmi dilakukan langsung melalui WhatsApp Admin PoliSoccer.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={`https://wa.me/${adminWa}?text=${encodeURIComponent(
                    `Halo Admin PoliSoccer, saya ingin mengecek status reservasi lapangan:\n` +
                    `• Kode Booking: #${booking.booking_code}\n` +
                    `• Lapangan: ${booking.field?.name || booking.field_name || 'Mini Soccer Polinela'}\n` +
                    `• Tanggal Main: ${getBookingDate(booking) ? formatDateIndo(getBookingDate(booking)) : '-'}\n` +
                    `• Jam Main: ${getBookingTimeRange(booking)}\n\n` +
                    `Mohon informasikan status verifikasi jadwal kami. Terima kasih!`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#12A150] hover:bg-[#0E8A43] text-white font-bold text-xs uppercase tracking-wide shadow-sm hover:shadow-md transition-all"
                >
                  <MessageCircle className="w-4 h-4 fill-white" />
                  <span>Chat Admin WhatsApp</span>
                </a>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            {getBookingStatus(booking) === 'pending_hold' && (
              <Button
                variant="accent"
                size="md"
                block
                icon={<Upload className="w-4 h-4" />}
                onClick={() => setShowUploadModal(true)}
              >
                {booking.proof_of_payment ? 'Ganti Bukti QRIS' : 'Unggah Bukti QRIS'}
              </Button>
            )}

            {!['cancelled', 'expired_cancelled', 'rejected'].includes(getBookingStatus(booking)) &&
              (getBookingStatus(booking) !== 'pending_hold' || Boolean(booking.proof_of_payment)) && (
              <Button
                variant="secondary"
                size="md"
                block
                icon={<Printer className="w-4 h-4" />}
                onClick={() => downloadReceiptPhoto(booking)}
              >
                Unduh Foto Struk (.PNG + QR)
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Upload Proof Modal via QRIS */}
      <Modal
        isOpen={showUploadModal}
        onClose={() => {
          setShowUploadModal(false);
          setUploadError('');
        }}
        title="Pembayaran QRIS & Unggah Bukti"
        subtitle={`Reservasi #${booking?.booking_code}`}
      >
        <form onSubmit={handleReuploadProof} className="space-y-4">
          <p className="text-xs text-[var(--ink-2)] leading-relaxed">
            {booking?.payment_type === 'dp_50'
              ? 'Scan barcode QRIS resmi Polinela untuk pembayaran DP 50%, lalu unggah screenshot bukti pembayaran.'
              : 'Silakan scan barcode QRIS resmi Polinela di bawah ini menggunakan m-banking atau e-wallet Anda, lalu unggah screenshot bukti pembayaran.'}
          </p>

          <QRISCard
            amount={getAmountDueNow(booking)}
            bookingCode={booking?.booking_code}
          />

          <FileUpload
            accept="image/*,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
            maxSizeMB={5}
            selectedFile={newProofFile}
            onFileSelected={(file) => {
              setNewProofFile(file);
              setUploadError('');
            }}
          />

          {uploadError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadSuccess && (
            <p className="text-xs font-semibold text-[var(--accent-strong)] text-center">
              ✓ Bukti QRIS berhasil dikirim! Memperbarui status...
            </p>
          )}

          <div className="flex justify-end gap-3 pt-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setShowUploadModal(false);
                setUploadError('');
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="accent"
              loading={isUploading}
              disabled={!newProofFile}
            >
              Kirim Bukti QRIS
            </Button>
          </div>
        </form>
      </Modal>
    </AuthLayout>
  );
}
