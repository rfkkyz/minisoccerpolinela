import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { userMenuItems } from './userMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah, formatDate, formatDateIndo } from '../../utils/format';
import { getErrorMessage } from '../../utils/errorMessage';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Chip } from '../../components/ui/Chip';
import { Tabs } from '../../components/ui/Tabs';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { FileUpload } from '../../components/ui/FileUpload';
import { Countdown } from '../../components/ui/Countdown';
import { 
  Calendar, Clock, Upload, XCircle, 
  PlusCircle, MessageCircle, ImageDown, AlertCircle, ShieldCheck
} from 'lucide-react';
import { QRISCard } from '../../components/ui/QRISCard';
import { downloadReceiptPhoto } from '../../utils/receiptImage';

export function UserBookings() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('active'); // 'active' | 'pending' | 'completed'
  const [adminWa, setAdminWa] = useState('6285832303702');
  const [feedback, setFeedback] = useState(null);

  // Re-upload proof modal state
  const [uploadModalBooking, setUploadModalBooking] = useState(null);
  const [proofFile, setProofFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  // Cancel Confirmation state
  const [cancelModalBooking, setCancelModalBooking] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  const fetchBookings = () => {
    setLoading(true);
    apiClient.user.getBookings()
      .then((res) => {
        const items = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.bookings)
            ? res.data.bookings
            : Array.isArray(res.data?.data)
              ? res.data.data
              : [];
        setBookings(items);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchBookings();
    apiClient.public.fields()
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.fields) ? res.data.fields : [];
        if (list.length > 0 && list[0].admin_whatsapp) {
          setAdminWa(list[0].admin_whatsapp.replace(/\D/g, '').replace(/^0/, '62'));
        }
      })
      .catch(() => {});
  }, []);

  const handleUploadProof = async (e) => {
    e.preventDefault();
    if (!proofFile || !uploadModalBooking) return;
    setIsUploading(true);
    setFeedback(null);

    try {
      const targetBooking = uploadModalBooking;
      const formData = new FormData();
      formData.append('booking_code', targetBooking.booking_code);
      formData.append('proof_of_payment', proofFile);
      await apiClient.bookings.uploadPayment(formData);
      setUploadModalBooking(null);
      setProofFile(null);
      fetchBookings();
      setFeedback({
        type: 'success',
        text: `Bukti pembayaran #${targetBooking.booking_code} berhasil dikirim dan sedang menunggu verifikasi admin.`
      });
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setIsUploading(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!cancelModalBooking) return;
    setIsCancelling(true);
    setFeedback(null);

    try {
      await apiClient.user.cancelBooking(cancelModalBooking.id, cancelReason);
      setFeedback({
        type: 'success',
        text: `Booking #${cancelModalBooking.booking_code} berhasil dibatalkan.`
      });
      setCancelModalBooking(null);
      setCancelReason('');
      fetchBookings();
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setIsCancelling(false);
    }
  };

  const safeBookings = Array.isArray(bookings) ? bookings : [];

  const getBookingStatus = (b) => b.payment_status || b.status || 'pending_hold';

  const getStatusLabelIndo = (st) => {
    if (st === 'fully_paid' || st === 'confirmed') return 'Lunas 100%';
    if (st === 'dp_paid_50' || st === 'dp_paid') return 'DP 50% (Terkonfirmasi)';
    if (st === 'pending_hold' || st === 'pending') return 'Menunggu Verifikasi Pembayaran';
    if (st === 'expired_cancelled' || st === 'cancelled' || st === 'rejected') return 'Dibatalkan / Kedaluwarsa';
    return 'Selesai';
  };

  const getAmountDueNow = (b) => {
    if (!b) return 0;
    const total = Number(b.total_price || 0);
    const paid = Number(b.paid_amount || 0);
    const st = getBookingStatus(b);
    if ((st === 'pending_hold' || st === 'pending') && paid === 0) {
      return b.payment_type === 'dp_50' ? Math.round(total * 0.5) : total;
    }
    return Math.max(0, total - paid);
  };

  const canSelfCancelBooking = (b) => {
    if (!b || b.is_invited_member || b.is_checked_in) return false;
    const st = getBookingStatus(b);
    if (st === 'expired_cancelled' || st === 'cancelled' || st === 'completed') return false;
    const bookingDate = b.booking_date || b.play_date;
    const startHour = b.start_hour !== undefined ? Number(b.start_hour) : 0;
    if (!bookingDate) return st === 'pending_hold' || st === 'pending';
    const matchTime = new Date(`${String(bookingDate).slice(0, 10)}T${String(startHour).padStart(2, '0')}:00:00+07:00`).getTime();
    const diffHours = (matchTime - Date.now()) / (1000 * 3600);
    if (diffHours <= 0) return false;
    if (st === 'pending_hold' || st === 'pending') return true;
    return diffHours >= 24;
  };

  const filteredBookings = safeBookings.filter((b) => {
    const s = getBookingStatus(b);
    if (activeTab === 'pending') {
      return s === 'pending_hold' || s === 'pending';
    }
    if (activeTab === 'completed') {
      return s === 'completed' || s === 'cancelled' || s === 'expired_cancelled' || s === 'rejected';
    }
    // 'active' (default)
    return s === 'confirmed' || s === 'fully_paid' || s === 'dp_paid_50' || s === 'dp_paid';
  });

  const tabOptions = [
    { id: 'active', label: 'Terkonfirmasi / DP', badge: safeBookings.filter(b => ['confirmed', 'fully_paid', 'dp_paid_50', 'dp_paid'].includes(getBookingStatus(b))).length },
    { id: 'pending', label: 'Menunggu Verifikasi', badge: safeBookings.filter(b => ['pending_hold', 'pending'].includes(getBookingStatus(b))).length },
    { id: 'completed', label: 'Selesai & Batal', badge: safeBookings.filter(b => ['completed', 'cancelled', 'expired_cancelled', 'rejected'].includes(getBookingStatus(b))).length }
  ];

  return (
    <DashboardLayout
      role="user"
      menuItems={userMenuItems}
    >
      <PageHeader
        title="Daftar Reservasi Saya"
        highlightWord="Reservasi"
        subtitle="Kelola pesanan aktif, unggah bukti pembayaran QRIS, dan konfirmasi langsung ke WhatsApp Admin"
        breadcrumbs={[
          { label: 'BERANDA', path: '/' },
          { label: 'DASHBOARD', path: '/dashboard' },
          { label: 'PESANAN AKTIF' }
        ]}
        actions={
          <Button
            variant="accent"
            size="md"
            icon={<PlusCircle className="w-4 h-4" />}
            onClick={() => navigate('/dashboard/booking')}
          >
            Pesan Lapangan
          </Button>
        }
      />

      <div className="-mt-6 space-y-6">
        {feedback && (
          <div className={`p-3.5 rounded-[14px] border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}>
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="text-[11px] underline cursor-pointer">Tutup</button>
          </div>
        )}

        {/* Tabs Segmented Pills */}
        <div className="flex justify-between items-center flex-wrap gap-4">
          <Tabs
            tabs={tabOptions}
            activeTab={activeTab}
            onChange={(tabId) => setActiveTab(tabId)}
          />
        </div>

        {/* Bookings Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Skeleton variant="rect" className="h-56" />
            <Skeleton variant="rect" className="h-56" />
          </div>
        ) : filteredBookings.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="Tidak Ada Reservasi Ditemukan"
            description={
              activeTab === 'pending'
                ? 'Tidak ada pesanan yang sedang menunggu pembayaran.'
                : activeTab === 'completed'
                ? 'Belum ada riwayat pertandingan selesai.'
                : 'Anda belum memiliki pesanan lapangan aktif.'
            }
            actionLabel="Pesan Jadwal Baru"
            onAction={() => navigate('/dashboard/booking')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredBookings.map((b) => {
              const st = getBookingStatus(b);
              const isPending = st === 'pending_hold' || st === 'pending';
              const isDp = st === 'dp_paid_50' || st === 'dp_paid';
              const isCancelled = st === 'expired_cancelled' || st === 'cancelled' || st === 'rejected';
              const hasProof = Boolean(b.proof_of_payment);
              const isOwner = !b.is_invited_member;
              const canCancel = canSelfCancelBooking(b);
              const bookingDate = b.booking_date || b.play_date;
              const startHour = b.start_hour !== undefined ? b.start_hour : (b.start_time ? parseInt(b.start_time, 10) : 8);
              const endHour = b.end_hour !== undefined ? b.end_hour : (b.end_time ? parseInt(b.end_time, 10) : (startHour + (b.hours_count || 1)));

              return (
                <div
                  key={b.id}
                  className="bg-[var(--surface)] rounded-[24px] border border-[var(--line)] shadow-sm p-6 flex flex-col justify-between space-y-5 hover:border-[var(--line-strong)] hover:shadow-md transition-all"
                >
                  <div>
                    {/* Header: Code & Status Badge */}
                    <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[var(--line)]">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block tracking-wider">
                            KODE BOOKING
                          </span>
                          {b.is_invited_member && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-sans text-[10px] font-bold">
                              Anggota Tim
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-base font-bold text-[var(--ink)]">
                          {b.booking_code}
                        </span>
                      </div>
                      <StatusBadge status={st} hasProof={hasProof} />
                    </div>

                    {/* Pending Proof Status / Countdown / Rejection Banner */}
                    {isPending && hasProof && (
                      <div className="mb-4 p-3 rounded-[12px] bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-2 text-xs font-semibold">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Bukti pembayaran QRIS sudah dikirim — sedang menunggu verifikasi admin.</span>
                      </div>
                    )}

                    {isPending && !hasProof && (
                      <div className={`mb-4 p-3 rounded-[12px] border text-xs space-y-1.5 ${b.cancel_reason ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                        {b.cancel_reason && (
                          <div className="flex items-start gap-1.5 font-semibold">
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <span>Bukti ditolak admin: {b.cancel_reason}</span>
                          </div>
                        )}
                        {(b.hold_expires_at || b.expires_at) && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold">BATAS UNGGAH BUKTI:</span>
                            <Countdown targetDate={b.hold_expires_at || b.expires_at} label="" onExpire={fetchBookings} />
                          </div>
                        )}
                      </div>
                    )}

                    {isCancelled && b.cancel_reason && (
                      <div className="mb-4 p-3 rounded-[12px] bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2 text-xs font-semibold">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>Alasan: {b.cancel_reason}</span>
                      </div>
                    )}

                    {/* Details Grid */}
                    <div className="grid grid-cols-2 gap-3 text-xs mb-4">
                      <div className="p-3 rounded-[12px] bg-[var(--paper-2)] space-y-0.5">
                        <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">LAPANGAN</span>
                        <span className="font-semibold text-[var(--ink)] block truncate">
                          {b.field_name || b.field?.name || 'Lapangan Utama'}
                        </span>
                      </div>

                      <div className="p-3 rounded-[12px] bg-[var(--paper-2)] space-y-0.5">
                        <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">TARIF</span>
                        <Chip tier={b.tariff_tier || 'umum'} />
                      </div>

                      <div className="p-3 rounded-[12px] bg-[var(--paper-2)] space-y-0.5">
                        <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">TANGGAL MAIN</span>
                        <span className="font-semibold text-[var(--ink)] block">
                          {bookingDate ? formatDateIndo(bookingDate) : '-'}
                        </span>
                      </div>

                      <div className="p-3 rounded-[12px] bg-[var(--paper-2)] space-y-0.5">
                        <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">JAM MAIN</span>
                        <span className="font-semibold text-[var(--ink)] block">
                          {String(startHour).padStart(2, '0')}:00 - {String(endHour).padStart(2, '0')}:00 WIB
                        </span>
                      </div>
                    </div>

                    {/* Pricing summary */}
                    <div className="p-3.5 rounded-[14px] bg-[var(--surface-tint)] border border-[var(--line-strong)] text-xs space-y-1">
                      <div className="flex justify-between text-[var(--ink-2)]">
                        <span>Total Tagihan:</span>
                        <span className="font-mono font-bold text-[var(--ink)]">{formatRupiah(b.total_price)}</span>
                      </div>
                      {isDp && (
                        <div className="flex justify-between text-[var(--danger)]">
                          <span>Sisa di Lapangan:</span>
                          <span className="font-mono font-bold">
                            {formatRupiah(Math.max(0, Number(b.total_price) - Number(b.paid_amount || b.dp_paid || 0)))}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--line)]">
                    {/* Download Photo Receipt (.PNG) for Confirmed Bookings */}
                    {(st === 'fully_paid' || st === 'confirmed' || isDp) && (
                      <button
                        type="button"
                        onClick={() => downloadReceiptPhoto(b)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F7D55] hover:bg-[#0B6644] text-white font-bold text-xs transition-colors cursor-pointer"
                      >
                        <ImageDown className="w-3.5 h-3.5" />
                        <span>Unduh Foto Struk</span>
                      </button>
                    )}

                    {/* WhatsApp Confirmation button */}
                    <a
                      href={`https://wa.me/${adminWa}?text=${encodeURIComponent(
                        `Halo Admin PoliSoccer Polinela, saya ingin menanyakan status reservasi lapangan:\n` +
                        `• Kode Booking: #${b.booking_code}\n` +
                        `• Lapangan: ${b.field_name || b.field?.name || 'Mini Soccer Polinela'}\n` +
                        `• Jadwal: ${formatDate(b.booking_date)} (${String(startHour).padStart(2, '0')}:00 - ${String(endHour).padStart(2, '0')}:00 WIB)\n` +
                        `• Status Saat Ini: ${getStatusLabelIndo(st)}\n\n` +
                        `Mohon informasinya. Terima kasih!`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#0B7A3B] border border-emerald-300 font-bold text-xs transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 fill-[#0B7A3B]" />
                      <span>Konfirmasi WA</span>
                    </a>

                    {/* If pending & owner, upload/replace proof */}
                    {isPending && isOwner && (
                      <Button
                        variant="accent"
                        size="sm"
                        block
                        icon={<Upload className="w-4 h-4" />}
                        onClick={() => setUploadModalBooking(b)}
                      >
                        {hasProof ? 'Ganti Bukti QRIS' : 'Unggah Bukti QRIS'}
                      </Button>
                    )}

                    {/* Self-cancel button for owner (pending anytime before start; confirmed >= 24h before start) */}
                    {canCancel && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-[var(--danger)] hover:bg-rose-50"
                        onClick={() => setCancelModalBooking(b)}
                      >
                        Batalkan
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload Proof Modal via QRIS */}
      {uploadModalBooking && (
        <Modal
          isOpen={!!uploadModalBooking}
          onClose={() => setUploadModalBooking(null)}
          title="Pembayaran QRIS & Bukti Pembayaran"
          subtitle={`Kode: #${uploadModalBooking.booking_code}`}
        >
          <form onSubmit={handleUploadProof} className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              {uploadModalBooking?.payment_type === 'dp_50'
                ? 'Scan barcode QRIS di bawah ini untuk pembayaran DP 50%, kemudian unggah tangkapan layar bukti pembayarannya.'
                : 'Scan barcode QRIS di bawah ini melalui aplikasi m-banking atau e-wallet, kemudian unggah tangkapan layar bukti pembayarannya.'}
            </p>

            <QRISCard 
              amount={getAmountDueNow(uploadModalBooking)} 
              bookingCode={uploadModalBooking?.booking_code} 
            />

            <FileUpload
              accept="image/*,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
              maxSizeMB={5}
              selectedFile={proofFile}
              onFileSelected={(file) => setProofFile(file)}
            />

            <div className="flex justify-end gap-3 pt-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setUploadModalBooking(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="accent"
                loading={isUploading}
                disabled={!proofFile}
              >
                Kirim Bukti QRIS
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Cancel Confirmation Dialog */}
      {cancelModalBooking && (
        <ConfirmDialog
          isOpen={!!cancelModalBooking}
          onClose={() => setCancelModalBooking(null)}
          onConfirm={handleCancelBooking}
          title="Batalkan Reservasi?"
          message={`Apakah Anda yakin ingin membatalkan pesanan #${cancelModalBooking.booking_code}? Slot lapangan akan otomatis dilepaskan kembali ke publik.`}
          confirmLabel="Ya, Batalkan"
          cancelLabel="Kembali"
          variant="danger"
          loading={isCancelling}
        />
      )}
    </DashboardLayout>
  );
}

export default UserBookings;
