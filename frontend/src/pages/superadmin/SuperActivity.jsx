import React, { useState, useEffect } from 'react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { superMenuItems } from './superMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatDate } from '../../utils/format';
import { Table } from '../../components/ui/Table';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { FileText, Download, Search, Filter } from 'lucide-react';

export function SuperActivity() {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  useEffect(() => {
    setLoading(true);
    apiClient.superadmin.getActivityLogs()
      .then((res) => {
        const items = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.activities)
            ? res.data.activities
            : Array.isArray(res.data?.data)
              ? res.data.data
              : [];
        setLogs(items);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const safeLogs = Array.isArray(logs) ? logs : [];

  const STATUS_LABEL = {
    pending_hold: 'Menunggu Verifikasi',
    dp_paid_50: 'DP 50% Terkonfirmasi',
    fully_paid: 'Lunas 100%',
    expired_cancelled: 'Batal / Kedaluwarsa'
  };

  const ACTION_LABEL = {
    LOGIN: 'Login Akun',
    LOGIN_FAILED: 'Login Gagal',
    SUSPICIOUS_BRUTE_FORCE_LOCKOUT: 'Kunci Akun 5x Gagal',
    LOGOUT: 'Logout Akun',
    REGISTER: 'Registrasi Akun',
    UPDATE_PASSWORD: 'Ganti Kata Sandi',
    RESET_PASSWORD_SELF: 'Reset Sandi Mandiri',
    RESET_PASSWORD_ADMIN: 'Reset Sandi Admin',
    BUAT_AKUN_ADMIN: 'Buat Akun Pengelola',
    TRG_BOOKING_INSERT: 'Reservasi Baru (Sistem)',
    TRG_BOOKING_UPDATE: 'Perubahan Reservasi',
    TRG_FIELD_UPDATE: 'Perubahan Tarif / Lapangan',
    UPDATE_FIELD_TARIFF: 'Ubah Tarif & Pengaturan',
    CONFIRM_DP: 'Verifikasi DP 50%',
    CONFIRM_PAYMENT: 'Verifikasi Lunas',
    CANCEL_BOOKING: 'Pembatalan Reservasi',
    MANUAL_BOOKING: 'Booking Langsung (Walk-In)',
    BLOCK_SLOT: 'Blokir Slot Jadwal',
    UNBLOCK_SLOT: 'Buka Blokir Slot'
  };

  const KEY_LABEL = {
    email: 'Email',
    role: 'Peran',
    booking_code: 'Kode Booking',
    booking_date: 'Tanggal Main',
    payment_status: 'Status',
    total_price: 'Total Tarif',
    paid_amount: 'Nominal Dibayar',
    reason: 'Alasan',
    name: 'Nama',
    failed_attempts: 'Jumlah Gagal',
    locked_minutes: 'Durasi Kunci (Menit)'
  };

  const fmtRp = (v) => `Rp${Number(v || 0).toLocaleString('id-ID')}`;

  const formatLogDetail = (row) => {
    if (row.description) return row.description;
    const d = (typeof row.detail === 'object' && row.detail) ? row.detail : {};
    const oldV = (typeof row.old_values === 'object' && row.old_values) ? row.old_values : {};
    const newV = (typeof row.new_values === 'object' && row.new_values) ? row.new_values : {};
    const act = String(row.action || '').toUpperCase();

    if (act === 'TRG_BOOKING_INSERT') {
      return `Reservasi baru ${newV.booking_code || row.entity_id || ''} dicatat untuk tanggal ${newV.booking_date || '-'} dengan status ${STATUS_LABEL[newV.payment_status] || newV.payment_status || '-'} (Total ${fmtRp(newV.total_price)}, dibayar ${fmtRp(newV.paid_amount)}).`;
    }
    if (act === 'TRG_BOOKING_UPDATE') {
      const kode = d.booking_code || row.entity_id || '';
      const fromSt = STATUS_LABEL[oldV.payment_status] || oldV.payment_status || '-';
      const toSt = STATUS_LABEL[newV.payment_status] || newV.payment_status || '-';
      return `Reservasi ${kode} diperbarui: status dari "${fromSt}" menjadi "${toSt}", nominal terbayar ${fmtRp(newV.paid_amount)}.`;
    }
    if (act === 'TRG_FIELD_UPDATE' || act === 'UPDATE_FIELD_TARIFF') {
      return `Pengaturan tarif sewa, jam sesi, atau versi harga lapangan diperbarui menjadi Versi #${newV.version_no || d.version_no || '-'}.`;
    }
    if (act === 'RESET_PASSWORD_ADMIN') {
      return `Super Admin mengatur ulang kata sandi sementara untuk akun ${d.email || 'admin'} (Admin wajib mengganti sandi saat login berikutnya).`;
    }
    if (act === 'BUAT_AKUN_ADMIN') {
      return `Super Admin membuat akun pengelola baru (${d.email || '-'}) dengan peran ${d.role || 'admin'}.`;
    }
    if (act === 'SUSPICIOUS_BRUTE_FORCE_LOCKOUT') {
      return `Keamanan: Akun dikunci sementara selama ${d.locked_minutes || 15} menit karena ${d.failed_attempts || 5} kali percobaan masuk gagal berturut-turut.`;
    }
    if (act === 'REGISTER') {
      return `Pendaftaran akun civitas baru atas nama ${d.name || '-'} (${d.email || '-'}) dengan verifikasi OTP email kampus.`;
    }
    if (act === 'UPDATE_PASSWORD' || act === 'RESET_PASSWORD_SELF') {
      return `Kata sandi akun ${d.email ? `(${d.email}) ` : ''}berhasil diperbarui.`;
    }

    if (!row.detail) return ACTION_LABEL[act] || '-';
    if (typeof row.detail === 'string') return row.detail;
    try {
      return Object.entries(d)
        .filter(([k]) => k !== 'source')
        .map(([k, v]) => `${KEY_LABEL[k] || k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
        .join(' | ');
    } catch {
      return String(row.action || '-');
    }
  };

  const uniqueActions = Array.from(new Set(safeLogs.map((l) => l.action).filter(Boolean))).sort();

  const filteredLogs = safeLogs.filter((l) => {
    const detailText = formatLogDetail(l).toLowerCase();
    const q = searchTerm.toLowerCase();
    const matchSearch =
      detailText.includes(q) ||
      (l.actor_id || l.user_id || '').toLowerCase().includes(q) ||
      (l.action || '').toLowerCase().includes(q) ||
      (l.entity_type || '').toLowerCase().includes(q) ||
      (l.ip_address || '').includes(searchTerm);
    const matchAction = actionFilter === 'all' || l.action === actionFilter;
    return matchSearch && matchAction;
  });

  const exportCSV = () => {
    const headers = ['Waktu', 'Aksi', 'Tipe Entitas', 'Deskripsi', 'IP Address'];
    const rows = filteredLogs.map(l => [
      l.created_at,
      l.action,
      l.entity_type || '-',
      `"${formatLogDetail(l).replace(/"/g, '""')}"`,
      l.ip_address || '-'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Audit_Log_Polisoccer_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const columns = [
    {
      header: 'WAKTU',
      accessor: 'created_at',
      render: (row) => (
        <span className="font-mono text-xs text-slate-500">{formatDate(row.created_at)}</span>
      ),
    },
    {
      header: 'AKSI',
      accessor: 'action',
      render: (row) => (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-sans font-bold uppercase bg-slate-900 text-[var(--accent)] whitespace-nowrap">
          {ACTION_LABEL[row.action] || row.action}
        </span>
      ),
    },
    {
      header: 'ENTITAS',
      accessor: 'entity_type',
      render: (row) => (
        <span className="text-xs font-mono uppercase text-slate-600 whitespace-nowrap">
          {row.entity_type || '-'}
        </span>
      ),
    },
    {
      header: 'DESKRIPSI TINDAKAN',
      accessor: 'detail',
      render: (row) => (
        <span className="text-xs font-sans text-[var(--text)] leading-relaxed block min-w-[260px] max-w-lg">
          {formatLogDetail(row)}
        </span>
      ),
    },
    {
      header: 'IP ADDRESS',
      accessor: 'ip_address',
      render: (row) => (
        <span className="text-[11px] font-mono text-slate-400">{row.ip_address || '127.0.0.1'}</span>
      ),
    },
  ];

  return (
    <DashboardLayout
      role="superadmin"
      menuItems={superMenuItems}
      title="Log Audit & Aktivitas"
      user={user}
    >
      <PageHeader
        title="Jejak Audit Aktivitas Server"
        highlightWord="Audit"
        subtitle="Rekam jejak seluruh aksi penting, perubahan harga sewa, dan persetujuan bayar (append-only)"
        breadcrumbs={[
          { label: 'BERANDA', path: '/' },
          { label: 'SUPER ADMIN', path: '/superadmin' },
          { label: 'LOG AUDIT' }
        ]}
        actions={
          <Button
            variant="secondary"
            size="md"
            icon={<Download className="w-4 h-4" />}
            onClick={exportCSV}
            disabled={filteredLogs.length === 0}
          >
            Ekspor Audit CSV
          </Button>
        }
      />

      <div className="-mt-6 space-y-6">
        {/* Filters */}
        <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-[20px] border border-[var(--line)] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="w-full sm:w-80">
            <Input
              placeholder="Cari dalam log aktivitas..."
              icon={Search}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="w-full sm:w-56">
            <Select
              options={[
                { value: 'all', label: 'Semua Jenis Aksi' },
                ...uniqueActions.map((act) => ({ value: act, label: act })),
              ]}
              value={actionFilter}
              onChange={(val) => setActionFilter(val)}
            />
          </div>
        </div>

        {/* Table View */}
        <Table
          columns={columns}
          data={filteredLogs}
          loading={loading}
          emptyMessage="Tidak ada catatan aktivitas audit yang sesuai."
        />

      </div>
    </DashboardLayout>
  );
}

export default SuperActivity;

