import React, { useState, useEffect, useMemo } from 'react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { superMenuItems } from './superMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah, formatDateIndo } from '../../utils/format';
import {
  Download, Printer, Calendar, DollarSign, Clock, Users, FileSpreadsheet
} from 'lucide-react';
import { StatCard } from '../../components/ui/StatCard';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { BarChart, DonutChart } from '../../components/ui/Charts';

const escapeCsvCell = (val) => {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const getTodayJakarta = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

const getWeekRangeFromInput = (weekStr) => {
  // Format weekStr: YYYY-Www
  const [yStr, wStr] = String(weekStr || '').split('-W');
  const year = parseInt(yStr, 10);
  const week = parseInt(wStr, 10);
  if (!year || !week) return null;
  const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7));
  const dow = simple.getUTCDay();
  const monday = new Date(simple);
  if (dow <= 4) monday.setUTCDate(simple.getUTCDate() - simple.getUTCDay() + 1);
  else monday.setUTCDate(simple.getUTCDate() + 8 - simple.getUTCDay());
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return {
    start: monday.toISOString().slice(0, 10),
    end: sunday.toISOString().slice(0, 10)
  };
};

const getCurrentIsoWeek = () => {
  const now = new Date();
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
};

const getMonthRange = (ym) => {
  const [y, m] = String(ym || '').split('-').map(Number);
  if (!y || !m) return null;
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${y}-${String(m).padStart(2, '0')}-01`,
    end: `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  };
};

