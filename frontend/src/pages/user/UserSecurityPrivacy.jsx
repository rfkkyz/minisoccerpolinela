import React, { useEffect, useState } from 'react';
import {
  ShieldCheck, Laptop, LogOut, History, Lock, Link2, Download,
  Trash2, Bell, CheckCircle2, AlertTriangle, Activity
} from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { userMenuItems } from './userMenu';
import { adminMenuItems } from '../admin/adminMenu';
import { useAuth } from '../../context/AuthContext';
import apiClient from '../../api';

export function UserSecurityPrivacy({ roleMode = 'user' }) {
  const { user, logout } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [loginHistory, setLoginHistory] = useState([]);
  const [googleLinks, setGoogleLinks] = useState([]);
  const [activities, setActivities] = useState([]);
  const [twoFa, setTwoFa] = useState(Boolean(user?.two_factor_enabled));
  const [prefs, setPrefs] = useState({ email_booking: true, email_security: true, in_app_alerts: true });
  const [googleEmail, setGoogleEmail] = useState(user?.email || '');
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sRes, hRes, gRes, aRes] = await Promise.allSettled([
        apiClient.enterprise.getSessions(),
        apiClient.enterprise.getLoginHistory(),
        apiClient.enterprise.getGoogleLinks(),
        apiClient.enterprise.getMyActivities()
      ]);
      if (sRes.status === 'fulfilled') setSessions(sRes.value?.data || []);
      if (hRes.status === 'fulfilled') setLoginHistory(hRes.value?.data || []);
      if (gRes.status === 'fulfilled') setGoogleLinks(gRes.value?.data || []);
      if (aRes.status === 'fulfilled') setActivities(aRes.value?.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const flash = (text, isError = false) => setMsg({ text, isError });

  const handleToggle2Fa = async () => {
    try {
      const nextVal = !twoFa;
      const res = await apiClient.enterprise.toggleTwoFactor(nextVal);
      setTwoFa(nextVal);
      flash(res?.message || 'Status 2FA diperbarui.');
    } catch (e) {
      flash(e?.response?.data?.message || 'Gagal memperbarui 2FA.', true);
    }
  };

  const handleRevokeSession = async (id) => {
    try {
      await apiClient.enterprise.revokeSession(id);
      flash('Sesi perangkat dicabut.');
      loadAll();
    } catch (e) {
      flash(e?.response?.data?.message || 'Gagal mencabut sesi.', true);
    }
  };

  const handleTrustDevice = async (id) => {
    try {
      const res = await apiClient.enterprise.toggleTrustDevice(id);
      flash(res?.message || 'Status perangkat diperbarui.');
      loadAll();
    } catch (e) {
      flash(e?.response?.data?.message || 'Gagal memperbarui perangkat.', true);
    }
  };

  const handleRevokeAll = async () => {
    if (!window.confirm('Akhiri semua sesi perangkat aktif Anda sekarang?')) return;
    try {
      await apiClient.enterprise.revokeAllSessions();
      logout();
    } catch (e) {
      flash(e?.response?.data?.message || 'Gagal mengakhiri semua sesi.', true);
    }
  };

  const handleLinkGoogle = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.enterprise.linkGoogle({ google_email: googleEmail });
      flash(res?.message || 'Akun Google ditautkan.');
      loadAll();
    } catch (err) {
      flash(err?.response?.data?.message || 'Gagal menautkan akun Google.', true);
    }
  };

  const handleUnlinkGoogle = async () => {
    try {
      const res = await apiClient.enterprise.unlinkGoogle();
      flash(res?.message || 'Tautan Google dilepas.');
      loadAll();
    } catch (err) {
      flash(err?.response?.data?.message || 'Gagal melepas tautan Google.', true);
    }
  };

  const handleSavePrefs = async () => {
    try {
      const res = await apiClient.enterprise.updateNotificationPrefs(prefs);
      flash(res?.message || 'Preferensi notifikasi disimpan.');
    } catch (e) {
      flash(e?.response?.data?.message || 'Gagal menyimpan preferensi.', true);
    }
  };

  const handleRecordConsent = async () => {
    try {
      const res = await apiClient.enterprise.savePrivacyConsent('v1.0-2026');
      flash(res?.message || 'Persetujuan privasi tercatat.');
    } catch (e) {
      flash(e?.response?.data?.message || 'Gagal mencatat persetujuan.', true);
    }
  };

  const handleExportMyData = async () => {
    try {
      const res = await apiClient.enterprise.exportMyData();
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `data_pribadi_polisoccer_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flash('Salinan data pribadi (JSON) berhasil diunduh.');
    } catch (e) {
      flash(e?.response?.data?.message || 'Gagal mengekspor data pribadi.', true);
    }
  };

  const handleAnonymize = async () => {
    const confirmText = window.prompt('Ketik ANONIMISASI untuk mengonfirmasi penghapusan permanen data pribadi akun Anda (laporan keuangan agregat tetap terjaga):');
    if (confirmText !== 'ANONIMISASI') return;
    try {
      await apiClient.enterprise.anonymizeMyAccount('Permintaan mandiri hak privasi pengguna');
      logout();
    } catch (e) {
      flash(e?.response?.data?.message || 'Gagal melakukan anonimisasi.', true);
    }
  };

  return (
    <DashboardLayout
      role={roleMode}
      menuItems={roleMode === 'admin' ? adminMenuItems : userMenuItems}
    >
      <PageHeader
        title="Keamanan Akun & Privasi"
        highlightWord="Privasi"
        subtitle="Kelola sesi perangkat aktif, verifikasi 2 langkah (2FA), tautan Google, preferensi notifikasi, dan hak data pribadi Anda"
      />

      {msg && (
        <div className={`mb-5 px-4 py-3 rounded-xl border text-sm flex items-center gap-2 ${
          msg.isError ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {msg.isError ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. 2FA & Google OAuth */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Lock className="w-5 h-5 text-[#12A150]" />
              <h2 className="font-bold text-slate-900">Verifikasi 2 Langkah (2FA OTP Surel)</h2>
            </div>
            <button
              type="button"
              onClick={handleToggle2Fa}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                twoFa
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-100 text-slate-700 border-slate-300'
              }`}
            >
              {twoFa ? '2FA Aktif' : 'Aktifkan 2FA'}
            </button>
          </div>
          <p className="text-xs text-slate-600">
            Saat aktif, setiap upaya masuk akun memerlukan kode OTP 6 digit yang dikirim ke alamat surel kampus Anda.
          </p>

          <hr className="border-slate-100" />

          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link2 className="w-4 h-4 text-[#12A150]" />
              <h3 className="font-bold text-sm text-slate-900">Tautan Masuk Google (OAuth 2.0)</h3>
            </div>
            {googleLinks.length > 0 ? (
              <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                <div className="text-xs">
                  <div className="font-bold text-emerald-900">Tertaut: {googleLinks[0].title}</div>
                  <div className="text-emerald-700">Provider: Google OAuth</div>
                </div>
                <button
                  type="button"
                  onClick={handleUnlinkGoogle}
                  className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                >
                  Lepas Tautan
                </button>
              </div>
            ) : (
              <form onSubmit={handleLinkGoogle} className="flex gap-2">
                <input
                  type="email"
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="email.kampus@student.polinela.ac.id"
                  className="flex-1 text-xs border border-slate-200 rounded-xl px-3 py-2"
                  required
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-[#0E2A20] text-white text-xs font-semibold cursor-pointer"
                >
                  Tautkan Google
                </button>
              </form>
            )}
          </div>
        </div>

        {/* 2. Preferensi Notifikasi & Hak Privasi */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#12A150]" />
            <h2 className="font-bold text-slate-900">Preferensi Notifikasi & Hak Privasi</h2>
          </div>
          <div className="space-y-2 text-xs text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={prefs.email_booking}
                onChange={(e) => setPrefs({ ...prefs, email_booking: e.target.checked })}
              />
              Notifikasi surel perubahan status reservasi
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={prefs.email_security}
                onChange={(e) => setPrefs({ ...prefs, email_security: e.target.checked })}
              />
              Peringatan keamanan login perangkat baru & lockout
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={prefs.in_app_alerts}
                onChange={(e) => setPrefs({ ...prefs, in_app_alerts: e.target.checked })}
              />
              Notifikasi dalam aplikasi (lonceng & @mention)
            </label>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleSavePrefs}
              className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              Simpan Preferensi
            </button>
            <button
              type="button"
              onClick={handleRecordConsent}
              className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Catat Persetujuan Privasi v1.0
            </button>
            <button
              type="button"
              onClick={handleExportMyData}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Unduh Data Pribadi (JSON)
            </button>
            {roleMode === 'user' && (
              <button
                type="button"
                onClick={handleAnonymize}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Anonimisasi Akun
              </button>
            )}
          </div>
        </div>

        {/* 3. Daftar Sesi Aktif */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Laptop className="w-5 h-5 text-[#12A150]" />
              <h2 className="font-bold text-slate-900">Sesi Perangkat Aktif ({sessions.length})</h2>
            </div>
            <button
              type="button"
              onClick={handleRevokeAll}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar Semua Perangkat
            </button>
          </div>
          {loading ? (
            <div className="text-xs text-slate-500">Memuat sesi...</div>
          ) : sessions.length === 0 ? (
            <div className="text-xs text-slate-500">Belum ada sesi tercatat.</div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {sessions.map((s) => (
                <div key={s.id} className="border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{s.device_info || s.title}</div>
                    <div className="text-[11px] text-slate-500">
                      IP: {s.ip_address || '-'} | Status: <span className="font-semibold uppercase">{s.status}</span>
                      {s.is_trusted ? ' | Perangkat Terpercaya' : ''}
                    </div>
                  </div>
                  {s.status === 'active' && (
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTrustDevice(s.id)}
                        className="px-2 py-1 text-[11px] rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 cursor-pointer"
                      >
                        {s.is_trusted ? 'Batal Percaya' : 'Percayai'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRevokeSession(s.id)}
                        className="px-2 py-1 text-[11px] rounded-lg border border-red-200 bg-red-50 text-red-700 cursor-pointer"
                      >
                        Cabut
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. Riwayat Login & Aktivitas Pribadi */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[#12A150]" />
            <h2 className="font-bold text-slate-900">Riwayat Login Terakhir</h2>
          </div>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {loginHistory.length === 0 ? (
              <div className="text-xs text-slate-500">Belum ada riwayat login enterprise tercatat.</div>
            ) : (
              loginHistory.slice(0, 10).map((h) => (
                <div key={h.id} className="text-xs flex items-center justify-between border-b border-slate-100 pb-1.5">
                  <div>
                    <span className="font-semibold text-slate-800">{h.title}</span>
                    <span className="text-slate-500 ml-2">({h.ip_address || '-'})</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    h.status === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                  }`}>
                    {h.status}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <Activity className="w-4 h-4 text-[#12A150]" />
            <h3 className="font-bold text-sm text-slate-900">Aktivitas Terbaru Akun Anda</h3>
          </div>
          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {activities.length === 0 ? (
              <div className="text-xs text-slate-500">Belum ada catatan aktivitas.</div>
            ) : (
              activities.slice(0, 8).map((a) => (
                <div key={a.id} className="text-xs text-slate-600 flex justify-between">
                  <span className="font-mono text-[11px]">{a.action}</span>
                  <span className="text-[11px] text-slate-400">{String(a.created_at || '').slice(0, 16)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default UserSecurityPrivacy;
