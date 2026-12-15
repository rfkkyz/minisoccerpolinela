import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { adminMenuItems } from './adminMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah, formatDateIndo } from '../../utils/format';
import { 
  DollarSign, Calendar, Clock, AlertCircle, 
  ArrowRight, Users, CheckCircle2, ShieldCheck, Activity,
  Banknote, QrCode, PlusCircle
} from 'lucide-react';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Chip } from '../../components/ui/Chip';
import { Table } from '../../components/ui/Table';
import { AreaChart } from '../../components/ui/Charts';
import { Button } from '../../components/ui/Button';

export function AdminSummary() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiClient.admin.getSummary()
      .then((res) => {
        const payload = res.data?.data || res.data;
        if (payload) setSummary(payload);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const stats = summary?.stats || summary?.data?.stats || summary || {};
  const dailyCash = summary?.daily_cash || {
    date: '',
    total_revenue: 0,
    cash_revenue: 0,
    qris_revenue: 0,
    walkin_count: 0,
    online_count: 0,
    paid_count: 0
  };

  const chartData = Array.isArray(summary?.chart_data) && summary.chart_data.length > 0
    ? summary.chart_data
    : [];

  const columns = [
    {
      key: 'booking_code',
      label: 'KODE BOOKING',
      render: (_, row) => (
        <span className="font-mono font-bold text-xs text-[var(--accent-strong)]">
          {row.booking_code}
        </span>
      ),
    },
    {
      key: 'customer_name',
      label: 'PEMESAN',
      render: (_, row) => (
        <div>
          <div className="font-semibold text-xs text-[var(--ink)]">{row.customer_name}</div>
          <div className="text-[10px] font-mono text-[var(--ink-3)]">{row.whatsapp}</div>
        </div>
      ),
    },
    {
      key: 'field_name',
      label: 'LAPANGAN',
      render: (_, row) => (
        <span className="text-xs font-medium text-[var(--ink)]">{row.field?.name || row.field_name || 'Lapangan Utama'}</span>
      ),
    },
    {
      key: 'tariff_tier',
      label: 'KATEGORI',
      render: (_, row) => <Chip tier={row.tariff_tier || 'umum'} />,
    },
    {
      key: 'time',
      label: 'WAKTU',
      render: (_, row) => (
        <span className="text-xs font-mono text-[var(--ink-2)]">
          {row.start_hour !== undefined
            ? `${String(row.start_hour).padStart(2, '0')}:00 - ${String(row.end_hour).padStart(2, '0')}:00 WIB`
            : `${row.start_time?.slice(0, 5) || '-'} - ${row.end_time?.slice(0, 5) || '-'} WIB`}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'STATUS',
      render: (_, row) => <StatusBadge status={row.payment_status || row.status} hasProof={Boolean(row.proof_of_payment)} />,
    },
  ];

  return (
    <DashboardLayout
      role={user?.role === 'superadmin' ? 'superadmin' : 'admin'}
      menuItems={adminMenuItems}
    >
      <PageHeader
        title="Ringkasan Operasional Lapangan"
        highlightWord="Operasional"
        subtitle="Pantau pendapatan sewa, utilisasi slot jadwal, dan verifikasi harian"
        breadcrumbs={[
          { label: 'BERANDA', path: '/' },
          { label: 'ADMINISTRATOR' }
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="md"
              icon={<PlusCircle className="w-4 h-4" />}
              onClick={() => navigate('/admin/booking-langsung')}
            >
              Booking Langsung
            </Button>
            <Button
              variant="secondary"
              size="md"
              icon={<DollarSign className="w-4 h-4" />}
              onClick={() => navigate('/admin/tarif')}
            >
              Edit Harga &amp; Diskon
            </Button>
            <Button
              variant="accent"
              size="md"
              icon={<Calendar className="w-4 h-4" />}
              onClick={() => navigate('/admin/reservasi')}
            >
              Kelola Reservasi
            </Button>
          </div>
        }
      />

      <div className="-mt-6 space-y-8">
        {/* Action Required Banner */}
        {((summary?.stats?.need_confirmation || summary?.pending_proofs_count) > 0 || (summary?.pending_identities_count > 0)) && (
          <div className="p-4 sm:p-5 rounded-[20px] bg-amber-50 border border-amber-200 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm animate-in fade-in duration-200">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <span className="font-bold text-xs font-mono uppercase block tracking-wider">
                  VERIFIKASI MENUNGGU TINDAKAN ADMIN
                </span>
                <span className="text-xs text-amber-700">
                  Ada {summary?.stats?.need_confirmation ?? summary?.pending_proofs_count ?? 0} bukti pembayaran QRIS menunggu verifikasi &amp; konfirmasi WhatsApp.
                </span>
              </div>
            </div>

            <Button
              variant="accent"
              size="sm"
              onClick={() => navigate('/admin/reservasi?status=pending_hold')}
            >
              Tinjau Pembayaran
            </Button>
          </div>
        )}

        {/* 4 Stat Cards: 2x2 grid on mobile! */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          <StatCard
            variant="dark"
            title="PENDAPATAN BULAN INI"
            value={stats.monthly_revenue ?? stats.revenue_month ?? 0}
            isCurrency
            icon={DollarSign}
            subtitle="Total sewa terkonfirmasi"
          />

          <StatCard
            variant="light"
            title="PENDAPATAN HARI INI"
            value={stats.today_revenue ?? dailyCash.total_revenue ?? 0}
            isCurrency
            icon={Activity}
            subtitle="Penerimaan jadwal hari ini"
          />

          <StatCard
            variant="light"
            title="BOOKING HARI INI"
            value={stats.today_bookings ?? stats.bookings_today_count ?? 0}
            icon={Calendar}
            subtitle="Jadwal main terjadwal"
          />

          <StatCard
            variant="light"
            title="VERIFIKASI TERTUNDA"
            value={stats.need_confirmation ?? ((stats.pending_proofs_count || 0) + (stats.pending_identities_count || 0))}
            icon={Clock}
            subtitle="Memerlukan tindakan"
          />
        </div>

        {/* Rekap Kas Hari Ini (Tunai Cash vs QRIS) */}
        <div className="bg-[var(--surface)] p-5 sm:p-6 rounded-[24px] border border-[var(--line)] shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
            <div>
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="w-1.5 h-3 rounded-full bg-emerald-600 shrink-0" />
                <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-700 font-bold">
                  Setoran Tutup Shift Harian {dailyCash.date ? `(${formatDateIndo(dailyCash.date)})` : ''}
                </span>
              </div>
              <h3 className="font-sans font-bold text-base sm:text-lg text-[var(--ink)]">
                Rekap Kas Hari Ini — Tunai vs QRIS
              </h3>
            </div>
            <div className="text-xs font-mono text-[var(--ink-3)]">
              {dailyCash.paid_count || 0} Terbayar ({dailyCash.walkin_count || 0} Walk-in • {dailyCash.online_count || 0} Online)
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="p-4 rounded-[18px] bg-emerald-50/80 border border-emerald-200/80 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase font-bold text-emerald-800">Uang Tunai (Cash)</div>
                <div className="text-lg sm:text-xl font-mono font-extrabold text-emerald-950 mt-0.5">
                  {formatRupiah(dailyCash.cash_revenue || 0)}
                </div>
                <div className="text-[11px] text-emerald-700 mt-0.5">Wajib ada di laci kasir</div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-600/15 text-emerald-700 flex items-center justify-center shrink-0">
                <Banknote className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 rounded-[18px] bg-indigo-50/70 border border-indigo-200/80 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase font-bold text-indigo-800">Transfer / QRIS</div>
                <div className="text-lg sm:text-xl font-mono font-extrabold text-indigo-950 mt-0.5">
                  {formatRupiah(dailyCash.qris_revenue || 0)}
                </div>
                <div className="text-[11px] text-indigo-700 mt-0.5">Masuk rekening QRIS Polinela</div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-indigo-600/15 text-indigo-700 flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 rounded-[18px] bg-[#0B1712] text-white border border-emerald-900/60 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase font-bold text-emerald-300">Total Kas Masuk</div>
                <div className="text-lg sm:text-xl font-mono font-extrabold text-white mt-0.5">
                  {formatRupiah(dailyCash.total_revenue || 0)}
                </div>
                <div className="text-[11px] text-emerald-200/75 mt-0.5">Gabungan Tunai + QRIS hari ini</div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>
          </div>
        </div>

        {/* Revenue Trends Chart Card */}
        <div className="bg-[var(--surface)] p-6 sm:p-8 rounded-[24px] border border-[var(--line)] shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-4">
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="w-1.5 h-3 rounded-full bg-[var(--accent-strong)] shrink-0" />
                <span className="font-sans text-xs uppercase tracking-wider text-[var(--accent-strong)] font-bold">
                  Analisis Tren Pendapatan
                </span>
              </div>
              <h3 className="font-sans font-bold text-lg text-[var(--ink)]">
                Penerimaan Sewa 7 Hari Terakhir
              </h3>
            </div>
          </div>

          <AreaChart
            data={chartData}
            xKey="name"
            yKey="value"
            isCurrency
            height={260}
          />
        </div>

        {/* Today's Bookings Table */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-sans font-bold text-lg text-[var(--ink)]">
              Jadwal Pertandingan Hari Ini
            </h3>
            <Button
              variant="ghost"
              size="sm"
              iconRight={<ArrowRight className="w-4 h-4" />}
              onClick={() => navigate('/admin/reservasi')}
            >
              Lihat Semua
            </Button>
          </div>

          <Table
            columns={columns}
            data={summary?.today_bookings || []}
            loading={loading}
            emptyMessage="Belum ada jadwal pertandingan hari ini."
          />
        </div>
      </div>
    </DashboardLayout>
  );
}

export default AdminSummary;
