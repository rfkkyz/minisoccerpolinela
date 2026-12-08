import React, { useState, useEffect } from 'react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { adminMenuItems } from './adminMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../utils/errorMessage';
import { Table } from '../../components/ui/Table';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/layout/PageHeader';
import { Chip } from '../../components/ui/Chip';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { 
  Users, Search, ShieldCheck, ShieldAlert, 
  CheckCircle2, XCircle, Eye, KeyRound 
} from 'lucide-react';

export function AdminUsers() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Review Identity Modal State
  const [selectedUser, setSelectedUser] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  const fetchUsers = () => {
    setLoading(true);
    apiClient.admin.getUsers()
      .then((res) => {
        const items = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.users)
            ? res.data.users
            : Array.isArray(res.data?.data)
              ? res.data.data
              : [];
        setUsers(items);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleVerifyIdentity = async (verified) => {
    if (!selectedUser) return;
    setActionLoading(true);
    setNotice(null);

    try {
      await apiClient.admin.verifyUserIdentity(selectedUser.id, {
        status: verified ? 'verified' : 'rejected'
      });
      setNotice({
        type: 'success',
        text: `Status identitas ${selectedUser.full_name || selectedUser.email} diubah menjadi ${verified ? 'Terverifikasi' : 'Ditolak'}.`
      });
      setSelectedUser(null);
      fetchUsers();
    } catch (err) {
      setNotice({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetPassword = async (targetUser) => {
    if (!targetUser) return;
    const confirmReset = window.confirm(
      `Reset kata sandi akun "${targetUser.name || targetUser.full_name || targetUser.email}" ke password default "Poli1234#"?\n\nPengguna akan diminta mengganti kata sandi saat pertama kali login.`
    );
    if (!confirmReset) return;

    setNotice(null);
    try {
      const res = await apiClient.admin.resetUserPassword(targetUser.id, {});
      setNotice({
        type: 'success',
        text: res.message || 'Kata sandi berhasil direset ke "Poli1234#".'
      });
      fetchUsers();
    } catch (err) {
      setNotice({ type: 'error', text: getErrorMessage(err) });
    }
  };

  const safeUsers = Array.isArray(users) ? users : [];

  const filteredUsers = safeUsers.filter((u) => {
    const matchSearch = (u.full_name || u.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.username || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.phone || u.whatsapp || '').includes(searchTerm);
    const matchCat = categoryFilter === 'all' || u.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const buildIdentityImageUrl = (rawPath) => {
    if (!rawPath) return '';
    if (String(rawPath).startsWith('http')) return rawPath;
    const clean = String(rawPath).replace(/^\/?uploads\//, '').replace(/^\/+/, '');
    if (clean.startsWith('identity/')) return `/api/admin/files/${clean}`;
    return `/api/admin/files/identity/${clean}`;
  };

  const columns = [
    {
      header: 'PENGGUNA',
      accessor: 'full_name',
      render: (row) => (
        <div className="text-xs font-mono">
          <div className="font-bold text-[var(--text)]">{row.full_name || row.name || row.username || '-'}</div>
          <div className="text-slate-400">{row.email} • {row.phone || row.whatsapp || '-'}</div>
        </div>
      ),
    },
    {
      header: 'KATEGORI',
      accessor: 'category',
      render: (row) => (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-slate-100 text-slate-700">
          {row.category}
        </span>
      ),
    },
    {
      header: 'NPM / NIP & STATUS',
      accessor: 'identity_status',
      render: (row) => {
        const status = row.identity_status || row.identity_verification_status || 'none';
        if (row.category === 'umum') {
          return <span className="text-[11px] font-mono text-slate-400">Umum</span>;
        }
        return (
          <div className="space-y-1">
            {row.identity_number && (
              <div className="text-xs font-mono font-bold text-slate-800">{row.identity_number}</div>
            )}
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
              status === 'verified'
                ? 'bg-emerald-100 text-emerald-800'
                : status === 'rejected'
                ? 'bg-rose-100 text-rose-800'
                : 'bg-amber-100 text-amber-800'
            }`}>
              {status === 'verified' ? 'Email Kampus Terverifikasi' : status}
            </span>
          </div>
        );
      },
    },
    {
      header: 'TERDAFTAR',
      accessor: 'created_at',
      render: (row) => (
        <span className="text-xs font-mono text-slate-400">{formatDate(row.created_at)}</span>
      ),
    },
    {
      header: 'AKSI',
      accessor: 'id',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          {row.category !== 'umum' && (
            <button
              onClick={() => setSelectedUser(row)}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--text)] hover:bg-black text-white font-mono text-[11px] font-bold uppercase cursor-pointer"
            >
              Detail
            </button>
          )}
          <button
            onClick={() => handleResetPassword(row)}
            className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-mono text-[11px] font-bold uppercase cursor-pointer flex items-center gap-1"
            title="Reset Password Pengguna"
          >
            <KeyRound className="w-3 h-3" />
            <span>Reset Sandi</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <DashboardLayout
      role={user?.role === 'superadmin' ? 'superadmin' : 'admin'}
      menuItems={adminMenuItems}
      title="Data Pengguna"
      user={user}
    >
      <PageHeader
        title="Data Pengguna & Sivitas Polinela"
        highlightWord="Sivitas"
        subtitle="Daftar akun Mahasiswa dan Karyawan/Dosen Polinela yang terverifikasi lewat kode OTP email kampus"
        breadcrumbs={[
          { label: 'BERANDA', path: '/' },
          { label: 'ADMINISTRATOR', path: '/admin' },
          { label: 'PENGGUNA' }
        ]}
      />

      <div className="-mt-6 space-y-6">
        {notice && (
          <div className={`p-3.5 rounded-[14px] border text-xs font-semibold flex items-center justify-between gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}>
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-[11px] underline cursor-pointer">Tutup</button>
          </div>
        )}

        {/* Filters */}
        <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-[20px] border border-[var(--line)] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="w-full sm:w-80">
            <Input
              placeholder="Cari nama, email, WA..."
              icon={Search}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="w-full sm:w-56">
            <Select
              options={[
                { value: 'all', label: 'Semua Kategori' },
                { value: 'mahasiswa', label: 'Mahasiswa' },
                { value: 'karyawan', label: 'Karyawan' },
                { value: 'umum', label: 'Umum' }
              ]}
              value={categoryFilter}
              onChange={(val) => setCategoryFilter(val)}
            />
          </div>
        </div>

        {/* Table View */}
        <Table
          columns={columns}
          data={filteredUsers}
          loading={loading}
          emptyMessage="Tidak ada pengguna yang sesuai."
        />

      </div>

      {/* Review Identity Document Modal */}
      {selectedUser && (
        <Modal
          isOpen={!!selectedUser}
          onClose={() => setSelectedUser(null)}
          title={`Detail Akun: ${selectedUser.full_name || selectedUser.name || selectedUser.username}`}
        >
          <div className="space-y-4 font-mono text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div>Email Kampus: <strong>{selectedUser.email}</strong></div>
              <div>WhatsApp: <strong>{selectedUser.phone || selectedUser.whatsapp || '-'}</strong></div>
              <div>Kategori: <strong className="uppercase text-[var(--accent-strong)]">{selectedUser.category}</strong></div>
              <div>NPM / NIP: <strong>{selectedUser.identity_number || '-'}</strong></div>
            </div>

            {selectedUser.identity_card_path ? (
              <div className="space-y-1.5">
                <span className="text-slate-500 uppercase font-semibold block">FOTO KARTU IDENTITAS:</span>
                <div className="rounded-2xl overflow-hidden bg-slate-900 border border-slate-200">
                  <img
                    src={buildIdentityImageUrl(selectedUser.identity_card_path)}
                    alt="KTM/KTA"
                    className="w-full max-h-72 object-contain"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = 'https://placehold.co/600x400?text=Dokumen+Identitas';
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-sans text-xs flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Akun diverifikasi menggunakan <strong>kode OTP email kampus Polinela</strong> (tanpa unggah foto KTM). Verifikasi fisik dilakukan di lapangan saat check-in.
                </span>
              </div>
            )}

            <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
              <button
                onClick={() => handleVerifyIdentity(false)}
                disabled={actionLoading}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-50/80 hover:bg-rose-100 text-rose-700 font-bold uppercase cursor-pointer border border-rose-300 shadow-sm transition-all duration-200 active:scale-95"
              >
                Cabut Verifikasi
              </button>
              <button
                onClick={() => handleVerifyIdentity(true)}
                disabled={actionLoading}
                className="btn-liquid-primary flex-1 py-2.5 px-4 rounded-xl font-bold uppercase cursor-pointer"
              >
                Tandai Terverifikasi
              </button>
            </div>
          </div>
        </Modal>
      )}

    </DashboardLayout>
  );
}

export default AdminUsers;