const formatCompactIdr = (num) => {
  const n = Number(num || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')} jt`;
  if (n >= 1000) return `${Math.round(n / 1000)} rb`;
  return String(Math.round(n));
};

// SVG Vektor Tajam untuk Dokumen Cetak A4 (tidak terpotong ResponsiveContainer saat print PDF)
function PrintableBarChartSvg({ title, items = [], valueKey = 'revenue', isCurrency = true, barColor = '#12A150' }) {
  const width = 460;
  const height = 185;
  const padL = 48;
  const padR = 14;
  const padT = 22;
  const padB = 34;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const safeItems = items.slice(-12);
  const maxVal = Math.max(1, ...safeItems.map((i) => Number(i[valueKey] || 0)));
  const slotW = safeItems.length > 0 ? chartW / safeItems.length : chartW;
  const barW = Math.min(34, Math.max(12, slotW * 0.56));

  return (
    <div style={{ border: '1px solid #cbd5e1', borderRadius: '6px', padding: '10px 12px', background: '#fff' }}>
      <div style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
        {title}
      </div>
      {safeItems.length === 0 ? (
        <div style={{ height: '140px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', color: '#64748b' }}>
          Belum ada data transaksi pada periode ini.
        </div>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="165" style={{ display: 'block' }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
            const y = padT + chartH - t * chartH;
            const gridVal = maxVal * t;
            return (
              <g key={idx}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray={t === 0 ? undefined : '2,2'} />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="8.5" fill="#475569">
                  {isCurrency ? formatCompactIdr(gridVal) : Math.round(gridVal)}
                </text>
              </g>
            );
          })}
          {safeItems.map((it, idx) => {
            const val = Number(it[valueKey] || 0);
            const h = Math.max(2, (val / maxVal) * chartH);
            const x = padL + idx * slotW + (slotW - barW) / 2;
            const y = padT + chartH - h;
            const lbl = String(it.label || it.name || it.category || '').slice(0, 10);
            return (
              <g key={idx}>
                <rect x={x} y={y} width={barW} height={h} fill={barColor} rx="2" />
                <text x={x + barW / 2} y={y - 4} textAnchor="middle" fontSize="8" fontWeight="700" fill="#0f172a">
                  {isCurrency ? formatCompactIdr(val) : val}
                </text>
                <text x={x + barW / 2} y={height - 14} textAnchor="middle" fontSize="8.5" fill="#334155">
                  {lbl}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

export function SuperReports() {
  const { user } = useAuth();
  const today = useMemo(() => getTodayJakarta(), []);
  const [periodMode, setPeriodMode] = useState('monthly'); // 'weekly' | 'monthly' | 'yearly' | 'custom'
  const [selectedWeek, setSelectedWeek] = useState(() => getCurrentIsoWeek());
  const [selectedMonth, setSelectedMonth] = useState(() => today.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(() => today.slice(0, 4));
  const [financeChartTab, setFinanceChartTab] = useState('auto'); // 'auto' | 'daily' | 'weekly' | 'monthly' | 'yearly'

  const [startDate, setStartDate] = useState(() => `${today.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState(() => {
    const r = getMonthRange(today.slice(0, 7));
    return r ? r.end : today;
  });

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyMode = (mode, overrideVal = null) => {
    setPeriodMode(mode);
    if (mode === 'weekly') {
      const wVal = overrideVal || selectedWeek;
      setSelectedWeek(wVal);
      const r = getWeekRangeFromInput(wVal);
      if (r) {
        setStartDate(r.start);
        setEndDate(r.end);
      }
    } else if (mode === 'monthly') {
      const mVal = overrideVal || selectedMonth;
      setSelectedMonth(mVal);
      const r = getMonthRange(mVal);
      if (r) {
        setStartDate(r.start);
        setEndDate(r.end);
      }
    } else if (mode === 'yearly') {
      const yVal = overrideVal || selectedYear;
      setSelectedYear(yVal);
      setStartDate(`${yVal}-01-01`);
      setEndDate(`${yVal}-12-31`);
    }
  };

  const fetchReports = () => {
    setLoading(true);
    apiClient.superadmin.getReports({
      from: startDate,
      to: endDate,
      start_date: startDate,
      end_date: endDate,
      granularity: periodMode
    })
      .then((res) => {
        const payload = res?.data?.data || res?.data;
        if (payload) setReport(payload);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchReports();
  }, [startDate, endDate]);

  const transactions = Array.isArray(report?.transactions) ? report.transactions : [];
  const categoryBreakdown = report?.breakdown_by_category || [
    { category: 'Mahasiswa', count: 0, revenue: 0, hours: 0, share_pct: 0 },
    { category: 'Karyawan', count: 0, revenue: 0, hours: 0, share_pct: 0 },
    { category: 'Umum', count: 0, revenue: 0, hours: 0, share_pct: 0 }
  ];

  // Kategori yang paling sering bermain (urut jumlah pesanan terbanyak)
  const sortedCategories = [...categoryBreakdown].sort((a, b) => (b.count - a.count) || (b.hours - a.hours));
  const topCategory = sortedCategories[0];

  const categoryPieData = categoryBreakdown.map((c) => ({
    name: `${c.category} (${c.count}x)`,
    value: c.count
  }));

  const activeFinanceGranularity = financeChartTab === 'auto'
    ? (periodMode === 'weekly' ? 'daily' : periodMode === 'yearly' ? 'monthly' : periodMode === 'monthly' ? 'weekly' : 'daily')
    : financeChartTab;

  const financeSeriesMap = {
    daily: { title: 'Tren Pendapatan Harian (IDR)', data: report?.daily_series || [] },
    weekly: { title: 'Tren Pendapatan Mingguan (IDR)', data: report?.weekly_series || [] },
    monthly: { title: 'Tren Pendapatan Bulanan (IDR)', data: report?.monthly_series || [] },
    yearly: { title: 'Tren Pendapatan Tahunan (IDR)', data: report?.yearly_series || [] }
  };
  const activeFinanceSeries = financeSeriesMap[activeFinanceGranularity] || financeSeriesMap.monthly;

  const periodModeLabel = {
    weekly: 'LAPORAN MINGGUAN',
    monthly: 'LAPORAN BULANAN',
    yearly: 'LAPORAN TAHUNAN',
    custom: 'LAPORAN PERIODE KHUSUS'
  }[periodMode] || 'LAPORAN KEUANGAN';

  const totalBillable = transactions.reduce((s, t) => s + Number(t.total_price || 0), 0);
  const totalPaid = transactions.reduce((s, t) => s + Number(t.paid_amount || 0), 0);
  const totalRemaining = transactions.reduce((s, t) => s + Number(t.remaining || 0), 0);

  const handleExportCsv = () => {
    const headers = [
      'Kode Booking', 'Tanggal Main', 'Jam Main (WIB)', 'Durasi (Jam)', 'Lapangan',
      'Nama Pemesan', 'WhatsApp', 'Kategori', 'Sumber', 'Metode Bayar',
      'Status Pembayaran', 'Total Tarif (Rp)', 'Nominal Masuk (Rp)', 'Sisa Pembayaran (Rp)'
    ];
    const rows = transactions.map((t) => [
      t.booking_code,
      t.booking_date,
      `${String(t.start_hour ?? 0).padStart(2, '0')}:00 - ${String(t.end_hour ?? 0).padStart(2, '0')}:00`,
      t.hours_count,
      t.field_name,
      t.customer_name,
      t.whatsapp,
      String(t.tariff_tier || 'umum').toUpperCase(),
      t.channel,
      t.method,
      t.payment_status === 'fully_paid' ? 'Lunas 100%' : t.payment_status === 'dp_paid_50' ? 'DP 50%' : t.payment_status,
      Math.round(Number(t.total_price || 0)),
      Math.round(Number(t.paid_amount || 0)),
      Math.round(Number(t.remaining || 0))
    ]);
    rows.push([
      'TOTAL', `${startDate} s/d ${endDate}`, '', report?.total_hours ?? 0, '',
      `${transactions.length} Transaksi`, '', '', '', '', '',
      Math.round(totalBillable), Math.round(totalPaid), Math.round(totalRemaining)
    ]);

    const csvContent = '\uFEFF' + [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(','))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Laporan-PoliSoccer-${periodMode}-${startDate}_sd_${endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const yearOptions = Array.from({ length: 5 }, (_, i) => String(new Date().getFullYear() - 2 + i));

  return (
    <DashboardLayout role="superadmin" menuItems={superMenuItems}>
      {/* Aturan Cetak A4 Profesional */}
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 12mm 14mm; }
          body { background: #ffffff !important; color: #0f172a !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      {/* ===================================================================== */}
      {/* TAMPILAN LAYAR INTERAKTIF (Disembunyikan saat Cetak / Simpan PDF)     */}
      {/* ===================================================================== */}
      <div className="print:hidden">
        <PageHeader
          title="Laporan Keuangan & Okupansi"
          highlightWord="Keuangan"
          subtitle="Rekapitulasi omset sewa bersih, tren mingguan/bulanan/tahunan, dan analisis kategori penyewa paling aktif"
          breadcrumbs={[
            { label: 'BERANDA', path: '/' },
            { label: 'SUPER ADMIN', path: '/superadmin' },
            { label: 'LAPORAN' }
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="accent"
                size="md"
                icon={<FileSpreadsheet className="w-4 h-4" />}
                onClick={handleExportCsv}
                disabled={loading}
              >
                Export CSV (Excel)
              </Button>
              <Button
                variant="secondary"
                size="md"
                icon={<Printer className="w-4 h-4" />}
                onClick={() => window.print()}
              >
                Cetak Dokumen Laporan ({periodMode === 'weekly' ? 'Mingguan' : periodMode === 'monthly' ? 'Bulanan' : periodMode === 'yearly' ? 'Tahunan' : 'Kustom'})
              </Button>
            </div>
          }
        />

        <div className="-mt-6 space-y-6">
          {/* Bar Pemilihan Mode Periode: Mingguan / Bulanan / Tahunan / Kustom */}
          <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-[20px] border border-[var(--line)] shadow-sm space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-bold uppercase text-[var(--ink)] mr-1">JENIS PERIODE:</span>
                {[
                  { id: 'weekly', label: 'Per Minggu' },
                  { id: 'monthly', label: 'Per Bulan' },
                  { id: 'yearly', label: 'Per Tahun' },
                  { id: 'custom', label: 'Rentang Kustom' }
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => applyMode(m.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      periodMode === m.id
                        ? 'bg-[#0E2A20] text-white border-[#0E2A20]'
                        : 'bg-[var(--paper-2)] text-[var(--ink-2)] border-[var(--line)] hover:border-[#12A150]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {periodMode === 'weekly' && (
                  <input
                    type="week"
                    value={selectedWeek}
                    onChange={(e) => applyMode('weekly', e.target.value)}
                    className="px-3 py-2 rounded-[12px] border border-[var(--line-strong)] text-xs font-mono bg-[var(--surface)] text-[var(--ink)]"
                  />
                )}
                {periodMode === 'monthly' && (
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => applyMode('monthly', e.target.value)}
                    className="px-3 py-2 rounded-[12px] border border-[var(--line-strong)] text-xs font-mono bg-[var(--surface)] text-[var(--ink)]"
                  />
                )}
                {periodMode === 'yearly' && (
                  <select
                    value={selectedYear}
                    onChange={(e) => applyMode('yearly', e.target.value)}
                    className="px-3 py-2 rounded-[12px] border border-[var(--line-strong)] text-xs font-mono bg-[var(--surface)] text-[var(--ink)]"
                  >
                    {yearOptions.map((yr) => <option key={yr} value={yr}>Tahun {yr}</option>)}
                  </select>
                )}
                {periodMode === 'custom' && (
                  <>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="px-3 py-2 rounded-[12px] border border-[var(--line-strong)] text-xs font-mono bg-[var(--surface)] text-[var(--ink)]"
                    />
                    <span className="text-xs font-mono text-[var(--ink-3)]">s/d</span>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="px-3 py-2 rounded-[12px] border border-[var(--line-strong)] text-xs font-mono bg-[var(--surface)] text-[var(--ink)]"
                    />
                  </>
                )}
                <Button variant="accent" size="sm" onClick={fetchReports}>
                  Segarkan
                </Button>
              </div>
            </div>
            <div className="text-xs text-[var(--ink-3)] font-mono">
              Rentang aktif: <b className="text-[var(--ink)]">{formatDateIndo(startDate)}</b> s/d <b className="text-[var(--ink)]">{formatDateIndo(endDate)}</b>
            </div>
          </div>

          {/* 4 Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <StatCard
              variant="dark"
              title="TOTAL OMSET MASUK"
              value={report?.total_revenue ?? 0}
              isCurrency
              icon={DollarSign}
              subtitle={`Tagihan bruto ${formatRupiah(totalBillable)}`}
            />
            <StatCard
              variant="light"
              title="TOTAL JAM TERPAKAI"
              value={report?.total_hours ?? 0}
              suffix=" Jam"
              icon={Clock}
              subtitle="Jam operasional lapangan"
            />
            <StatCard
              variant="light"
              title="TOTAL RESERVASI"
              value={report?.total_bookings ?? 0}
              icon={Calendar}
              subtitle={`Sisa piutang DP ${formatRupiah(totalRemaining)}`}
            />
            <StatCard
              variant="light"
              title="KATEGORI TERAKTIF"
              value={topCategory?.count ? topCategory.count : 0}
              suffix={`x (${topCategory?.category || '-'})`}
              icon={Users}
              subtitle={`Rata-rata ${report?.avg_duration ?? 0} jam/pesanan`}
            />
          </div>

          {/* Diagram Keuangan (Mingguan / Bulanan / Tahunan) + Diagram Kategori Sering Main */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-[var(--surface)] p-6 rounded-[24px] border border-[var(--line)] shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-sans font-bold text-base text-[var(--ink)]">
                  {activeFinanceSeries.title}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'auto', label: 'Otomatis' },
                    { id: 'daily', label: 'Harian' },
                    { id: 'weekly', label: 'Per Minggu' },
                    { id: 'monthly', label: 'Per Bulan' },
                    { id: 'yearly', label: 'Per Tahun' }
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setFinanceChartTab(t.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        financeChartTab === t.id
                          ? 'bg-[#12A150] text-white border-[#12A150]'
                          : 'bg-[var(--paper-2)] text-[var(--ink-2)] border-[var(--line)]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <BarChart
                data={activeFinanceSeries.data.map((d) => ({ name: d.label, value: d.revenue }))}
                xKey="name"
                yKey="value"
                isCurrency
                height={265}
              />
            </div>

            <div className="lg:col-span-5 bg-[var(--surface)] p-6 rounded-[24px] border border-[var(--line)] shadow-sm space-y-4">
              <h3 className="font-sans font-bold text-base text-[var(--ink)]">
                Kategori yang Paling Sering Bermain
              </h3>
              <DonutChart data={categoryPieData} height={210} />
              <div className="space-y-2">
                {sortedCategories.map((c) => (
                  <div
                    key={c.category}
                    className="p-2.5 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Chip tier={c.category} size="sm" />
                      <span className="font-mono text-[var(--ink-2)]">{c.count}x ({c.hours} Jam)</span>
                    </div>
                    <div className="font-mono font-bold text-[var(--ink)]">{formatRupiah(c.revenue)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Online vs Walk-in & Tunai vs QRIS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[var(--surface)] p-5 rounded-[22px] border border-[var(--line)] shadow-sm space-y-3">
              <h3 className="font-sans font-bold text-sm sm:text-base text-[var(--ink)]">
                Sumber Transaksi (Online vs Walk-in)
              </h3>
              <div className="space-y-2.5">
                {(report?.breakdown_by_channel || []).map((ch) => (
                  <div key={ch.channel} className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[var(--ink)]">{ch.channel}</div>
                      <div className="text-[11px] font-mono text-[var(--ink-3)]">{ch.count} Transaksi</div>
                    </div>
                    <div className="font-mono text-sm font-bold text-[#0F7D55]">{formatRupiah(ch.revenue)}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[var(--surface)] p-5 rounded-[22px] border border-[var(--line)] shadow-sm space-y-3">
              <h3 className="font-sans font-bold text-sm sm:text-base text-[var(--ink)]">
                Rekap Metode Bayar (QRIS vs Tunai)
              </h3>
              <div className="space-y-2.5">
                {(report?.breakdown_by_method || []).map((m) => (
                  <div key={m.method} className="p-3 rounded-xl bg-[var(--paper-2)] border border-[var(--line)] flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[var(--ink)]">{m.method}</div>
                      <div className="text-[11px] font-mono text-[var(--ink-3)]">{m.count} Transaksi</div>
                    </div>
                    <div className="font-mono text-sm font-bold text-[#0F7D55]">{formatRupiah(m.revenue)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Tabel Rincian Transaksi */}
          <div className="bg-[var(--surface)] p-5 sm:p-6 rounded-[24px] border border-[var(--line)] shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <div>
                <h3 className="font-sans font-bold text-base text-[var(--ink)]">
                  Rincian Transaksi Pembukuan
                </h3>
                <p className="text-xs text-[var(--ink-3)]">
                  Menampilkan {transactions.length} transaksi terkonfirmasi (DP 50% &amp; Lunas) periode {startDate} s/d {endDate}.
                </p>
              </div>
              <Button variant="secondary" size="sm" icon={<Download className="w-3.5 h-3.5" />} onClick={handleExportCsv} disabled={loading}>
                Unduh CSV
              </Button>
            </div>

            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[10px] font-mono uppercase tracking-wider text-[var(--ink-3)]">
                    <th className="py-2.5 pr-3">Kode</th>
                    <th className="py-2.5 px-3">Jadwal Main</th>
                    <th className="py-2.5 px-3">Pemesan</th>
                    <th className="py-2.5 px-3">Kategori</th>
                    <th className="py-2.5 px-3">Sumber / Metode</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 text-right">Uang Masuk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {loading ? (
                    <tr><td colSpan={7} className="py-8 text-center text-[var(--ink-3)] font-mono">Memuat data transaksi...</td></tr>
                  ) : transactions.length === 0 ? (
                    <tr><td colSpan={7} className="py-8 text-center text-[var(--ink-3)]">Belum ada transaksi terkonfirmasi pada periode ini.</td></tr>
                  ) : transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-[var(--paper-2)]/60 transition-colors">
                      <td className="py-3 pr-3 font-mono font-bold text-[var(--accent-strong)] whitespace-nowrap">{t.booking_code}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-[var(--ink)]">{formatDateIndo(t.booking_date)}</div>
                        <div className="text-[11px] font-mono text-[var(--ink-3)]">
                          {String(t.start_hour ?? 0).padStart(2, '0')}:00-{String(t.end_hour ?? 0).padStart(2, '0')}:00 WIB ({t.hours_count}j)
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[var(--ink)]">{t.customer_name}</div>
                        <div className="text-[11px] font-mono text-[var(--ink-3)]">{t.whatsapp}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap"><Chip tier={t.tariff_tier || 'umum'} /></td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${t.channel === 'Walk-in' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'}`}>{t.channel}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${t.method === 'Tunai' ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-100 text-indigo-800'}`}>{t.method}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap"><StatusBadge status={t.payment_status} /></td>
                      <td className="py-3 pl-3 text-right font-mono whitespace-nowrap">
                        <div className="font-bold text-[#0F7D55]">{formatRupiah(t.paid_amount)}</div>
                        {t.remaining > 0 && <div className="text-[10px] text-amber-600">Sisa {formatRupiah(t.remaining)}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* DOKUMEN CETAK LAPORAN RESMI A4 (Hanya tampil saat Print / Save PDF)   */}
      {/* ===================================================================== */}
      <div className="hidden print:block bg-white text-slate-900 font-sans text-[11px] leading-snug">
        {/* KOP SURAT RESMI POLINELA */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', borderBottom: '3px double #0f172a', paddingBottom: '10px', marginBottom: '14px' }}>
          <img src="/logo-polinela.png" alt="Logo Polinela" style={{ width: '56px', height: '56px', objectFit: 'contain' }} />
          <div style={{ flex: 1, textAlign: 'center' }}>
            <div style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.6px', textTransform: 'uppercase' }}>
              Kementerian Pendidikan Tinggi, Sains, dan Teknologi
            </div>
            <div style={{ fontSize: '15px', fontWeight: 800, letterSpacing: '0.5px', textTransform: 'uppercase', color: '#0E2A20' }}>
              Politeknik Negeri Lampung
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', color: '#166534' }}>
              Unit Pengelola Lapangan Mini Soccer Polinela
            </div>
            <div style={{ fontSize: '9.5px', color: '#475569', marginTop: '2px' }}>
              Jl. Soekarno-Hatta No. 10, Rajabasa, Bandar Lampung 35144 | Laman: https://polisoccer.web.id
            </div>
          </div>
        </div>

        {/* JUDUL & METADATA DOKUMEN */}
        <div style={{ textAlign: 'center', marginBottom: '14px' }}>
          <div style={{ fontSize: '14px', fontWeight: 800, textTransform: 'uppercase', textDecoration: 'underline' }}>
            {periodModeLabel} KEUANGAN DAN OKUPANSI LAPANGAN
          </div>
          <div style={{ fontSize: '11px', color: '#334155', marginTop: '3px' }}>
            Periode Transaksi: <b>{formatDateIndo(startDate)}</b> s/d <b>{formatDateIndo(endDate)}</b>
          </div>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '12px', fontSize: '10px' }}>
          <tbody>
            <tr>
              <td style={{ padding: '3px 6px', width: '18%', color: '#475569' }}>Nomor Dokumen</td>
              <td style={{ padding: '3px 6px', width: '32%', fontWeight: 700 }}>LAP/POLISOCCER/{periodMode.toUpperCase()}/{endDate.replace(/-/g, '')}</td>
              <td style={{ padding: '3px 6px', width: '18%', color: '#475569' }}>Tanggal Cetak</td>
              <td style={{ padding: '3px 6px', width: '32%', fontWeight: 700 }}>{formatDateIndo(today)}</td>
            </tr>
            <tr>
              <td style={{ padding: '3px 6px', color: '#475569' }}>Dicetak Oleh</td>
              <td style={{ padding: '3px 6px', fontWeight: 700 }}>{user?.full_name || 'Super Admin'} ({user?.email || 'ali@minsoc.polinela'})</td>
              <td style={{ padding: '3px 6px', color: '#475569' }}>Cakupan Status</td>
              <td style={{ padding: '3px 6px', fontWeight: 700 }}>Transaksi Terkonfirmasi (DP 50% &amp; Lunas)</td>
            </tr>
          </tbody>
        </table>

        {/* I. RINGKASAN EKSEKUTIF */}
        <div style={{ fontSize: '11.5px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '6px', color: '#0E2A20' }}>
          I. Ringkasan Eksekutif Keuangan &amp; Operasional
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginBottom: '14px' }}>
          <div style={{ border: '1px solid #94a3b8', borderRadius: '4px', padding: '8px' }}>
            <div style={{ fontSize: '9px', color: '#475569', textTransform: 'uppercase' }}>Total Uang Masuk</div>
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#166534', marginTop: '2px' }}>{formatRupiah(totalPaid)}</div>
          </div>
          <div style={{ border: '1px solid #94a3b8', borderRadius: '4px', padding: '8px' }}>
            <div style={{ fontSize: '9px', color: '#475569', textTransform: 'uppercase' }}>Nilai Tagihan Bruto</div>
            <div style={{ fontSize: '13px', fontWeight: 800, marginTop: '2px' }}>{formatRupiah(totalBillable)}</div>
          </div>
          <div style={{ border: '1px solid #94a3b8', borderRadius: '4px', padding: '8px' }}>
            <div style={{ fontSize: '9px', color: '#475569', textTransform: 'uppercase' }}>Sisa Piutang (DP 50%)</div>
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#b45309', marginTop: '2px' }}>{formatRupiah(totalRemaining)}</div>
          </div>
          <div style={{ border: '1px solid #94a3b8', borderRadius: '4px', padding: '8px' }}>
            <div style={{ fontSize: '9px', color: '#475569', textTransform: 'uppercase' }}>Okupansi &amp; Kategori Teraktif</div>
            <div style={{ fontSize: '12px', fontWeight: 800, marginTop: '2px' }}>
              {transactions.length} Pesanan / {report?.total_hours ?? 0} Jam
            </div>
            <div style={{ fontSize: '9px', color: '#334155' }}>Terbanyak: {topCategory?.category || '-'} ({topCategory?.count || 0}x)</div>
          </div>
        </div>

        {/* II. DIAGRAM VISUAL KEUANGAN & KATEGORI PENYEWA */}
        <div style={{ fontSize: '11.5px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '6px', color: '#0E2A20' }}>
          II. Diagram Analisis Keuangan dan Kategori Penyewa
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
          <PrintableBarChartSvg
            title={activeFinanceSeries.title}
            items={activeFinanceSeries.data}
            valueKey="revenue"
            isCurrency
            barColor="#15803d"
          />
          <PrintableBarChartSvg
            title="Frekuensi Bermain per Kategori Penyewa (Jumlah Pesanan)"
            items={sortedCategories.map((c) => ({ label: `${c.category} (${c.share_pct || 0}%)`, count: c.count }))}
            valueKey="count"
            isCurrency={false}
            barColor="#0f766e"
          />
        </div>

        {/* III. REKAPITULASI KATEGORI, SUMBER, DAN METODE PEMBAYARAN */}
        <div style={{ fontSize: '11.5px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '6px', color: '#0E2A20' }}>
          III. Rekapitulasi Kategori, Sumber Transaksi, dan Metode Pembayaran
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.9fr 0.9fr', gap: '8px', marginBottom: '14px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px' }}>
            <thead>
              <tr style={{ background: '#f1f5f9' }}>
                <th style={{ border: '1px solid #94a3b8', padding: '4px 6px', textAlign: 'left' }}>Kategori</th>
                <th style={{ border: '1px solid #94a3b8', padding: '4px 6px', textAlign: 'center' }}>Main</th>
                <th style={{ border: '1px solid #94a3b8', padding: '4px 6px', textAlign: 'center' }}>Jam</th>
                <th style={{ border: '1px solid #94a3b8', padding: '4px 6px', textAlign: 'right' }}>Uang Masuk</th>
              </tr>
            </thead>
            <tbody>
              {sortedCategories.map((c) => (
                <tr key={c.category}>
                  <td style={{ border: '1px solid #cbd5e1', padding: '4px 6px', fontWeight: 700 }}>{c.category}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '4px 6px', textAlign: 'center' }}>{c.count}x</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '4px 6px', textAlign: 'center' }}>{c.hours}j</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '4px 6px', textAlign: 'right' }}>{formatRupiah(c.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px' }}>
            <thead>
              <tr style={{ background: '#f1f5f9' }}>
                <th style={{ border: '1px solid #94a3b8', padding: '4px 6px', textAlign: 'left' }}>Sumber</th>
                <th style={{ border: '1px solid #94a3b8', padding: '4px 6px', textAlign: 'center' }}>Jml</th>
                <th style={{ border: '1px solid #94a3b8', padding: '4px 6px', textAlign: 'right' }}>Nominal</th>
              </tr>
            </thead>
            <tbody>
              {(report?.breakdown_by_channel || []).map((ch) => (
                <tr key={ch.channel}>
                  <td style={{ border: '1px solid #cbd5e1', padding: '4px 6px', fontWeight: 700 }}>{ch.channel}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '4px 6px', textAlign: 'center' }}>{ch.count}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '4px 6px', textAlign: 'right' }}>{formatRupiah(ch.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px' }}>
            <thead>
              <tr style={{ background: '#f1f5f9' }}>
                <th style={{ border: '1px solid #94a3b8', padding: '4px 6px', textAlign: 'left' }}>Metode</th>
                <th style={{ border: '1px solid #94a3b8', padding: '4px 6px', textAlign: 'center' }}>Jml</th>
                <th style={{ border: '1px solid #94a3b8', padding: '4px 6px', textAlign: 'right' }}>Nominal</th>
              </tr>
            </thead>
            <tbody>
              {(report?.breakdown_by_method || []).map((m) => (
                <tr key={m.method}>
                  <td style={{ border: '1px solid #cbd5e1', padding: '4px 6px', fontWeight: 700 }}>{m.method}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '4px 6px', textAlign: 'center' }}>{m.count}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '4px 6px', textAlign: 'right' }}>{formatRupiah(m.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* IV. RINCIAN TRANSAKSI PEMBUKUAN */}
        <div style={{ fontSize: '11.5px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '6px', color: '#0E2A20' }}>
          IV. Rincian Transaksi Pembukuan
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9px', marginBottom: '16px' }}>
          <thead>
            <tr style={{ background: '#0E2A20', color: '#ffffff' }}>
              <th style={{ border: '1px solid #334155', padding: '5px 4px', textAlign: 'center' }}>No</th>
              <th style={{ border: '1px solid #334155', padding: '5px 5px', textAlign: 'left' }}>Kode Booking</th>
              <th style={{ border: '1px solid #334155', padding: '5px 5px', textAlign: 'left' }}>Tanggal &amp; Jam</th>
              <th style={{ border: '1px solid #334155', padding: '5px 5px', textAlign: 'left' }}>Pemesan</th>
              <th style={{ border: '1px solid #334155', padding: '5px 5px', textAlign: 'center' }}>Kategori</th>
              <th style={{ border: '1px solid #334155', padding: '5px 5px', textAlign: 'center' }}>Metode</th>
              <th style={{ border: '1px solid #334155', padding: '5px 5px', textAlign: 'center' }}>Status</th>
              <th style={{ border: '1px solid #334155', padding: '5px 5px', textAlign: 'right' }}>Tagihan</th>
              <th style={{ border: '1px solid #334155', padding: '5px 5px', textAlign: 'right' }}>Uang Masuk</th>
              <th style={{ border: '1px solid #334155', padding: '5px 5px', textAlign: 'right' }}>Sisa</th>
            </tr>
          </thead>
          <tbody>
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={10} style={{ border: '1px solid #cbd5e1', padding: '12px', textAlign: 'center', color: '#64748b' }}>
                  Tidak ada transaksi terkonfirmasi pada periode ini.
                </td>
              </tr>
            ) : transactions.map((t, idx) => (
              <tr key={t.id} style={{ background: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                <td style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'center' }}>{idx + 1}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px', fontWeight: 700 }}>{t.booking_code}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px' }}>
                  {t.booking_date} ({String(t.start_hour ?? 0).padStart(2, '0')}:00-{String(t.end_hour ?? 0).padStart(2, '0')}:00)
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px' }}>{t.customer_name}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px', textAlign: 'center', textTransform: 'capitalize' }}>{t.tariff_tier}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px', textAlign: 'center' }}>{t.channel} / {t.method}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px', textAlign: 'center' }}>
                  {t.payment_status === 'fully_paid' ? 'Lunas' : t.payment_status === 'dp_paid_50' ? 'DP 50%' : t.payment_status}
                </td>
                <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px', textAlign: 'right' }}>{formatRupiah(t.total_price)}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px', textAlign: 'right', fontWeight: 700 }}>{formatRupiah(t.paid_amount)}</td>
                <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px', textAlign: 'right' }}>{formatRupiah(t.remaining)}</td>
              </tr>
            ))}
            <tr style={{ background: '#e2e8f0', fontWeight: 800 }}>
              <td colSpan={7} style={{ border: '1px solid #94a3b8', padding: '5px 6px', textAlign: 'right' }}>
                TOTAL KESELURUHAN ({transactions.length} TRANSAKSI / {report?.total_hours ?? 0} JAM)
              </td>
              <td style={{ border: '1px solid #94a3b8', padding: '5px 5px', textAlign: 'right' }}>{formatRupiah(totalBillable)}</td>
              <td style={{ border: '1px solid #94a3b8', padding: '5px 5px', textAlign: 'right' }}>{formatRupiah(totalPaid)}</td>
              <td style={{ border: '1px solid #94a3b8', padding: '5px 5px', textAlign: 'right' }}>{formatRupiah(totalRemaining)}</td>
            </tr>
          </tbody>
        </table>

        {/* V. LEMBAR PENGESAHAN */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginTop: '18px', pageBreakInside: 'avoid' }}>
          <div style={{ textAlign: 'center' }}>
            <div>Mengetahui,</div>
            <div style={{ fontWeight: 700 }}>Pimpinan Unit / Super Admin</div>
            <div style={{ height: '54px' }} />
            <div style={{ fontWeight: 700, textDecoration: 'underline' }}>{user?.full_name || 'Ali'}</div>
            <div style={{ fontSize: '9.5px', color: '#475569' }}>Politeknik Negeri Lampung</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div>Bandar Lampung, {formatDateIndo(today)}</div>
            <div style={{ fontWeight: 700 }}>Pengelola Lapangan Mini Soccer</div>
            <div style={{ height: '54px' }} />
            <div style={{ fontWeight: 700, textDecoration: 'underline' }}>Pengelola Mini Soccer Polinela</div>
            <div style={{ fontSize: '9.5px', color: '#475569' }}>Admin Operasional</div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default SuperReports;
