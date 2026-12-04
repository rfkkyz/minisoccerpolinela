import React, { useState, useEffect } from 'react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { superMenuItems } from './superMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah, formatDateIndo } from '../../utils/format';
import { 
  Download, Printer, Filter, Calendar, 
  DollarSign, Clock, Users, ArrowUpRight, FileSpreadsheet 
} from 'lucide-react';
import { StatCard } from '../../components/ui/StatCard';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { BarChart } from '../../components/ui/Charts';

const escapeCsvCell = (val) => {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export function SuperReports() {
  const { user } = useAuth();
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d);
  });
  const [endDate, setEndDate] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
  );
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchReports = () => {
    setLoading(true);
    apiClient.superadmin.getReports({ from: startDate, to: endDate, start_date: startDate, end_date: endDate })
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

  const handleExportCsv = () => {
    const headers = [
      'Kode Booking',
      'Tanggal Main',
      'Jam Main (WIB)',
      'Durasi (Jam)',
      'Lapangan',
      'Nama Pemesan',
      'WhatsApp',
      'Kategori',
      'Sumber',
      'Metode Bayar',
      'Status Pembayaran',
      'Total Tarif (Rp)',
      'Nominal Masuk (Rp)',
      'Sisa Pembayaran (Rp)'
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

    // Add summary row at bottom
    const totalTarif = transactions.reduce((s, t) => s + Number(t.total_price || 0), 0);
    const totalMasuk = transactions.reduce((s, t) => s + Number(t.paid_amount || 0), 0);
    const totalSisa = transactions.reduce((s, t) => s + Number(t.remaining || 0), 0);
    rows.push([
      'TOTAL',
      `${startDate} s/d ${endDate}`,
      '',
      report?.total_hours ?? 0,
      '',
      `${transactions.length} Transaksi`,
      '', '', '', '', '',
      Math.round(totalTarif),
      Math.round(totalMasuk),
      Math.round(totalSisa)
    ]);

    const csvContent = '\uFEFF' + [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(','))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Laporan-PoliSoccer-${startDate}_sd_${endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const chartData = (report?.breakdown_by_field && report.breakdown_by_field.length > 0
    ? report.breakdown_by_field
    : [{ name: 'Lapangan Mini Soccer Polinela', value: report?.total_revenue ?? report?.summary?.total_revenue ?? 0 }]
  ).map(f => ({ name: f.name, value: f.total ?? f.value ?? 0 }));

  const categoryBreakdown = report?.breakdown_by_category || [
    { category: 'Mahasiswa', count: 0, revenue: 0, hours: 0 },
    { category: 'Karyawan', count: 0, revenue: 0, hours: 0 },
    { category: 'Umum', count: 0, revenue: 0, hours: 0 },
  ];

  return (
    <DashboardLayout
      role="superadmin"
      menuItems={superMenuItems}
    >
      <PageHeader
        title="Laporan Keuangan & Okupansi"
        highlightWord="Keuangan"
        subtitle="Rekapitulasi omset sewa bersih, jam terisi, dan kontribusi per kategori penyewa"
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
              Cetak Laporan
            </Button>
          </div>
        }
      />

      <div className="-mt-6 space-y-6">
        {/* Date Filter Bar */}
        <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-[20px] border border-[var(--line)] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-mono text-[var(--ink-2)]">
            <span className="font-semibold uppercase text-[var(--ink)]">PERIODE LAPORAN:</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-2 rounded-[12px] border border-[var(--line-strong)] text-xs font-mono bg-[var(--surface)] text-[var(--ink)] outline-none"
            />
            <span className="text-xs font-mono text-[var(--ink-3)]">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-2 rounded-[12px] border border-[var(--line-strong)] text-xs font-mono bg-[var(--surface)] text-[var(--ink)] outline-none"
            />
            <Button
              variant="accent"
              size="sm"
              onClick={fetchReports}
            >
              Terapkan
            </Button>
          </div>
        </div>

        {/* 4 Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <StatCard
            variant="dark"
            title="TOTAL OMSET BERSIH"
            value={report?.total_revenue ?? report?.summary?.total_revenue ?? 0}
            isCurrency
            icon={DollarSign}
            subtitle="Periode terpilih"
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
            value={report?.total_bookings ?? report?.summary?.total_bookings ?? 0}
            icon={Calendar}
            subtitle="Transaksi terkonfirmasi"
          />

          <StatCard
            variant="light"
            title="RATA-RATA DURASI"
            value={report?.avg_duration ?? 0}
            suffix=" Jam"
            icon={Users}
            subtitle="Per reservasi"
          />
        </div>

        {/* Charts & Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Chart (8 cols) */}
          <div className="lg:col-span-7 bg-[var(--surface)] p-6 rounded-[24px] border border-[var(--line)] shadow-sm space-y-4">
            <h3 className="font-sans font-bold text-base text-[var(--ink)]">
              Pendapatan per Lapangan (IDR)
            </h3>
            <BarChart
              data={chartData}
              xKey="name"
              yKey="value"
              isCurrency
              height={260}
            />
          </div>

          {/* Right Category Breakdown (5 cols) */}
          <div className="lg:col-span-5 bg-[var(--surface)] p-6 rounded-[24px] border border-[var(--line)] shadow-sm space-y-4">
            <h3 className="font-sans font-bold text-base text-[var(--ink)]">
              Kontribusi per Kategori
            </h3>

            <div className="space-y-3">
              {categoryBreakdown.map((c) => (
                <div
                  key={c.category}
                  className="p-3.5 rounded-[16px] bg-[var(--paper-2)] border border-[var(--line)] flex items-center justify-between"
                >
                  <div className="space-y-1">
                    <Chip tier={c.category} size="md" />
                    <div className="text-[11px] font-mono text-[var(--ink-3)]">
                      {c.count} Pesanan • {c.hours} Jam
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-sm font-bold text-[var(--ink)]">
                      {formatRupiah(c.revenue)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Online vs Walk-in & Tunai vs QRIS Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[var(--surface)] p-5 rounded-[22px] border border-[var(--line)] shadow-sm space-y-3">
            <h3 className="font-sans font-bold text-sm sm:text-base text-[var(--ink)]">
              Sumber Transaksi (Online vs Walk-in)
            </h3>
            <div className="space-y-2.5">
              {(report?.breakdown_by_channel || [
                { channel: 'Online Web', count: 0, revenue: 0 },
                { channel: 'Walk-in / Langsung', count: 0, revenue: 0 },
              ]).map((ch) => (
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
              {(report?.breakdown_by_method || [
                { method: 'QRIS', count: 0, revenue: 0 },
                { method: 'Tunai (Cash)', count: 0, revenue: 0 },
              ]).map((m) => (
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

        {/* Detailed Transactions Table */}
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
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={handleExportCsv}
              disabled={loading}
            >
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
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[var(--ink-3)] font-mono">
                      Memuat data transaksi...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[var(--ink-3)]">
                      Belum ada transaksi terkonfirmasi pada periode ini.
                    </td>
                  </tr>
                ) : (
                  transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-[var(--paper-2)]/60 transition-colors">
                      <td className="py-3 pr-3 font-mono font-bold text-[var(--accent-strong)] whitespace-nowrap">
                        {t.booking_code}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-[var(--ink)]">{formatDateIndo(t.booking_date)}</div>
                        <div className="text-[11px] font-mono text-[var(--ink-3)]">
                          {String(t.start_hour ?? 0).padStart(2, '0')}:00–{String(t.end_hour ?? 0).padStart(2, '0')}:00 WIB ({t.hours_count}j)
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[var(--ink)]">{t.customer_name}</div>
                        <div className="text-[11px] font-mono text-[var(--ink-3)]">{t.whatsapp}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <Chip tier={t.tariff_tier || 'umum'} />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            t.channel === 'Walk-in'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}>
                            {t.channel}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            t.method === 'Tunai'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}>
                            {t.method}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <StatusBadge status={t.payment_status} />
                      </td>
                      <td className="py-3 pl-3 text-right font-mono whitespace-nowrap">
                        <div className="font-bold text-[#0F7D55]">{formatRupiah(t.paid_amount)}</div>
                        {t.remaining > 0 && (
                          <div className="text-[10px] text-amber-600">Sisa {formatRupiah(t.remaining)}</div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default SuperReports;
