import React, { useEffect, useState } from 'react';
import {
  ShieldCheck, Database, KeyRound, Bot, BarChart3, Layers,
  RefreshCw, CheckCircle2, AlertTriangle, Play, Lock, Unlock, ExternalLink
} from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { superMenuItems } from './superMenu';
import apiClient from '../../api';

const TABS = [
  { id: 'audit', label: 'Audit Hash & Kesehatan', icon: ShieldCheck },
  { id: 'rbac', label: 'RBAC & Maker-Checker', icon: Layers },
  { id: 'finance', label: 'Ledger, Tutup Buku & Analitik', icon: BarChart3 },
  { id: 'master', label: 'Master Data, CSV & Versi', icon: Database },
  { id: 'ops', label: 'API Key, Outbox & Webhook', icon: KeyRound },
  { id: 'ai', label: 'Tata Kelola AI & Text-to-SQL', icon: Bot }
];

export function SuperEnterpriseHub() {
  const [tab, setTab] = useState('audit');
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);

  // State per domain
  const [health, setHealth] = useState(null);
  const [chain, setChain] = useState(null);
  const [errors, setErrors] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [rbac, setRbac] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [windowTrend, setWindowTrend] = useState([]);
  const [pivot, setPivot] = useState([]);
  const [periodCode, setPeriodCode] = useState(new Date().toISOString().slice(0, 7));
  const [units, setUnits] = useState([]);
  const [trash, setTrash] = useState({ fields: [], news: [], users: [] });
  const [csvText, setCsvText] = useState('key,parent_key,label\nUNIT_UKM_SEPAK,UNIT_KEMAHASISWAAN,UKM Sepak Bola Polinela');
  const [apiKeys, setApiKeys] = useState([]);
  const [newKeyOnce, setNewKeyOnce] = useState('');
  const [queues, setQueues] = useState([]);
  const [sqlPrompt, setSqlPrompt] = useState('Tampilkan total pendapatan per kategori penyewa');
  const [sqlResult, setSqlResult] = useState(null);
  const [aiLogs, setAiLogs] = useState({ count: 0, total_est_cost_usd: 0, logs: [] });
  const [aiApprovals, setAiApprovals] = useState([]);
  const [aiEval, setAiEval] = useState(null);
  const [aiSummaries, setAiSummaries] = useState([]);

  const flash = (text, isError = false) => setNotice({ text, isError });

  const loadTab = async (activeTab) => {
    setLoading(true);
    try {
      if (activeTab === 'audit') {
        const [h, c, e, a] = await Promise.allSettled([
          apiClient.enterprise.getSystemHealth(),
          apiClient.enterprise.verifyAuditChain(),
          apiClient.enterprise.getErrorLogs(),
          apiClient.enterprise.getSecurityAlerts()
        ]);
        if (h.status === 'fulfilled') setHealth(h.value?.data);
        if (c.status === 'fulfilled') setChain(c.value?.data);
        if (e.status === 'fulfilled') setErrors(e.value?.data || []);
        if (a.status === 'fulfilled') setAlerts(a.value?.data || []);
      } else if (activeTab === 'rbac') {
        const res = await apiClient.enterprise.getRbac();
        setRbac(res?.data || null);
      } else if (activeTab === 'finance') {
        const [l, wt, pv] = await Promise.allSettled([
          apiClient.enterprise.getLedger({ limit: 40 }),
          apiClient.enterprise.getWindowTrend(),
          apiClient.enterprise.getPivotReport()
        ]);
        if (l.status === 'fulfilled') setLedger(l.value?.data || []);
        if (wt.status === 'fulfilled') setWindowTrend(wt.value?.data || []);
        if (pv.status === 'fulfilled') setPivot(pv.value?.data || []);
      } else if (activeTab === 'master') {
        const [u, t] = await Promise.allSettled([
          apiClient.enterprise.getCampusUnits(),
          apiClient.enterprise.getTrash()
        ]);
        if (u.status === 'fulfilled') setUnits(u.value?.data || []);
        if (t.status === 'fulfilled') setTrash(t.value?.data || { fields: [], news: [], users: [] });
      } else if (activeTab === 'ops') {
        const [k, q] = await Promise.allSettled([
          apiClient.enterprise.listApiKeys(),
          apiClient.enterprise.listQueues()
        ]);
        if (k.status === 'fulfilled') setApiKeys(k.value?.data || []);
        if (q.status === 'fulfilled') setQueues(q.value?.data || []);
      } else if (activeTab === 'ai') {
        const [lg, ap, sm] = await Promise.allSettled([
          apiClient.ai.getLogs(),
          apiClient.ai.listApprovals(),
          apiClient.ai.listSummaries()
        ]);
        if (lg.status === 'fulfilled') setAiLogs(lg.value?.data || { count: 0, total_est_cost_usd: 0, logs: [] });
        if (ap.status === 'fulfilled') setAiApprovals(ap.value?.data || []);
        if (sm.status === 'fulfilled') setAiSummaries(sm.value?.data || []);
      }
    } catch (err) {
      flash(err?.response?.data?.message || 'Gagal memuat modul enterprise.', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTab(tab);
  }, [tab]);

  const handleClosePeriod = async () => {
    try {
      const res = await apiClient.enterprise.closePeriod({ period_code: periodCode });
      flash(res?.message || 'Periode ditutup.');
      loadTab('finance');
    } catch (e) { flash(e?.response?.data?.message || 'Gagal menutup periode.', true); }
  };

  const handleReopenPeriod = async () => {
    const reason = window.prompt('Masukkan alasan audit pembukaan kembali periode:');
    if (!reason) return;
    try {
      const res = await apiClient.enterprise.reopenPeriod({ period_code: periodCode, reason });
      flash(res?.message || 'Periode dibuka kembali.');
      loadTab('finance');
    } catch (e) { flash(e?.response?.data?.message || 'Gagal membuka periode.', true); }
  };

  const handleRunOverdueCursor = async () => {
    try {
      const res = await apiClient.enterprise.runOverdueCursor();
      flash(res?.message || 'Batch cursor keterlambatan selesai.');
    } catch (e) { flash(e?.response?.data?.message || 'Gagal menjalankan batch cursor.', true); }
  };

  const handleImportCsv = async () => {
    try {
      const res = await apiClient.enterprise.importMasterCsv({ target: 'campus_unit', csv: csvText });
      flash(res?.message || 'Impor CSV selesai.');
      loadTab('master');
    } catch (e) { flash(e?.response?.data?.message || 'Gagal impor CSV.', true); }
  };

  const handleRestoreTrash = async (entity_type, id) => {
    try {
      const res = await apiClient.enterprise.restoreTrash({ entity_type, id });
      flash(res?.message || 'Data dipulihkan.');
      loadTab('master');
    } catch (e) { flash(e?.response?.data?.message || 'Gagal memulihkan data.', true); }
  };

  const handleCreateApiKey = async () => {
    const label = window.prompt('Label Kunci API:', 'Integrasi Dashboard Kampus');
    if (!label) return;
    try {
      const res = await apiClient.enterprise.createApiKey({ label, expires_days: 90 });
      setNewKeyOnce(res?.api_key_once || '');
      flash(res?.message || 'API Key berhasil dibuat.');
      loadTab('ops');
    } catch (e) { flash(e?.response?.data?.message || 'Gagal membuat API Key.', true); }
  };

  const handleProcessQueues = async () => {
    try {
      const res = await apiClient.enterprise.processQueuesNow();
      flash(`Antrean diproses: ${JSON.stringify(res?.data || {})}`);
      loadTab('ops');
    } catch (e) { flash(e?.response?.data?.message || 'Gagal memproses antrean.', true); }
  };

  const handleRunTextToSql = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.ai.textToSql({ question: sqlPrompt });
      setSqlResult(res?.data || null);
      flash('Kueri AI baca-saja berhasil dieksekusi pada vw_ai_readonly.');
    } catch (err) {
      flash(err?.response?.data?.message || 'Kueri ditolak oleh penjaga baca-saja AI.', true);
    }
  };

  const handleRunAiEval = async () => {
    try {
      const res = await apiClient.ai.runEvaluation();
      setAiEval(res?.data || null);
      flash(`Evaluasi 20 Uji AI selesai: ${res?.data?.passed}/${res?.data?.total} lulus (${res?.data?.accuracy_pct}%).`);
    } catch (e) { flash(e?.response?.data?.message || 'Gagal menjalankan evaluasi AI.', true); }
  };

  const handleGenerateAiSummary = async () => {
    try {
      await apiClient.ai.generateSummary(periodCode);
      flash('Ringkasan otomatis laporan periode dibuat.');
      loadTab('ai');
    } catch (e) { flash(e?.response?.data?.message || 'Gagal membuat ringkasan.', true); }
  };

  const handleDecideAiApproval = async (id, decision) => {
    try {
      await apiClient.ai.decideApproval(id, { decision });
      flash(`Usulan aksi AI berstatus ${decision}.`);
      loadTab('ai');
    } catch (e) { flash(e?.response?.data?.message || 'Gagal memproses persetujuan AI.', true); }
  };

  const apiDocsUrl = `${(import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '')}/api-docs`;

  return (
    <DashboardLayout role="superadmin" menuItems={superMenuItems}>
      <PageHeader
        title="Pusat Tata Kelola Enterprise (15 Tabel)"
        highlightWord="Enterprise"
        subtitle="Audit Hash Chain SHA-256, RBAC Hierarki CTE, Buku Besar & Tutup Periode, Analitik Window Function, Master Versioning, API Keys, dan Tata Kelola AI Baca-Saja"
      />

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2 mb-5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                active
                  ? 'bg-[#0E2A20] text-white border-[#0E2A20]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => loadTab(tab)}
          className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Segarkan
        </button>
      </div>

      {notice && (
        <div className={`mb-5 px-4 py-3 rounded-xl border text-xs flex items-center gap-2 ${
          notice.isError ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {notice.isError ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* TAB 1: AUDIT HASH & HEALTH */}
      {tab === 'audit' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-bold text-slate-900">Verifikasi Integritas Rantai Hash Audit (SHA-256)</h2>
            {chain ? (
              <div className={`p-3.5 rounded-xl border text-xs ${chain.intact ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-800'}`}>
                <div className="font-bold">{chain.intact ? 'RANTAI LOG AUDIT UTUH (ZERO TAMPERING)' : `TERDETEKSI ${chain.anomalies?.length} ANOMALI`}</div>
                <div className="mt-1">Baris diperiksa: {chain.checked_rows}</div>
                <div className="font-mono text-[10px] break-all mt-1">Hash terakhir: {chain.last_hash}</div>
              </div>
            ) : <div className="text-xs text-slate-500">Memeriksa rantai hash...</div>}

            <h3 className="font-bold text-sm text-slate-900 pt-2">Kesehatan Sistem & Skema Basis Data</h3>
            {health && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-slate-500">Tabel Dasar</div>
                  <div className="text-lg font-extrabold text-[#12A150]">{health.base_tables} / 15</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-slate-500">SQL Views</div>
                  <div className="text-lg font-extrabold text-slate-800">{health.sql_views}</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-slate-500">Latensi DB</div>
                  <div className="text-lg font-extrabold text-slate-800">{health.db_latency_ms} ms</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-slate-500">Memori Heap</div>
                  <div className="font-bold text-slate-800">{health.memory_mb?.heap_used} MB</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-slate-500">Antrean Pending</div>
                  <div className="font-bold text-slate-800">{health.pending_queues}</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-slate-500">Node.js</div>
                  <div className="font-bold text-slate-800">{health.node_version}</div>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900 mb-2">Peringatan Keamanan ({alerts.length})</h3>
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                {alerts.length === 0 ? <div className="text-slate-500">Tidak ada peringatan keamanan.</div> : alerts.slice(0, 10).map((a) => (
                  <div key={a.id} className="p-2 rounded-lg bg-amber-50 border border-amber-200 flex justify-between">
                    <span className="font-mono font-semibold text-amber-900">{a.action}</span>
                    <span className="text-amber-700">{a.ip_address}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 mb-2">Log Galat Aplikasi ({errors.length})</h3>
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                {errors.length === 0 ? <div className="text-slate-500">Tidak ada galat server tercatat.</div> : errors.slice(0, 10).map((e) => (
                  <div key={e.id} className="p-2 rounded-lg bg-red-50 border border-red-200">
                    <div className="font-mono font-bold text-red-800">{e.action}</div>
                    <div className="text-[11px] text-red-700 truncate">{JSON.stringify(e.detail)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RBAC & MAKER-CHECKER */}
      {tab === 'rbac' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 mb-3">Hierarki Peran (SQL Recursive CTE)</h2>
            <div className="space-y-2 text-xs">
              {(rbac?.role_hierarchy_cte || []).map((r) => (
                <div key={r.code} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between">
                  <span className="font-bold text-slate-800">{r.name} ({r.code})</span>
                  <span className="font-mono text-emerald-700">{r.path}</span>
                </div>
              ))}
            </div>
            <h3 className="font-bold text-sm text-slate-900 mt-4 mb-2">Daftar Izin Atomik ({rbac?.permissions?.length || 0})</h3>
            <div className="flex flex-wrap gap-1.5">
              {(rbac?.permissions || []).map((p) => (
                <span key={p.id} className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-mono text-emerald-800">
                  {p.code}
                </span>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-bold text-slate-900">Antrean Persetujuan Perubahan Peran (Maker-Checker)</h2>
            <div className="space-y-2 text-xs">
              {(rbac?.approval_requests || []).length === 0 ? (
                <div className="text-slate-500">Belum ada permintaan perubahan peran.</div>
              ) : (
                rbac.approval_requests.map((reqItem) => (
                  <div key={reqItem.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold">{reqItem.name}</div>
                      <div className="text-slate-500">Status: {reqItem.status} | Alasan: {reqItem.reason}</div>
                    </div>
                    {reqItem.status === 'pending' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => apiClient.enterprise.decideRoleChange(reqItem.id, 'approved').then(() => { flash('Disetujui.'); loadTab('rbac'); }).catch((e) => flash(e?.response?.data?.message || 'Ditolak SoD.', true))}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          Setuju
                        </button>
                        <button
                          type="button"
                          onClick={() => apiClient.enterprise.decideRoleChange(reqItem.id, 'rejected').then(() => { flash('Ditolak.'); loadTab('rbac'); }).catch((e) => flash(e?.response?.data?.message || 'Gagal.', true))}
                          className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LEDGER, TUTUP PERIODE & ANALITIK WINDOW/PIVOT */}
      {tab === 'finance' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center gap-3">
            <label className="text-xs font-bold text-slate-700">Periode Akuntansi (YYYY-MM):</label>
            <input
              type="month"
              value={periodCode}
              onChange={(e) => setPeriodCode(e.target.value)}
              className="text-xs border border-slate-200 rounded-xl px-3 py-2"
            />
            <button type="button" onClick={handleClosePeriod} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer">
              <Lock className="w-3.5 h-3.5" /> Tutup & Kunci Periode
            </button>
            <button type="button" onClick={handleReopenPeriod} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold cursor-pointer">
              <Unlock className="w-3.5 h-3.5" /> Buka Kembali (Audit)
            </button>
            <button type="button" onClick={handleRunOverdueCursor} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0E2A20] text-white text-xs font-semibold cursor-pointer ml-auto">
              <Play className="w-3.5 h-3.5" /> Jalankan Batch Cursor Keterlambatan
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-bold text-sm text-slate-900 mb-3">Analitik Tren Window Function (vw_laporan_window_tren)</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left">
                      <th className="p-2">Periode</th>
                      <th className="p-2">Pendapatan</th>
                      <th className="p-2">Akumulasi (Running)</th>
                      <th className="p-2">Delta MoM</th>
                      <th className="p-2">Rank</th>
                    </tr>
                  </thead>
                  <tbody>
                    {windowTrend.length === 0 ? (
                      <tr><td colSpan="5" className="p-3 text-slate-500">Belum ada data tren bulanan.</td></tr>
                    ) : windowTrend.map((r, idx) => (
                      <tr key={`${r.period_month}-${r.tariff_tier}-${idx}`} className="border-b border-slate-100">
                        <td className="p-2 font-mono">{r.period_month} ({r.tariff_tier})</td>
                        <td className="p-2">Rp{Number(r.revenue || 0).toLocaleString('id-ID')}</td>
                        <td className="p-2 font-semibold text-emerald-700">Rp{Number(r.running_total_revenue || 0).toLocaleString('id-ID')}</td>
                        <td className="p-2">Rp{Number(r.revenue_diff || 0).toLocaleString('id-ID')}</td>
                        <td className="p-2 font-bold">#{r.tier_rank_in_month}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-bold text-sm text-slate-900 mb-3">Laporan Pivot Kategori per Bulan</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left">
                      <th className="p-2">Bulan</th>
                      <th className="p-2">Mahasiswa</th>
                      <th className="p-2">Karyawan</th>
                      <th className="p-2">Umum</th>
                      <th className="p-2">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pivot.length === 0 ? (
                      <tr><td colSpan="5" className="p-3 text-slate-500">Belum ada data pivot tahun berjalan.</td></tr>
                    ) : pivot.map((p) => (
                      <tr key={p.bulan} className="border-b border-slate-100">
                        <td className="p-2 font-mono">{p.bulan}</td>
                        <td className="p-2">Rp{Number(p.mahasiswa || 0).toLocaleString('id-ID')}</td>
                        <td className="p-2">Rp{Number(p.karyawan || 0).toLocaleString('id-ID')}</td>
                        <td className="p-2">Rp{Number(p.umum || 0).toLocaleString('id-ID')}</td>
                        <td className="p-2 font-bold">Rp{Number(p.grand_total || 0).toLocaleString('id-ID')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="font-bold text-sm text-slate-900 mb-3">Buku Besar Mutasi, Jurnal Pembalik & Rekap Harian ({ledger.length})</h3>
            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left">
                    <th className="p-2">Jenis</th>
                    <th className="p-2">Periode</th>
                    <th className="p-2">Booking</th>
                    <th className="p-2">Arah</th>
                    <th className="p-2">Nominal</th>
                    <th className="p-2">Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.length === 0 ? (
                    <tr><td colSpan="6" className="p-3 text-slate-500">Belum ada baris buku besar.</td></tr>
                  ) : ledger.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100">
                      <td className="p-2 font-mono">{l.entry_type}</td>
                      <td className="p-2">{l.period_code}</td>
                      <td className="p-2 font-mono">{l.booking_code || '-'}</td>
                      <td className="p-2 uppercase">{l.direction}</td>
                      <td className="p-2 font-semibold">Rp{Number(l.amount || 0).toLocaleString('id-ID')}</td>
                      <td className="p-2 text-slate-600">{l.note || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MASTER DATA ENTERPRISE */}
      {tab === 'master' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-bold text-slate-900">Pohon Unit Kampus Polinela (SQL Recursive CTE)</h2>
            <div className="space-y-1.5 text-xs">
              {units.map((u) => (
                <div key={u.key} style={{ paddingLeft: `${Number(u.depth || 0) * 16 + 8}px` }} className="py-1.5 pr-2 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="font-bold text-slate-800">{u.value}</span>
                  <span className="text-[11px] font-mono text-slate-500 ml-2">({u.key})</span>
                </div>
              ))}
            </div>

            <h3 className="font-bold text-sm text-slate-900 pt-2">Impor Massal CSV Unit Kampus (Validasi per Baris)</h3>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full font-mono text-xs border border-slate-200 rounded-xl p-2.5"
            />
            <button type="button" onClick={handleImportCsv} className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer">
              Jalankan Impor CSV Idempoten
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-bold text-slate-900">Data Terhapus Lunak (Soft-Delete & Pemulihan)</h2>
            {['fields', 'news', 'users'].map((group) => (
              <div key={group}>
                <div className="text-xs font-bold uppercase text-slate-500 mb-1">{group} ({(trash[group] || []).length})</div>
                {(trash[group] || []).length === 0 ? (
                  <div className="text-xs text-slate-400 mb-2">Kosong.</div>
                ) : (
                  trash[group].map((item) => (
                    <div key={item.id} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs mb-1.5">
                      <span>{item.name || item.title || item.full_name}</span>
                      <button
                        type="button"
                        onClick={() => handleRestoreTrash(group === 'fields' ? 'field' : group === 'users' ? 'user' : 'news', item.id)}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Pulihkan
                      </button>
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: API KEY, OUTBOX & WEBHOOK */}
      {tab === 'ops' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900">Kunci API Ter-Hash (SHA-256)</h2>
              <div className="flex gap-2">
                <a href={apiDocsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700">
                  <ExternalLink className="w-3.5 h-3.5" /> OpenAPI Docs
                </a>
                <button type="button" onClick={handleCreateApiKey} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer">
                  + Buat API Key
                </button>
              </div>
            </div>
            {newKeyOnce && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs">
                <div className="font-bold text-amber-900">Salin sekarang (tampil satu kali):</div>
                <code className="block mt-1 font-mono break-all text-amber-950">{newKeyOnce}</code>
              </div>
            )}
            <div className="space-y-2 text-xs">
              {apiKeys.length === 0 ? <div className="text-slate-500">Belum ada kunci API.</div> : apiKeys.map((k) => (
                <div key={k.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-bold">{k.title}</div>
                    <div className="text-[11px] font-mono text-slate-500">Prefix: {k.payload?.prefix}... | Status: {k.status}</div>
                  </div>
                  {k.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => apiClient.enterprise.revokeApiKey(k.id).then(() => { flash('API Key dicabut.'); loadTab('ops'); })}
                      className="text-red-600 font-semibold hover:underline cursor-pointer"
                    >
                      Cabut
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900">Antrean Email Outbox, Webhook HMAC & Job ({queues.length})</h2>
              <button type="button" onClick={handleProcessQueues} className="px-3 py-1.5 rounded-xl bg-[#0E2A20] text-white text-xs font-semibold cursor-pointer">
                Proses Antrean Sekarang
              </button>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {queues.length === 0 ? <div className="text-slate-500">Antrean kosong.</div> : queues.map((q) => (
                <div key={q.id} className="p-2.5 rounded-xl border border-slate-200 flex justify-between items-center">
                  <div>
                    <div className="font-bold">{q.title}</div>
                    <div className="text-[11px] text-slate-500">{q.domain} | Retry: {q.retry_count}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[10px] uppercase">{q.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: TATA KELOLA AI & TEXT-TO-SQL */}
      {tab === 'ai' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-900">Kueri Data Bahasa Alami Baca-Saja (Text-to-SQL pada vw_ai_readonly)</h2>
              <div className="flex gap-2">
                <button type="button" onClick={handleGenerateAiSummary} className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold cursor-pointer">
                  Buat Ringkasan Laporan AI
                </button>
                <button type="button" onClick={handleRunAiEval} className="px-3 py-1.5 rounded-xl bg-[#0E2A20] text-white text-xs font-semibold cursor-pointer">
                  Jalankan Uji Evaluasi 20 Pertanyaan AI
                </button>
              </div>
            </div>
            <form onSubmit={handleRunTextToSql} className="flex gap-2">
              <input
                type="text"
                value={sqlPrompt}
                onChange={(e) => setSqlPrompt(e.target.value)}
                className="flex-1 text-xs border border-slate-200 rounded-xl px-3 py-2"
                placeholder="Contoh: Tampilkan total pendapatan per kategori penyewa"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer">
                Eksekusi Baca-Saja
              </button>
            </form>
            {sqlResult && (
              <div className="space-y-2">
                <div className="text-[11px] font-mono bg-slate-900 text-emerald-300 p-3 rounded-xl overflow-x-auto">
                  {sqlResult.generated_sql}
                </div>
                <div className="text-xs text-slate-600">Mode koneksi: <b>{sqlResult.connection_mode}</b> | Baris: <b>{sqlResult.row_count}</b></div>
                <pre className="text-[11px] bg-slate-50 border border-slate-200 rounded-xl p-3 max-h-48 overflow-auto">
                  {JSON.stringify(sqlResult.rows, null, 2)}
                </pre>
              </div>
            )}
            {aiEval && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                <div className="font-bold text-emerald-900">
                  Hasil Benchmark 20 Pertanyaan AI: {aiEval.passed}/{aiEval.total} Lulus ({aiEval.accuracy_pct}%)
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-bold text-sm text-slate-900">Antrean Persetujuan Manusia (Human-in-the-Loop, {aiApprovals.length})</h3>
              <div className="space-y-2 text-xs max-h-56 overflow-y-auto">
                {aiApprovals.length === 0 ? <div className="text-slate-500">Tidak ada usulan perubahan AI tertunda.</div> : aiApprovals.map((ap) => (
                  <div key={ap.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold">{ap.title}</div>
                      <div className="text-[11px] text-slate-500">Status: {ap.status}</div>
                    </div>
                    {ap.status === 'pending' && (
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => handleDecideAiApproval(ap.id, 'approved')} className="px-2 py-1 rounded bg-emerald-600 text-white cursor-pointer">Setuju</button>
                        <button type="button" onClick={() => handleDecideAiApproval(ap.id, 'rejected')} className="px-2 py-1 rounded bg-red-600 text-white cursor-pointer">Tolak</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-bold text-sm text-slate-900">
                Log Pemakaian & Biaya AI ({aiLogs.count} panggilan | Est. ${aiLogs.total_est_cost_usd})
              </h3>
              <div className="space-y-2 text-xs max-h-56 overflow-y-auto">
                {(aiSummaries || []).slice(0, 2).map((s) => (
                  <div key={s.id} className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="font-bold text-emerald-900">{s.title}</div>
                    <div className="text-[11px] text-emerald-800 mt-1">{s.payload?.summary}</div>
                  </div>
                ))}
                {(aiLogs.logs || []).slice(0, 8).map((lg) => (
                  <div key={lg.id} className="p-2 rounded-lg border border-slate-100 flex justify-between">
                    <span className="truncate max-w-[70%] font-mono text-[11px]">{lg.ref_key}: {lg.title}</span>
                    <span className="text-slate-500">{lg.payload?.tokens_total || 0} tok</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export default SuperEnterpriseHub;
