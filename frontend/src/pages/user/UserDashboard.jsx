import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { userMenuItems } from './userMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah, formatDateIndo, formatHourRange } from '../../utils/format';
import { 
  Calendar, Clock, CheckCircle2, 
  ArrowRight, ShieldAlert, ShieldCheck, PlusCircle, CreditCard,
  MapPin, MessageCircle, CalendarCheck
} from 'lucide-react';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Countdown } from '../../components/ui/Countdown';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { Skeleton } from '../../components/ui/Skeleton';

export function UserDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [upcomingBooking, setUpcomingBooking] = useState(null);
  const [pendingBooking, setPendingBooking] = useState(null);
  const [adminWa, setAdminWa] = useState('6285832303702');

  useEffect(() => {
    setLoading(true);
    apiClient.public.fields()
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.fields) ? res.data.fields : [];
        if (list.length > 0 && list[0].admin_whatsapp) {
          setAdminWa(list[0].admin_whatsapp.replace(/\D/g, '').replace(/^0/, '62'));
        }
      })
      .catch(() => {});
    Promise.all([
      apiClient.user.getSummary(),
      apiClient.user.getBookings({ status: 'pending_hold', limit: 1 })
    ])
      .then(([summaryRes, pendingRes]) => {
        const payload = summaryRes?.data?.data || summaryRes?.data;
        if (payload) {
          setSummary(payload);
          if (payload.nearest_booking) {
            setUpcomingBooking(payload.nearest_booking);
          }
        }
        const pendingList = Array.isArray(pendingRes?.data)
          ? pendingRes.data
          : Array.isArray(pendingRes?.data?.bookings)
            ? pendingRes.data.bookings
            : [];
        if (pendingList.length > 0) {
          setPendingBooking(pendingList[0]);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const stats = summary?.stats || summary?.data?.stats || summary || {};

  const identityStatus = user?.identity_status || user?.identity_verification_status || 'none';
  const category = user?.category || 'umum';
  const displayName = user?.full_name || user?.name || user?.username || 'Pengguna';

  return (
    <DashboardLayout
      role="user"
      menuItems={userMenuItems}
    >
      {/* 1. Standard PageHeader (Neon band with 2-color heading) */}
      <PageHeader
        title={`Ringkasan Akun ${displayName}`}
        highlightWord={displayName.split(' ')[0]}
        subtitle={`Kategori Akun: ${category.toUpperCase()} • Sistem Reservasi Mini Soccer Polinela`}
        breadcrumbs={[
          { label: 'BERANDA', path: '/' },
          { label: 'DASHBOARD' }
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

      <div className="space-y-8 -mt-6">
        {/* 2. Pending Payment Alert Banner (if any booking waiting for payment or verification) */}
        {pendingBooking && (() => {
          const hasProof = Boolean(pendingBooking.proof_of_payment);
          const dueNow = pendingBooking.payment_type === 'dp_50'
            ? Math.round(Number(pendingBooking.total_price || 0) * 0.5)
            : Number(pendingBooking.total_price || 0);
          const holdTarget = pendingBooking.hold_expires_at || pendingBooking.expires_at;
          return (
            <div className={`p-4 sm:p-5 rounded-[20px] border flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm animate-in fade-in duration-200 ${
              hasProof
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : pendingBooking.cancel_reason
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              <div className="flex items-start gap-3">
                {hasProof ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Clock className={`w-5 h-5 shrink-0 mt-0.5 ${pendingBooking.cancel_reason ? 'text-rose-600' : 'text-amber-600'}`} />
                )}
                <div>
                  <div className="flex items-center flex-wrap gap-2">
                    <h4 className="font-bold text-xs font-mono uppercase tracking-wider">
                      {hasProof
                        ? `Bukti Terkirim — Menunggu Verifikasi #${pendingBooking.booking_code}`
                        : pendingBooking.cancel_reason
                          ? `Bukti Ditolak — Unggah Ulang #${pendingBooking.booking_code}`
                          : `Menunggu Pembayaran #${pendingBooking.booking_code}`}
                    </h4>
                    {!hasProof && holdTarget && (
                      <Countdown targetDate={holdTarget} label="Sisa:" />
                    )}
                  </div>
                  <p className="text-xs opacity-90 mt-1">
                    {hasProof
                      ? 'Bukti pembayaran QRIS Anda sedang diperiksa pengelola. Anda dapat memantau status di menu Pesanan Aktif.'
                      : pendingBooking.cancel_reason
                        ? `Alasan penolakan: ${pendingBooking.cancel_reason}. Segera unggah ulang bukti pembayaran (${formatRupiah(dueNow)}) sebelum batas waktu habis.`
                        : `Selesaikan pembayaran ${pendingBooking.payment_type === 'dp_50' ? 'DP 50% ' : ''}${formatRupiah(dueNow)} sebelum batas waktu berakhir untuk mengunci slot.`}
                  </p>
                </div>
              </div>

              <Button
                variant="accent"
                size="sm"
                onClick={() => navigate('/dashboard/bookings')}
              >
                {hasProof ? 'Lihat Pesanan' : 'Unggah Bukti'}
              </Button>
            </div>
          );
        })()}

        {/* 3. Identity Verification Banner (if Mahasiswa/Karyawan pending) */}
        {category !== 'umum' && identityStatus !== 'verified' && (
          <div className="p-4 sm:p-5 rounded-[20px] bg-blue-50 border border-blue-200 text-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-xs font-mono uppercase tracking-wider text-blue-900">
                  Kartu Identitas ({category.toUpperCase()}) Sedang Diverifikasi Admin
                </h4>
                <p className="text-xs text-blue-700 mt-0.5">
                  Admin BPU Polinela sedang memvalidasi data Anda. Tarif khusus akan aktif otomatis setelah disetujui.
                </p>
              </div>
            </div>

            <Link to="/dashboard/profil">
              <Button variant="secondary" size="sm">
                Lihat Berkas
              </Button>
            </Link>
          </div>
        )}

        {/* 4. StatCards Row (2x2 grid on mobile!) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          <StatCard
            variant="dark"
            title="TOTAL RESERVASI"
            value={stats.total_bookings ?? 0}
            icon={Calendar}
            subtitle="Seluruh riwayat sewa"
          />

          <StatCard
            variant="light"
            title="JADWAL AKTIF"
            value={stats.active_bookings ?? 0}
            icon={CalendarCheck}
            subtitle="Menunggu & terkonfirmasi"
          />

          <StatCard
            variant="light"
            title="PERTANDINGAN SELESAI"
            value={stats.completed_bookings ?? 0}
            icon={CheckCircle2}
            subtitle="Selesai digunakan"
          />

          <StatCard
            variant="light"
            title="TOTAL DIBAYARKAN"
            value={stats.total_expenditure ?? stats.total_spent ?? 0}
            isCurrency
            icon={CreditCard}
            subtitle="Akumulasi pembayaran resmi"
          />
        </div>

        {/* 5. Next Upcoming Match Card (Card with Countdown) */}
        <div className="bg-[var(--surface)] rounded-[24px] border border-[var(--line)] shadow-sm p-6 sm:p-8">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-[var(--line)]">
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="w-1.5 h-3 rounded-full bg-[var(--accent-strong)] shrink-0" />
                <span className="font-sans text-xs uppercase tracking-wider text-[var(--accent-strong)] font-bold">
                  Jadwal Pertandingan Terdekat
                </span>
              </div>
              <h3 className="font-sans font-bold text-xl text-[var(--ink)]">
                Pertandingan Anda Berikutnya
              </h3>
            </div>

            {upcomingBooking && (
              <StatusBadge status={upcomingBooking.payment_status || upcomingBooking.status} hasProof={Boolean(upcomingBooking.proof_of_payment)} />
            )}
          </div>

          {loading ? (
            <div className="space-y-4">
              <Skeleton variant="text" className="w-1/3 h-6" />
              <Skeleton variant="rect" className="h-24" />
            </div>
          ) : upcomingBooking ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-8 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-[14px] bg-[var(--paper-2)] space-y-1">
                    <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">KODE RESERVASI</span>
                    <span className="font-mono text-base font-bold text-[var(--ink)] block">
                      {upcomingBooking.booking_code}
                    </span>
                  </div>

                  <div className="p-4 rounded-[14px] bg-[var(--paper-2)] space-y-1">
                    <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">LAPANGAN</span>
                    <span className="font-semibold text-sm text-[var(--ink)] block">
                      {upcomingBooking.field?.name || upcomingBooking.field_name || 'Lapangan Utama'}
                    </span>
                  </div>

                  <div className="p-4 rounded-[14px] bg-[var(--paper-2)] space-y-1">
                    <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">TANGGAL MAIN</span>
                    <span className="font-semibold text-sm text-[var(--ink)] block">
                      {(upcomingBooking.booking_date || upcomingBooking.play_date) ? formatDateIndo(upcomingBooking.booking_date || upcomingBooking.play_date) : '-'}
                    </span>
                  </div>

                  <div className="p-4 rounded-[14px] bg-[var(--paper-2)] space-y-1">
                    <span className="font-mono text-[10px] text-[var(--ink-3)] uppercase block">WAKTU PERTANDINGAN</span>
                    <span className="font-semibold text-sm text-[var(--ink)] block">
                      {upcomingBooking.start_hour !== undefined
                        ? `${String(upcomingBooking.start_hour).padStart(2, '0')}:00 - ${String(upcomingBooking.end_hour).padStart(2, '0')}:00 WIB`
                        : `${upcomingBooking.start_time?.slice(0, 5) || '-'} - ${upcomingBooking.end_time?.slice(0, 5) || '-'} WIB`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Column: WhatsApp Confirmation & Button */}
              <div className="lg:col-span-4 flex flex-col justify-center items-center p-6 rounded-[20px] bg-[var(--surface-tint)] border border-[var(--line-strong)] text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-[#0B7A3B] flex items-center justify-center mb-1 shadow-xs">
                  <MessageCircle className="w-6 h-6 fill-[#0B7A3B]" />
                </div>
                <h4 className="font-sans font-bold text-sm text-[var(--ink)]">
                  Konfirmasi WhatsApp Resmi
                </h4>
                <p className="text-xs text-[var(--ink-2)] mt-1 mb-3">
                  Tiket fisik ditiadakan. Tunjukkan riwayat chat WhatsApp konfirmasi kepada pengawas lapangan saat tiba.
                </p>

                <a
                  href={`https://wa.me/${adminWa}?text=${encodeURIComponent(
                    `Halo Admin PoliSoccer, saya ingin konfirmasi jadwal main:\n• Kode Booking: #${upcomingBooking.booking_code}\n• Lapangan: ${upcomingBooking.field?.name || upcomingBooking.field_name || 'Lapangan Mini Soccer'}\n• Tanggal: ${formatDateIndo(upcomingBooking.booking_date || upcomingBooking.play_date)} (${upcomingBooking.start_hour !== undefined ? `${String(upcomingBooking.start_hour).padStart(2, '0')}:00 - ${String(upcomingBooking.end_hour).padStart(2, '0')}:00` : `${upcomingBooking.start_time?.slice(0, 5)} - ${upcomingBooking.end_time?.slice(0, 5)}`} WIB)`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#12A150] hover:bg-[#0E8A43] text-white font-bold text-xs uppercase tracking-wide shadow-sm hover:shadow-md transition-all cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 fill-white" />
                  <span>Chat Admin WhatsApp</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="text-center py-10 space-y-3">
              <Calendar className="w-12 h-12 text-[var(--ink-3)] mx-auto opacity-50" />
              <h4 className="font-sans font-bold text-base text-[var(--ink)]">
                Belum Ada Jadwal Pertandingan Mendatang
              </h4>
              <p className="text-xs text-[var(--ink-2)] max-w-sm mx-auto">
                Pilih slot lapangan dan waktu yang sesuai untuk bermain bersama tim Anda.
              </p>
              <div className="pt-2">
                <Button
                  variant="accent"
                  size="md"
                  icon={<PlusCircle className="w-4 h-4" />}
                  onClick={() => navigate('/dashboard/booking')}
                >
                  Pesan Lapangan Sekarang
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export default UserDashboard;
