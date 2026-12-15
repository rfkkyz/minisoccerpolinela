import React, { useState, useEffect, useMemo } from 'react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { superMenuItems } from './superMenu';
import { adminMenuItems } from '../admin/adminMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah } from '../../utils/format';
import { getErrorMessage } from '../../utils/errorMessage';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { 
  Sun, Moon, Percent, Tag, Save, CheckCircle2, 
  AlertCircle, Clock, Users, GraduationCap, 
  Briefcase, MapPin, Minus, Plus, QrCode, Upload, Trash2, MessageCircle
} from 'lucide-react';

const CATEGORY_LIST = [
  { key: 'umum', dayKey: 'price_umum', nightKey: 'price_umum_malam', label: 'Umum', icon: Users },
  { key: 'mahasiswa', dayKey: 'price_mahasiswa', nightKey: 'price_mahasiswa_malam', label: 'Mahasiswa', icon: GraduationCap },
  { key: 'karyawan', dayKey: 'price_karyawan', nightKey: 'price_karyawan_malam', label: 'Karyawan', icon: Briefcase }
];

export function SuperFields() {
  const { user } = useAuth();
  const isSuper = user?.role === 'superadmin';
  const menuItems = isSuper ? superMenuItems : adminMenuItems;

  const [selectedFieldId, setSelectedFieldId] = useState(1);
  const [saveLoading, setSaveLoading] = useState(false);
  const [qrisUploading, setQrisUploading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [form, setForm] = useState({
    name: 'Lapangan Mini Soccer Polinela',
    admin_whatsapp: '6285832303702',
    qris_image_path: null,
    price_umum: 150000,
    price_mahasiswa: 100000,
    price_karyawan: 120000,
    price_umum_malam: 200000,
    price_mahasiswa_malam: 135000,
    price_karyawan_malam: 160000,
    day_start_hour: 6,
    night_start_hour: 15,
    close_hour: 24,
    discount_active: false,
    discount_percent: 0,
    discount_amount: 0,
    discount_label: '',
    status: 'active',
  });

  const backendOrigin = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');

  const populateFormFromField = (f) => {
    if (!f) return;
    const dayStart = Number(f.day_start_hour || 6);
    const nightStart = Math.max(dayStart + 2, Number(f.night_start_hour || 15));
    const closeHr = Math.max(nightStart + 2, Number(f.close_hour || 24));
    setForm({
      name: f.name || f.nama || 'Lapangan Mini Soccer Polinela',
      admin_whatsapp: f.admin_whatsapp || '6285832303702',
      qris_image_path: f.qris_image_path || null,
      price_umum: Number(f.price_umum || f.prices?.umum || 150000),
      price_mahasiswa: Number(f.price_mahasiswa || f.prices?.mahasiswa || 100000),
      price_karyawan: Number(f.price_karyawan || f.prices?.karyawan || 120000),
      price_umum_malam: Number(f.price_umum_malam || f.prices_malam?.umum || 200000),
      price_mahasiswa_malam: Number(f.price_mahasiswa_malam || f.prices_malam?.mahasiswa || 135000),
      price_karyawan_malam: Number(f.price_karyawan_malam || f.prices_malam?.karyawan || 160000),
      day_start_hour: dayStart,
      night_start_hour: nightStart,
      close_hour: closeHr,
      discount_active: Boolean(f.discount_active),
      discount_percent: Number(f.discount_percent || 0),
      discount_amount: Number(f.discount_amount || 0),
      discount_label: f.discount_label || '',
      status: f.status || 'active',
    });
  };

  const fetchFields = () => {
    apiClient.public.fields()
      .then((res) => {
        const items = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.fields)
            ? res.data.fields
            : Array.isArray(res.data?.data)
              ? res.data.data
              : [];
        if (items.length > 0) {
          const current = items.find(x => x.id === selectedFieldId) || items[0];
          setSelectedFieldId(current.id);
          populateFormFromField(current);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchFields();
  }, []);

  const handleDayStartChange = (newDayHour) => {
    const dayHr = Number(newDayHour);
    const adjustedNightHr = form.night_start_hour <= dayHr + 1
      ? Math.min(21, dayHr + 2)
      : form.night_start_hour;
    const adjustedCloseHr = form.close_hour <= adjustedNightHr + 1
      ? Math.min(24, adjustedNightHr + 2)
      : form.close_hour;
    setForm((prev) => ({
      ...prev,
      day_start_hour: dayHr,
      night_start_hour: adjustedNightHr,
      close_hour: adjustedCloseHr,
    }));
  };

  const handleNightStartChange = (newNightHour) => {
    const nightHr = Number(newNightHour);
    const adjustedDayHr = form.day_start_hour >= nightHr - 1
      ? Math.max(5, nightHr - 2)
      : form.day_start_hour;
    const adjustedCloseHr = form.close_hour <= nightHr + 1
      ? Math.min(24, nightHr + 2)
      : form.close_hour;
    setForm((prev) => ({
      ...prev,
      day_start_hour: adjustedDayHr,
      night_start_hour: nightHr,
      close_hour: adjustedCloseHr,
    }));
  };

  const handleCloseHourChange = (newCloseHour) => {
    const closeHr = Number(newCloseHour);
    const adjustedNightHr = form.night_start_hour >= closeHr - 1
      ? Math.max(form.day_start_hour + 2, closeHr - 2)
      : form.night_start_hour;
    setForm((prev) => ({
      ...prev,
      night_start_hour: adjustedNightHr,
      close_hour: closeHr,
    }));
  };

  const adjustPrice = (fieldKey, delta) => {
    setForm((prev) => {
      const current = Number(prev[fieldKey]) || 0;
      return { ...prev, [fieldKey]: Math.max(5000, current + delta) };
    });
  };

  const handleQrisUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrisUploading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const fd = new FormData();
      fd.append('qris_image', file);
      const res = await apiClient.admin.uploadFieldQris(selectedFieldId, fd);
      const newPath = res?.data?.qris_image_path || res?.qris_image_path;
      if (newPath) {
        setForm((prev) => ({ ...prev, qris_image_path: newPath }));
      }
      setSuccessMsg('Gambar QRIS resmi berhasil diunggah!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setQrisUploading(false);
    }
  };

  const handleResetQris = async () => {
    setQrisUploading(true);
    try {
      await apiClient.admin.updateFieldTariff(selectedFieldId, { qris_image_path: null });
      setForm((prev) => ({ ...prev, qris_image_path: null }));
      setSuccessMsg('QRIS dikembalikan ke mode barcode otomatis.');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setQrisUploading(false);
    }
  };

  const calcDiscounted = (rawPrice) => {
    const base = Math.max(0, Math.round(Number(rawPrice) || 0));
    if (!form.discount_active) return base;
    let finalPrice = base;
    const pct = Math.max(0, Math.min(95, Number(form.discount_percent) || 0));
    const amt = Math.max(0, Math.round(Number(form.discount_amount) || 0));
    if (pct > 0) finalPrice = Math.round(finalPrice * (100 - pct) / 100);
    if (amt > 0) finalPrice = Math.max(0, finalPrice - amt);
    return finalPrice;
  };

  const previewPrices = useMemo(() => {
    return {
      day: {
        umum: { raw: Number(form.price_umum), final: calcDiscounted(form.price_umum) },
        mahasiswa: { raw: Number(form.price_mahasiswa), final: calcDiscounted(form.price_mahasiswa) },
        karyawan: { raw: Number(form.price_karyawan), final: calcDiscounted(form.price_karyawan) },
      },
      night: {
        umum: { raw: Number(form.price_umum_malam), final: calcDiscounted(form.price_umum_malam) },
        mahasiswa: { raw: Number(form.price_mahasiswa_malam), final: calcDiscounted(form.price_mahasiswa_malam) },
        karyawan: { raw: Number(form.price_karyawan_malam), final: calcDiscounted(form.price_karyawan_malam) },
      }
    };
  }, [form]);

  const dayStartStr = `${String(form.day_start_hour).padStart(2, '0')}:00`;
  const nightStartStr = `${String(form.night_start_hour).padStart(2, '0')}:00`;
  const closeHourStr = `${String(form.close_hour).padStart(2, '0')}:00`;
  const dayDurationHours = Math.max(1, form.night_start_hour - form.day_start_hour);
  const nightDurationHours = Math.max(1, form.close_hour - form.night_start_hour);
  const dayWidthPct = Math.round((dayDurationHours / (dayDurationHours + nightDurationHours)) * 100);

  const handleSaveTariff = async (e) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');
    setSaveLoading(true);

    try {
      await apiClient.admin.updateFieldTariff(selectedFieldId, {
        name: form.name,
        admin_whatsapp: form.admin_whatsapp,
        qris_image_path: form.qris_image_path,
        price_umum: Number(form.price_umum),
        price_mahasiswa: Number(form.price_mahasiswa),
        price_karyawan: Number(form.price_karyawan),
        price_umum_malam: Number(form.price_umum_malam),
        price_mahasiswa_malam: Number(form.price_mahasiswa_malam),
        price_karyawan_malam: Number(form.price_karyawan_malam),
        day_start_hour: Number(form.day_start_hour),
        night_start_hour: Number(form.night_start_hour),
        close_hour: Number(form.close_hour),
        discount_active: Boolean(form.discount_active),
        discount_percent: Number(form.discount_percent),
        discount_amount: Number(form.discount_amount),
        discount_label: form.discount_label,
        status: form.status,
      });
      setSuccessMsg('Harga, jam sesi, nomor WA, & diskon berhasil disimpan!');
      fetchFields();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setSaveLoading(false);
    }
  };

  return (
    <DashboardLayout
      role={isSuper ? 'superadmin' : 'admin'}
      menuItems={menuItems}
      title="Edit Harga & Diskon"
      user={user}
    >
      <PageHeader
        title={isSuper ? 'Pengaturan Harga, Jam Sesi & QRIS' : 'Informasi Harga, Jam Sesi & QRIS'}
        highlightWord="Harga"
        subtitle={isSuper
          ? 'Kelola jam operasional, tarif Pagi–Siang, tarif Sore–Malam, diskon, dan gambar QRIS'
          : 'Mode lihat saja: lihat tarif resmi, jam operasional, diskon aktif, dan QRIS (perubahan hanya oleh Super Admin)'}
        breadcrumbs={[
          { label: 'BERANDA', path: '/' },
          { label: isSuper ? 'SUPER ADMIN' : 'ADMIN', path: isSuper ? '/superadmin' : '/admin' },
          { label: 'HARGA & DISKON' }
        ]}
      />

      <div className="-mt-6 space-y-5 pb-12">
        {!isSuper && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs sm:text-sm font-semibold flex items-center gap-2.5 shadow-xs">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Mode Lihat Saja: Pengaturan nama lapangan, nomor WhatsApp, jam sesi, tarif, diskon, dan QRIS hanya dapat diubah oleh Super Admin.
            </span>
          </div>
        )}
        {successMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs sm:text-sm font-semibold flex items-center gap-2.5 shadow-xs">
            <CheckCircle2 className="w-4 h-4 text-[#12A150] shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-800 text-xs sm:text-sm font-semibold flex items-center gap-2.5 shadow-xs">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSaveTariff} className="space-y-5">
          <fieldset disabled={!isSuper} className="space-y-5 disabled:opacity-95">
          
          {/* CARD 1: PENGATURAN JAM SESI & WHATSAPP ADMIN */}
          <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-slate-200/90 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#12A150] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4 stroke-[2.2]" />
              </div>
              <h3 className="font-sans font-bold text-base sm:text-lg text-[var(--ink)]">
                Pengaturan Arena, Jam Sesi &amp; WhatsApp
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 text-xs font-sans">
              {/* Nama Lapangan */}
              <div className="space-y-1.5">
                <label className="text-slate-500 font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#12A150]" />
                  <span>Nama Lapangan</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white font-semibold text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150]"
                />
              </div>

              {/* Nomor WhatsApp Admin */}
              <div className="space-y-1.5">
                <label className="text-slate-500 font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-[#12A150]" />
                  <span>No. WhatsApp Admin</span>
                </label>
                <input
                  type="tel"
                  required
                  placeholder="6285832303702"
                  value={form.admin_whatsapp}
                  onChange={(e) => setForm({ ...form, admin_whatsapp: e.target.value.replace(/\D/g, '') })}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white font-mono font-bold text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150]"
                />
              </div>

              {/* Jam Mulai Pagi - Siang */}
              <div className="space-y-1.5">
                <label className="text-slate-600 font-bold uppercase tracking-wider text-[11px] flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                    <span>Mulai Pagi</span>
                  </span>
                  <span className="font-mono text-[10px] text-amber-700">{dayStartStr}–{nightStartStr}</span>
                </label>
                <select
                  value={form.day_start_hour}
                  onChange={(e) => handleDayStartChange(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white font-semibold text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150] cursor-pointer"
                >
                  {[5, 6, 7, 8, 9, 10, 11, 12].map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00 WIB
                    </option>
                  ))}
                </select>
              </div>

              {/* Jam Mulai Sore - Malam */}
              <div className="space-y-1.5">
                <label className="text-slate-600 font-bold uppercase tracking-wider text-[11px] flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Moon className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Mulai Sore</span>
                  </span>
                  <span className="font-mono text-[10px] text-indigo-700">{nightStartStr}–{closeHourStr}</span>
                </label>
                <select
                  value={form.night_start_hour}
                  onChange={(e) => handleNightStartChange(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white font-semibold text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150] cursor-pointer"
                >
                  {[12, 13, 14, 15, 16, 17, 18, 19, 20, 21]
                    .filter((h) => h >= form.day_start_hour + 2 && h <= form.close_hour - 2)
                    .map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00 WIB
                      </option>
                    ))}
                </select>
              </div>

              {/* Jam Tutup Malam */}
              <div className="space-y-1.5">
                <label className="text-slate-600 font-bold uppercase tracking-wider text-[11px] flex items-center justify-between">
                  <span>Jam Tutup</span>
                  <span className="font-mono text-[10px] text-slate-500">{dayDurationHours + nightDurationHours} Jam</span>
                </label>
                <select
                  value={form.close_hour}
                  onChange={(e) => handleCloseHourChange(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white font-semibold text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150] cursor-pointer"
                >
                  {[19, 20, 21, 22, 23, 24]
                    .filter((h) => h >= form.night_start_hour + 2)
                    .map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00 WIB
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Clean Visual Bar */}
            <div className="w-full h-8 rounded-xl overflow-hidden flex font-mono text-[11px] font-bold">
              <div
                style={{ width: `${dayWidthPct}%` }}
                className="bg-amber-100 text-amber-900 border-r border-amber-200 flex items-center justify-center gap-1.5 px-2 transition-all duration-300 truncate"
              >
                <Sun className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate">Pagi–Siang ({dayStartStr} – {nightStartStr})</span>
              </div>
              <div
                style={{ width: `${100 - dayWidthPct}%` }}
                className="bg-indigo-100 text-indigo-950 flex items-center justify-center gap-1.5 px-2 transition-all duration-300 truncate"
              >
                <Moon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="truncate">Sore–Malam ({nightStartStr} – {closeHourStr})</span>
              </div>
            </div>
          </div>

          {/* CARD 2A & 2B: TARIF PAGI-SIANG & SORE-MALAM */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            
            {/* KIRI: PAGI - SIANG */}
            <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-slate-200/90 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Sun className="w-4 h-4 stroke-[2.2]" />
                  </div>
                  <h3 className="font-sans font-bold text-base sm:text-lg text-[var(--ink)]">
                    Tarif Pagi – Siang
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 font-mono font-bold text-xs text-amber-900">
                  {dayStartStr} – {nightStartStr} WIB
                </span>
              </div>

              <div className="space-y-3">
                {CATEGORY_LIST.map((cat) => {
                  const Icon = cat.icon;
                  const val = form[cat.dayKey];
                  return (
                    <div key={cat.dayKey} className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="font-sans font-bold text-sm text-[var(--ink)]">{cat.label}</span>
                      </div>

                      <div className="flex items-center gap-1.5 sm:w-64">
                        <button
                          type="button"
                          onClick={() => adjustPrice(cat.dayKey, -10000)}
                          className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>

                        <div className="relative flex-1">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-xs">Rp</span>
                          <input
                            type="number"
                            required
                            min={5000}
                            step={5000}
                            value={val}
                            onChange={(e) => setForm({ ...form, [cat.dayKey]: e.target.value })}
                            className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-white font-mono font-bold text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150]"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => adjustPrice(cat.dayKey, 10000)}
                          className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* KANAN: SORE - MALAM */}
            <div className="bg-white p-5 sm:p-6 rounded-[24px] border border-slate-200/90 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <Moon className="w-4 h-4 stroke-[2.2]" />
                  </div>
                  <h3 className="font-sans font-bold text-base sm:text-lg text-[var(--ink)]">
                    Tarif Sore – Malam
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 font-mono font-bold text-xs text-indigo-900">
                  {nightStartStr} – {closeHourStr} WIB
                </span>
              </div>

              <div className="space-y-3">
                {CATEGORY_LIST.map((cat) => {
                  const Icon = cat.icon;
                  const val = form[cat.nightKey];
                  return (
                    <div key={cat.nightKey} className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="font-sans font-bold text-sm text-[var(--ink)]">{cat.label}</span>
                      </div>

                      <div className="flex items-center gap-1.5 sm:w-64">
                        <button
                          type="button"
                          onClick={() => adjustPrice(cat.nightKey, -10000)}
                          className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>

                        <div className="relative flex-1">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-xs">Rp</span>
                          <input
                            type="number"
                            required
                            min={5000}
                            step={5000}
                            value={val}
                            onChange={(e) => setForm({ ...form, [cat.nightKey]: e.target.value })}
                            className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-white font-mono font-bold text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150]"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => adjustPrice(cat.nightKey, 10000)}
                          className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

          {/* CARD 3: DISKON & UPLOAD GAMBAR QRIS */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Diskon & Promo (8 cols) */}
            <div className="lg:col-span-8 bg-white p-5 sm:p-6 rounded-[24px] border border-slate-200/90 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#12A150] flex items-center justify-center shrink-0">
                    <Percent className="w-4 h-4 stroke-[2.2]" />
                  </div>
                  <h3 className="font-sans font-bold text-base sm:text-lg text-[var(--ink)]">
                    Diskon &amp; Promo
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setForm(prev => ({
                    ...prev,
                    discount_active: !prev.discount_active,
                    discount_percent: !prev.discount_active && prev.discount_percent === 0 && prev.discount_amount === 0 ? 10 : prev.discount_percent
                  }))}
                  className={`px-3.5 py-2 rounded-xl font-sans font-bold text-xs flex items-center gap-2.5 border transition-all cursor-pointer ${
                    form.discount_active
                      ? 'bg-[#12A150] text-white border-[#0A803E]'
                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/70'
                  }`}
                >
                  <div className={`w-8 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                    form.discount_active ? 'bg-white/30 justify-end' : 'bg-slate-300 justify-start'
                  }`}>
                    <span className="w-3 h-3 rounded-full bg-white block" />
                  </div>
                  <span>{form.discount_active ? 'Diskon Aktif' : 'Diskon Nonaktif'}</span>
                </button>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {[0, 5, 10, 15, 20, 25, 30, 50].map((pct) => {
                  const isSelected = form.discount_active && Number(form.discount_percent) === pct && pct > 0;
                  const isZero = (!form.discount_active || Number(form.discount_percent) === 0) && pct === 0;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        if (pct === 0) {
                          setForm({ ...form, discount_active: false, discount_percent: 0, discount_amount: 0 });
                        } else {
                          setForm({
                            ...form,
                            discount_active: true,
                            discount_percent: pct,
                            discount_label: form.discount_label || `Diskon ${pct}%`
                          });
                        }
                      }}
                      className={`py-2 px-2 rounded-xl font-sans text-xs font-bold border transition-all cursor-pointer text-center ${
                        isSelected || isZero
                          ? 'bg-[#12A150] text-white border-[#0A803E]'
                          : 'bg-slate-50 hover:bg-emerald-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {pct === 0 ? '0%' : `${pct}%`}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-sans">
                <div className="space-y-1.5">
                  <label className="text-slate-500 font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#12A150]" />
                    <span>Label Promo</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Promo Akhir Pekan"
                    value={form.discount_label}
                    onChange={(e) => setForm({ ...form, discount_label: e.target.value })}
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm font-semibold text-[var(--ink)] focus:outline-none focus:border-[#12A150]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                    Diskon Persen (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={form.discount_percent}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(95, Number(e.target.value) || 0));
                        setForm({
                          ...form,
                          discount_percent: val,
                          discount_active: val > 0 || Number(form.discount_amount) > 0 ? true : form.discount_active
                        });
                      }}
                      className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white font-mono font-bold text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150]"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-xs">%</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                    Potongan Rupiah (Rp)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-xs">Rp</span>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      value={form.discount_amount}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setForm({
                          ...form,
                          discount_amount: val,
                          discount_active: val > 0 || Number(form.discount_percent) > 0 ? true : form.discount_active
                        });
                      }}
                      className="w-full h-10 pl-9 pr-3.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white font-mono font-bold text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Upload Gambar QRIS Asli (4 cols) */}
            <div className="lg:col-span-4 bg-white p-5 sm:p-6 rounded-[24px] border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#12A150] flex items-center justify-center shrink-0">
                    <QrCode className="w-4 h-4 stroke-[2.2]" />
                  </div>
                  <h3 className="font-sans font-bold text-base text-[var(--ink)]">
                    Gambar QRIS Resmi
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#0B7A3B] border border-emerald-200 text-[10px] font-bold uppercase">
                  {form.qris_image_path ? 'QRIS Custom' : 'QRIS Otomatis'}
                </span>
              </div>

              <div className="flex-1 flex flex-col items-center justify-center p-3 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center">
                {form.qris_image_path ? (
                  <img
                    src={form.qris_image_path.startsWith('http') ? form.qris_image_path : `${backendOrigin}${form.qris_image_path}`}
                    alt="QRIS"
                    className="max-h-36 object-contain rounded-lg"
                  />
                ) : (
                  <div className="py-4 space-y-1 text-slate-400">
                    <QrCode className="w-10 h-10 mx-auto text-slate-300" />
                    <p className="text-xs font-medium text-slate-500">Menggunakan Barcode QRIS Otomatis</p>
                  </div>
                )}
              </div>

              {isSuper && (
                <div className="flex items-center gap-2">
                  <label className="flex-1 h-10 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#0B7A3B] border border-emerald-200 font-sans font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{qrisUploading ? 'Mengunggah...' : 'Upload Gambar QRIS'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleQrisUpload}
                      disabled={qrisUploading}
                      className="hidden"
                    />
                  </label>

                  {form.qris_image_path && (
                    <button
                      type="button"
                      onClick={handleResetQris}
                      disabled={qrisUploading}
                      title="Reset ke QRIS Otomatis"
                      className="w-10 h-10 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* CARD 4: RINGKASAN HARGA AKHIR & SIMPAN */}
          <div className="bg-[#0B241A] text-white p-5 sm:p-6 rounded-[24px] shadow-md space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-sans font-bold text-sm sm:text-base text-white">
                Ringkasan Harga Akhir
              </span>
              {form.discount_active && (Number(form.discount_percent) > 0 || Number(form.discount_amount) > 0) && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-bold">
                  {form.discount_label || 'Diskon Aktif'}
                  {Number(form.discount_percent) > 0 ? ` (-${form.discount_percent}%)` : ''}
                  {Number(form.discount_amount) > 0 ? ` (-${formatRupiah(form.discount_amount)})` : ''}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {CATEGORY_LIST.map((cat) => {
                const dayObj = previewPrices.day[cat.key];
                const nightObj = previewPrices.night[cat.key];
                const hasDiscDay = dayObj.final < dayObj.raw;
                const hasDiscNight = nightObj.final < nightObj.raw;

                return (
                  <div key={cat.key} className="p-3.5 rounded-xl bg-white/[0.06] border border-white/10 space-y-2">
                    <div className="font-bold text-xs text-emerald-300 uppercase tracking-wider">
                      {cat.label}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300">Pagi–Siang ({dayStartStr}–{nightStartStr}):</span>
                      <div className="font-mono">
                        {hasDiscDay && (
                          <span className="text-[11px] text-slate-400 line-through mr-1.5">
                            {formatRupiah(dayObj.raw)}
                          </span>
                        )}
                        <span className="font-bold text-white">{formatRupiah(dayObj.final)}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300">Sore–Malam ({nightStartStr}–{closeHourStr}):</span>
                      <div className="font-mono">
                        {hasDiscNight && (
                          <span className="text-[11px] text-slate-400 line-through mr-1.5">
                            {formatRupiah(nightObj.raw)}
                          </span>
                        )}
                        <span className="font-bold text-amber-300">{formatRupiah(nightObj.final)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {isSuper && (
              <div className="flex justify-end pt-2">
                <Button
                  type="submit"
                  variant="accent"
                  size="lg"
                  loading={saveLoading}
                  icon={<Save className="w-4 h-4" />}
                >
                  Simpan Perubahan
                </Button>
              </div>
            )}
          </div>

          </fieldset>
        </form>
      </div>
    </DashboardLayout>
  );
}

export default SuperFields;
