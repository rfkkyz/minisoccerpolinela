import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { adminMenuItems } from './adminMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah, formatDate, formatHourRange } from '../../utils/format';
import { getErrorMessage } from '../../utils/errorMessage';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Chip } from '../../components/ui/Chip';
import { Table } from '../../components/ui/Table';
import { Drawer } from '../../components/ui/Drawer';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Tabs } from '../../components/ui/Tabs';
import { Input } from '../../components/ui/Input';
import { 
  Search, PlusCircle, CheckCircle2, Phone, 
  MessageCircle, ImageDown, Share2, CalendarClock, AlertCircle
} from 'lucide-react';
import { generateReceiptPhoto, downloadReceiptPhoto, shareReceiptPhotoToCustomer } from '../../utils/receiptImage';

export function AdminReservations() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState([]);
  const [fields, setFields] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Selected Booking for Drawer
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Reschedule Modal State
  const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false);
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const [rescheduleError, setRescheduleError] = useState('');
  const [rescheduleForm, setRescheduleForm] = useState({
    booking_date: '',
    start_hour: 16,
    duration: 1,
    reason: ''
  });

  // Action states
  const [actionLoading, setActionLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelInput, setShowCancelInput] = useState(false);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (drawerOpen && selectedBooking) {
      setReceiptPreviewUrl('');
      generateReceiptPhoto(selectedBooking)
        .then((res) => {
          if (active && res?.dataUrl) setReceiptPreviewUrl(res.dataUrl);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [drawerOpen, selectedBooking]);

  const fetchBookings = () => {
    setLoading(true);
    const params = statusFilter === 'all' ? {} : { status: statusFilter };
    apiClient.admin.getBookings(params)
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
  }, [statusFilter]);

  useEffect(() => {
    apiClient.public.fields()
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.fields) ? res.data.fields : [];
        if (list.length > 0) setFields(list);
      })
      .catch(() => {});
  }, []);

  // Handle URL query for direct lookup
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const code = params.get('code');
    if (code && bookings.length > 0) {
      const match = bookings.find(b => b.booking_code === code);
      if (match) {
        setSelectedBooking(match);
        setDrawerOpen(true);
      }
    }
  }, [location.search, bookings]);

  const buildPrivateFileUrl = (rawPath, defaultType) => {
    if (!rawPath) return '';
    if (String(rawPath).startsWith('http')) return rawPath;
    const clean = String(rawPath).replace(/^\/?uploads\//, '').replace(/^\/+/, '');
    if (clean.startsWith('receipts/') || clean.startsWith('identity/')) {
      return `/api/admin/files/${clean}`;
    }
    return `/api/admin/files/${defaultType}/${clean}`;
  };

  const openDrawer = (booking) => {
    setSelectedBooking(booking);
    setShowRejectInput(false);
    setShowCancelInput(false);
    setRejectReason('');
    setCancelReason('');
    setActionFeedback(null);
    setDrawerOpen(true);
  };

  // Helper to automatically open Customer WhatsApp with official confirmation message
  const openCustomerWhatsAppConfirmation = (bookingObj, confirmedType = 'Lunas 100%') => {
    if (!bookingObj?.whatsapp) return;
    const customerWa = String(bookingObj.whatsapp).replace(/\D/g, '').replace(/^0/, '62');
    if (!customerWa) return;

    const total = Number(bookingObj.total_price || 0);
    const paid = confirmedType === 'DP 50%' ? Math.round(total * 0.5) : total;
    const remaining = Math.max(0, total - paid);

    const waText = encodeURIComponent(
      `Halo ${bookingObj.customer_name}, kami dari Admin PoliSoccer Polinela mengonfirmasi reservasi lapangan Anda:\n\n` +
      `• Kode Booking: #${bookingObj.booking_code}\n` +
      `• Lapangan: ${bookingObj.field?.name || bookingObj.field_name || 'Lapangan Mini Soccer Polinela'}\n` +
      `• Tanggal Main: ${formatDate(bookingObj.booking_date)}\n` +
      `• Jam Main: ${formatHourRange(bookingObj.start_hour, bookingObj.end_hour)} WIB\n` +
      `• Status Verifikasi: RESMI TERKONFIRMASI (${confirmedType})\n` +
      `• Nominal Terverifikasi: ${formatRupiah(paid)}\n` +
      (remaining > 0 ? `• Sisa Pelunasan di Lapangan: ${formatRupiah(remaining)}\n\n` : `\n`) +
      `Jadwal Anda sudah terkunci resmi di sistem kami. Silakan tunjukkan pesan WhatsApp ini kepada petugas saat tiba di lapangan. Terima kasih!`
    );
    window.open(`https://wa.me/${customerWa}?text=${waText}`, '_blank', 'noopener,noreferrer');
  };

  // Actions
  const handleConfirmDp = async () => {
    if (!selectedBooking) return;
    setActionLoading(true);
    setActionFeedback(null);
    const targetBooking = selectedBooking;
    try {
      await apiClient.admin.confirmDp(targetBooking.id);
      fetchBookings();
      setDrawerOpen(false);
      openCustomerWhatsAppConfirmation(targetBooking, 'DP 50%');
    } catch (err) {
      setActionFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmFull = async (bookingParam = null) => {
    const targetBooking = bookingParam || selectedBooking;
    if (!targetBooking) return;
    setActionLoading(true);
    setActionFeedback(null);
    try {
      await apiClient.admin.confirmPayment(targetBooking.id);
      fetchBookings();
      setDrawerOpen(false);
      openCustomerWhatsAppConfirmation(targetBooking, 'Lunas 100%');
    } catch (err) {
      setActionFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectProof = async () => {
    if (!selectedBooking) return;
    if (!rejectReason.trim()) {
      setActionFeedback({ type: 'error', message: 'Harap isi alasan penolakan bukti bayar.' });
      return;
    }
    setActionLoading(true);
    setActionFeedback(null);
    try {
      await apiClient.admin.rejectProof(selectedBooking.id, { reason: rejectReason.trim() });
      fetchBookings();
      setDrawerOpen(false);
    } catch (err) {
      setActionFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!selectedBooking) return;
    setActionLoading(true);
    setActionFeedback(null);
    try {
      await apiClient.admin.cancelBooking(
        selectedBooking.id,
        cancelReason.trim() || 'Dibatalkan oleh Pengelola Lapangan'
      );
      fetchBookings();
      setDrawerOpen(false);
    } catch (err) {
      setActionFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerifyIdentity = async (verified, changeToUmum = false) => {
    if (!selectedBooking) return;
    setActionLoading(true);
    setActionFeedback(null);
    try {
      if (changeToUmum) {
        await apiClient.admin.changeToUmum(selectedBooking.id, { reason: 'Dokumen identitas tidak valid / tidak sesuai' });
      } else {
        await apiClient.admin.verifyIdentity(selectedBooking.id, {
          status: verified ? 'verified' : 'rejected'
        });
      }
      fetchBookings();
      setDrawerOpen(false);
    } catch (err) {
      setActionFeedback({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setActionLoading(false);
    }
  };

  const openRescheduleModal = (bookingObj) => {
    if (!bookingObj) return;
    const dur = Math.max(1, Math.min(3, parseInt(bookingObj.hours_count, 10) || (Number(bookingObj.end_hour) - Number(bookingObj.start_hour)) || 1));
    setRescheduleForm({
      booking_date: bookingObj.booking_date || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()),
      start_hour: Number(bookingObj.start_hour ?? 16),
      duration: dur,
      reason: ''
    });
    setRescheduleError('');
    setRescheduleModalOpen(true);
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBooking) return;
    setRescheduleLoading(true);
    setRescheduleError('');
    try {
      const startHr = Number(rescheduleForm.start_hour);
      const endHr = startHr + Number(rescheduleForm.duration);
      const res = await apiClient.admin.rescheduleBooking(selectedBooking.id, {
        booking_date: rescheduleForm.booking_date,
        start_hour: startHr,
        end_hour: endHr,
        reason: rescheduleForm.reason.trim() || 'Geser jadwal oleh Admin'
      });
      const updated = res?.data || {
        ...selectedBooking,
        booking_date: rescheduleForm.booking_date,
        start_hour: startHr,
        end_hour: endHr,
        hours_count: Number(rescheduleForm.duration)
      };
      setSelectedBooking((prev) => (prev ? { ...prev, ...updated } : prev));
      setRescheduleModalOpen(false);
      setActionFeedback({
        type: 'success',
        message: res?.message || `Jadwal berhasil digeser ke ${rescheduleForm.booking_date} (${String(startHr).padStart(2, '0')}:00–${String(endHr).padStart(2, '0')}:00 WIB).`
      });
      fetchBookings();
    } catch (err) {
      setRescheduleError(getErrorMessage(err));
    } finally {
      setRescheduleLoading(false);
    }
  };

  const safeBookings = Array.isArray(bookings) ? bookings : [];

  const filteredBookings = safeBookings.filter((b) => {
    return (b.booking_code || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (b.customer_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (b.whatsapp || '').includes(searchTerm);
  });

  const columns = [
    {
      header: 'KODE BOOKING',
      accessor: 'booking_code',
      render: (row) => (
        <span className="font-mono font-bold text-xs text-[var(--accent-strong)]">
          {row.booking_code}
        </span>
      ),
    },
    {
      header: 'PENYEWA',
      accessor: 'customer_name',
      render: (row) => (
        <div className="text-xs font-mono">
          <div className="font-bold text-[var(--text)]">{row.customer_name}</div>
          <div className="text-slate-400">{row.whatsapp} • {row.tariff_tier || row.category}</div>
        </div>
      ),
    },
    {
      header: 'JADWAL MAIN',
      accessor: 'booking_date',
      render: (row) => (
        <div className="text-xs font-mono">
          <div>{formatDate(row.booking_date)}</div>
          <div className="text-slate-500">{formatHourRange(row.start_hour, row.end_hour)} WIB</div>
        </div>
      ),
    },
    {
      header: 'BIAYA',
      accessor: 'total_price',
      render: (row) => (
        <div className="text-xs font-mono">
          <div className="font-bold">{formatRupiah(row.paid_amount)} / {formatRupiah(row.total_price)}</div>
        </div>
      ),
    },
    {
      header: 'STATUS',
      accessor: 'payment_status',
      render: (row) => <StatusBadge status={row.payment_status} hasProof={Boolean(row.proof_of_payment)} />,
    },
    {
      header: 'AKSI',
      accessor: 'id',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => openDrawer(row)}
            className="px-3 py-1.5 rounded-lg bg-[var(--text)] hover:bg-black text-white font-mono text-[11px] font-bold uppercase transition-colors cursor-pointer"
          >
            Periksa
          </button>
          {row.payment_status === 'dp_paid_50' && (
            <button
              onClick={() => handleConfirmFull(row)}
              disabled={actionLoading}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-[11px] font-bold uppercase transition-colors cursor-pointer"
              title="Lunasi Sisa 50% di Lapangan & Kirim WA"
            >
              Lunasi Sisa
            </button>
          )}
        </div>
      ),
    },
  ];

  const primaryField = fields.find(f => f.id === Number(selectedBooking?.field_id)) || fields[0] || {};
  const openHr = Number(primaryField?.day_start_hour || 6);
  const closeHr = Number(primaryField?.close_hour || 24);
  const nightStartHr = Number(primaryField?.night_start_hour || 15);
  const totalAvailHours = Math.max(1, closeHr - openHr);

  return (
    <DashboardLayout
      role={user?.role === 'superadmin' ? 'superadmin' : 'admin'}
      menuItems={adminMenuItems}
      title="Kelola Reservasi"
      user={user}
    >
      <PageHeader
        title="Manajemen Reservasi Lapangan"
        highlightWord="Reservasi"
        subtitle="Verifikasi bukti pembayaran QRIS, geser jadwal, kirim konfirmasi WhatsApp, dan catat sewa langsung"
        breadcrumbs={[
          { label: 'BERANDA', path: '/' },
          { label: 'ADMINISTRATOR', path: '/admin' },
          { label: 'RESERVASI' }
        ]}
        actions={
          <Button
            variant="accent"
            size="md"
            icon={<PlusCircle className="w-4 h-4" />}
            onClick={() => navigate('/admin/booking-langsung')}
          >
            Booking Langsung (Walk-in)
          </Button>
        }
      />

      <div className="-mt-6 space-y-6">
        {/* Filter Bar */}
        <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-[20px] border border-[var(--line)] shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="w-full md:w-80">
            <Input
              placeholder="Cari kode booking, nama, WA..."
              icon={Search}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            <Tabs
              tabs={[
                { id: 'all', label: 'SEMUA' },
                { id: 'pending_hold', label: 'MENUNGGU VERIFIKASI' },
                { id: 'dp_paid_50', label: 'DP 50%' },
                { id: 'fully_paid', label: 'LUNAS' },
                { id: 'expired_cancelled', label: 'BATAL' }
              ]}
              activeTab={statusFilter}
              onChange={(tabId) => setStatusFilter(tabId)}
            />
          </div>
        </div>

        {/* Table View */}
        <Table
          columns={columns}
          data={filteredBookings}
          loading={loading}
          emptyMessage="Tidak ada data reservasi yang cocok dengan filter."
        />

      </div>

      {/* 480px Detail Drawer */}
      <Drawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={`Detail Reservasi: ${selectedBooking?.booking_code}`}
        width="max-w-xl"
      >
        {selectedBooking && (
          <div className="space-y-6 text-xs font-mono">
            {actionFeedback && (
              <div className={`p-3 rounded-xl border flex items-start gap-2 text-xs font-sans ${
                actionFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}>
                {actionFeedback.type === 'success'
                  ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  : <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />}
                <span className="font-semibold">{actionFeedback.message}</span>
              </div>
            )}

            {/* Status & Timing */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 uppercase">STATUS PEMBAYARAN:</span>
                <StatusBadge status={selectedBooking.payment_status} hasProof={Boolean(selectedBooking.proof_of_payment)} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 uppercase">ARENA:</span>
                <span className="font-bold">{selectedBooking.field?.name || 'Lapangan Mini Soccer Polinela'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 uppercase">TANGGAL & JAM:</span>
                <span className="font-bold text-[var(--accent-strong)]">
                  {formatDate(selectedBooking.booking_date)}, {formatHourRange(selectedBooking.start_hour, selectedBooking.end_hour)} WIB
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <span className="text-slate-500 uppercase">TOTAL / DIBAYAR:</span>
                <span className="font-bold text-sm">
                  {formatRupiah(selectedBooking.paid_amount)} / {formatRupiah(selectedBooking.total_price)}
                </span>
              </div>
            </div>

            {/* Customer Details & Direct WhatsApp */}
            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5">
              <span className="text-slate-400 uppercase font-semibold block mb-1">DATA PENYEWA</span>
              <div className="flex justify-between">
                <span className="text-slate-500">Nama Lengkap:</span>
                <span className="font-bold">{selectedBooking.customer_name}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Nomor WhatsApp:</span>
                <a
                  href={`https://wa.me/${selectedBooking.whatsapp.replace(/[^0-9]/g, '').replace(/^0/, '62')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-emerald-700 hover:underline flex items-center gap-1"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{selectedBooking.whatsapp} (Hubungi WA)</span>
                </a>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Kategori Tarif:</span>
                <span className="font-bold uppercase text-[var(--accent-strong)]">{selectedBooking.tariff_tier || selectedBooking.category}</span>
              </div>
              {selectedBooking.identity_number && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Nomor NPM / NIP:</span>
                  <span className="font-bold">{selectedBooking.identity_number}</span>
                </div>
              )}
              {Array.isArray(selectedBooking.members) && selectedBooking.members.length > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-[#0F7D55] uppercase">
                    Anggota Tim Polinela ({selectedBooking.members.length} Orang):
                  </div>
                  <div className="space-y-1">
                    {selectedBooking.members.map((m, idx) => (
                      <div key={m.id || idx} className="text-[11px] flex justify-between text-slate-700">
                        <span className="truncate">
                          {idx + 1}. {m.member_name || m.user?.full_name || m.full_name || '-'}
                          {m.role_in_team === 'leader' ? ' (Ketua)' : ''}
                        </span>
                        <span className="font-mono text-slate-400 shrink-0 ml-2">
                          {m.identity_number || m.user?.identity_number || '-'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Link
                  to={`/admin/verifikasi-scan/${selectedBooking.booking_code}`}
                  className="inline-flex items-center justify-center py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] uppercase tracking-wide transition-colors"
                >
                  Scan QR &amp; Check-In →
                </Link>
                {selectedBooking.payment_status !== 'expired_cancelled' && !selectedBooking.is_checked_in && (
                  <button
                    type="button"
                    onClick={() => openRescheduleModal(selectedBooking)}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[11px] uppercase tracking-wide transition-colors cursor-pointer"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>Geser Jadwal</span>
                  </button>
                )}
              </div>
            </div>

            {/* Proof of Payment Viewer (QRIS) */}
            <div className="space-y-2">
              <span className="text-slate-500 uppercase font-semibold block">
                BUKTI SCAN QRIS PEMBAYARAN:
              </span>
              {selectedBooking.proof_of_payment ? (
                <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-900">
                  <img
                    src={buildPrivateFileUrl(selectedBooking.proof_of_payment, 'receipts')}
                    alt="Bukti QRIS"
                    className="w-full max-h-72 object-contain"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = 'https://placehold.co/600x400?text=Bukti+QRIS';
                    }}
                  />
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-100 text-slate-400 text-center">
                  Belum ada bukti pembayaran QRIS yang diunggah.
                </div>
              )}
            </div>

            {/* Direct WhatsApp Verification & Photo Receipt Printout */}
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <ImageDown className="w-4 h-4 text-[#12A150]" />
                  <span>Struk Foto (.PNG) &amp; Kirim WA Pelanggan</span>
                </span>
                {selectedBooking.whatsapp && (
                  <span className="text-slate-500 font-mono text-[11px]">{selectedBooking.whatsapp}</span>
                )}
              </div>

              {receiptPreviewUrl && (
                <div className="rounded-xl overflow-hidden border border-emerald-200/80 bg-white shadow-xs">
                  <img
                    src={receiptPreviewUrl}
                    alt={`Pratinjau Struk ${selectedBooking.booking_code}`}
                    className="w-full h-auto block"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => downloadReceiptPhoto(selectedBooking)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white hover:bg-emerald-100/70 text-[#0B7A3B] border border-emerald-300 font-bold text-xs transition-all cursor-pointer shadow-2xs"
                >
                  <ImageDown className="w-4 h-4" />
                  <span>Unduh Foto Struk</span>
                </button>

                <button
                  type="button"
                  onClick={() => shareReceiptPhotoToCustomer(selectedBooking)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#12A150] hover:bg-[#0E8A43] text-white font-bold text-xs shadow-sm hover:shadow-md transition-all cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Kirim Foto ke WA</span>
                </button>
              </div>
              <p className="text-[10px] text-emerald-800/75 leading-snug">
                Di HP langsung membuka menu bagikan foto ke WhatsApp. Di laptop otomatis mengunduh foto PNG &amp; membuka chat WA pelanggan.
              </p>
            </div>

            {/* Identity Card Document (KTM/KTA) & Downgrade Options */}
            {selectedBooking.identity_card_path && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <span className="text-slate-500 uppercase font-semibold block">
                  KARTU IDENTITAS SIVITAS (KTM/KTA):
                </span>
                <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-900">
                  <img
                    src={buildPrivateFileUrl(selectedBooking.identity_card_path, 'identity')}
                    alt="Kartu Identitas"
                    className="w-full max-h-72 object-contain"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = 'https://placehold.co/600x400?text=KTM+KTA+Identitas';
                    }}
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    onClick={() => handleVerifyIdentity(true)}
                    disabled={actionLoading}
                    className="btn-liquid-primary flex-1 py-2 px-3 rounded-xl font-bold uppercase cursor-pointer"
                  >
                    Identitas Valid
                  </button>
                  <button
                    onClick={() => handleVerifyIdentity(false, true)}
                    disabled={actionLoading}
                    className="flex-1 py-2 px-3 rounded-xl bg-amber-500/90 hover:bg-amber-600 text-white font-bold uppercase cursor-pointer border border-amber-400 shadow-sm transition-all"
                  >
                    Pindahkan ke Tarif Umum
                  </button>
                </div>
              </div>
            )}

            {/* Action Buttons (Auto-opens Customer WhatsApp on Confirm!) */}
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              {selectedBooking.payment_status === 'expired_cancelled' ? (
                <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 text-xs font-sans text-center">
                  Reservasi ini berstatus <strong>Dibatalkan / Kedaluwarsa</strong>. Slot jamnya telah dibuka kembali dan tidak dapat dikonfirmasi lagi.
                </div>
              ) : (
                <>
                  {selectedBooking.payment_status === 'pending_hold' ? (
                    <>
                      <span className="text-slate-400 uppercase font-semibold block mb-1">
                        AKSI VERIFIKASI AWAL (OTOMATIS BUKA WA PEMESAN):
                      </span>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          onClick={handleConfirmDp}
                          disabled={actionLoading}
                          className="btn-liquid-primary py-2.5 px-3 rounded-xl font-bold uppercase cursor-pointer disabled:opacity-50"
                        >
                          Konfirmasi DP 50% &amp; WA
                        </button>

                        <button
                          onClick={() => handleConfirmFull()}
                          disabled={actionLoading}
                          className="py-2.5 px-3 rounded-xl bg-gradient-to-b from-[#132A20]/95 via-[#0A1A14]/95 to-[#05100C] text-white border border-white/20 shadow-[0_8px_25px_rgba(0,0,0,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.3)] hover:border-emerald-400/40 hover:shadow-[0_12px_32px_rgba(18,161,80,0.25)] font-bold uppercase transition-all cursor-pointer disabled:opacity-50"
                        >
                          Konfirmasi Lunas 100% &amp; WA
                        </button>
                      </div>

                      {/* Reject Proof Input */}
                      {showRejectInput ? (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2 mt-2">
                          <input
                            type="text"
                            placeholder="Alasan penolakan bukti pembayaran QRIS..."
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => setShowRejectInput(false)}
                              className="px-3 py-1 rounded text-xs text-slate-500 cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              onClick={handleRejectProof}
                              disabled={actionLoading}
                              className="px-3 py-1 rounded bg-amber-600 text-white font-bold cursor-pointer"
                            >
                              Kirim Tolak Bukti
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setShowRejectInput(true);
                            setShowCancelInput(false);
                          }}
                          className="w-full py-2 px-3 rounded-xl border border-amber-300 text-amber-700 hover:bg-amber-50 font-bold uppercase cursor-pointer"
                        >
                          Tolak Bukti QRIS (Minta Upload Ulang)
                        </button>
                      )}
                    </>
                  ) : selectedBooking.payment_status === 'dp_paid_50' ? (
                    <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 space-y-2">
                      <div className="font-bold text-xs uppercase tracking-wide">
                        Pembayaran Awal DP 50% Terkonfirmasi
                      </div>
                      <p className="text-[11px] font-sans text-sky-800 leading-relaxed">
                        Pelunasan sisa 50% (Tunai di lapangan atau QRIS) dan Check-In tim dilakukan melalui menu <strong>Scan QR &amp; Check-In</strong> agar tercatat rapi beserta verifikasi tiket.
                      </p>
                      <Link
                        to={`/admin/verifikasi-scan/${selectedBooking.booking_code}`}
                        className="inline-flex items-center justify-center w-full py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-[11px] uppercase tracking-wide transition-colors"
                      >
                        Buka Scan QR untuk Pelunasan &amp; Check-In →
                      </Link>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                      <div className="font-bold text-xs uppercase tracking-wide">
                        Pembayaran Sudah Lunas 100%
                      </div>
                      <p className="text-[11px] font-sans text-emerald-800 leading-relaxed">
                        {selectedBooking.is_checked_in
                          ? 'Penyewa sudah lunas dan telah melakukan Check-In masuk lapangan.'
                          : 'Tidak ada sisa tagihan. Saat penyewa tiba di hari main, pindai QR struk melalui menu Scan QR untuk validasi tim dan Check-In.'}
                      </p>
                      {!selectedBooking.is_checked_in && (
                        <Link
                          to={`/admin/verifikasi-scan/${selectedBooking.booking_code}`}
                          className="inline-flex items-center justify-center w-full py-2.5 px-3 rounded-xl bg-[#0F7D55] hover:bg-[#0B6644] text-white font-bold text-[11px] uppercase tracking-wide transition-colors"
                        >
                          Buka Scan QR untuk Check-In Lapangan →
                        </Link>
                      )}
                    </div>
                  )}

                  {/* Cancel Booking Input (blocked once ticket has checked in) */}
                  {selectedBooking.is_checked_in ? (
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold text-center">
                      Tiket ini sudah check-in dan tercatat permanen di pembukuan.
                    </div>
                  ) : showCancelInput ? (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                      <input
                        type="text"
                        placeholder="Alasan pembatalan (slot langsung terbuka kembali)..."
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-rose-300 bg-white text-xs font-mono"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setShowCancelInput(false)}
                          className="px-3 py-1 rounded text-xs text-slate-500 cursor-pointer"
                        >
                          Tutup
                        </button>
                        <button
                          onClick={handleCancelBooking}
                          disabled={actionLoading}
                          className="px-3 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                        >
                          Ya, Batalkan Booking
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setShowCancelInput(true);
                        setShowRejectInput(false);
                      }}
                      className="w-full py-2 px-3 rounded-xl border border-rose-300 text-rose-600 hover:bg-rose-50 font-bold uppercase cursor-pointer"
                    >
                      Batalkan Booking &amp; Buka Slot
                    </button>
                  )}
                </>
              )}
            </div>

          </div>
        )}
      </Drawer>

      {/* Reschedule Modal */}
      {rescheduleModalOpen && selectedBooking && (
        <Modal
          isOpen={rescheduleModalOpen}
          onClose={() => setRescheduleModalOpen(false)}
          title={`Geser Jadwal #${selectedBooking.booking_code}`}
        >
          <form onSubmit={handleRescheduleSubmit} className="space-y-4 font-sans text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-[11px] font-bold uppercase text-slate-500">Jadwal Saat Ini</div>
              <div className="font-bold text-slate-900">
                {selectedBooking.customer_name} • {formatDate(selectedBooking.booking_date)} ({formatHourRange(selectedBooking.start_hour, selectedBooking.end_hour)} WIB)
              </div>
              <div className="text-[11px] text-slate-500">
                Jika bergeser antara sesi Pagi–Siang dan Sore–Malam atau durasi berubah, total biaya dan sisa pembayaran akan dihitung ulang otomatis.
              </div>
            </div>

            {rescheduleError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{rescheduleError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-slate-500 uppercase font-bold text-[11px]">Tanggal Main Baru</label>
                <input
                  type="date"
                  required
                  min={new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())}
                  value={rescheduleForm.booking_date}
                  onChange={(e) => setRescheduleForm({ ...rescheduleForm, booking_date: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-500 uppercase font-bold text-[11px]">Durasi Bermain</label>
                <select
                  value={rescheduleForm.duration}
                  onChange={(e) => {
                    const nextDur = Number(e.target.value);
                    const maxStart = closeHr - nextDur;
                    setRescheduleForm((prev) => ({
                      ...prev,
                      duration: nextDur,
                      start_hour: Math.min(prev.start_hour, maxStart)
                    }));
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-semibold bg-white"
                >
                  <option value={1}>1 Jam</option>
                  <option value={2}>2 Jam</option>
                  <option value={3}>3 Jam</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-slate-500 uppercase font-bold text-[11px]">Jam Mulai Baru</label>
              <select
                value={rescheduleForm.start_hour}
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, start_hour: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono font-semibold bg-white"
              >
                {Array.from(
                  { length: Math.max(1, totalAvailHours - Number(rescheduleForm.duration) + 1) },
                  (_, i) => i + openHr
                ).map((hr) => {
                  const endHr = hr + Number(rescheduleForm.duration);
                  return (
                    <option key={hr} value={hr}>
                      {String(hr).padStart(2, '0')}:00 – {String(endHr).padStart(2, '0')}:00 WIB ({hr >= nightStartHr ? 'Sore–Malam' : 'Pagi–Siang'})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-slate-500 uppercase font-bold text-[11px]">Alasan Geser Jadwal (Opsional)</label>
              <input
                type="text"
                value={rescheduleForm.reason}
                onChange={(e) => setRescheduleForm({ ...rescheduleForm, reason: e.target.value })}
                placeholder="Contoh: Hujan deras / permintaan penyewa"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-medium"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRescheduleModalOpen(false)}
                className="py-2.5 px-4 rounded-xl border border-slate-200 font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={rescheduleLoading}
                className="py-2.5 px-5 rounded-xl bg-[#12A150] hover:bg-[#0E8A43] text-white font-bold uppercase cursor-pointer disabled:opacity-50"
              >
                {rescheduleLoading ? 'Menyimpan...' : 'Simpan Jadwal Baru'}
              </button>
            </div>
          </form>
        </Modal>
      )}

    </DashboardLayout>
  );
}

export default AdminReservations;
