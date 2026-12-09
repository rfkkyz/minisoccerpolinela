import React, { useState, useEffect, useMemo } from 'react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { adminMenuItems } from './adminMenu';
import { superMenuItems } from '../superadmin/superMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah, formatDateIndo } from '../../utils/format';
import { getErrorMessage } from '../../utils/errorMessage';
import {
  generateReceiptPhoto,
  downloadReceiptPhoto,
  shareReceiptPhotoToCustomer,
} from '../../utils/receiptImage';
import {
  Calendar,
  Clock,
  Check,
  Sun,
  Moon,
  Users,
  Wallet,
  Banknote,
  QrCode,
  CheckCircle2,
  AlertCircle,
  ImageDown,
  Share2,
  PlusCircle,
} from 'lucide-react';

function getWibDateOffset(daysOffset = 0) {
  const dt = new Date(Date.now() + daysOffset * 86400000);
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(dt);
  } catch {
    return dt.toISOString().slice(0, 10);
  }
}

const createEmptyMembers = () =>
  Array.from({ length: 4 }, () => ({ full_name: '', identity_number: '' }));

export function AdminWalkinBooking() {
  const { user } = useAuth();
  const isSuper = user?.role === 'superadmin';

  const todayStr = useMemo(() => getWibDateOffset(0), []);
  const tomorrowStr = useMemo(() => getWibDateOffset(1), []);
  const dayAfterStr = useMemo(() => getWibDateOffset(2), []);

  const [fields, setFields] = useState([]);
  const [selectedFieldId, setSelectedFieldId] = useState(1);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [daySlots, setDaySlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedHours, setSelectedHours] = useState([]);

  // Walk-in form state (Skenario 1, 2, & 3)
  const [tariffTier, setTariffTier] = useState('umum'); // 'umum' | 'karyawan' | 'mahasiswa'
  const [customerName, setCustomerName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [leaderIdentity, setLeaderIdentity] = useState('');
  const [teamMembers, setTeamMembers] = useState(createEmptyMembers);
  const [paymentStatus, setPaymentStatus] = useState('fully_paid'); // 'fully_paid' | 'dp_paid_50'
  const [paymentMethod, setPaymentMethod] = useState('cash'); // 'cash' | 'qris'
  const [checkInNow, setCheckInNow] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdBooking, setCreatedBooking] = useState(null);
  const [receiptUrl, setReceiptUrl] = useState('');

  // Auto-toggle checkInNow when switching between today and future dates
  useEffect(() => {
    setCheckInNow(selectedDate === todayStr);
  }, [selectedDate, todayStr]);

  // 1. Fetch field config
  useEffect(() => {
    apiClient.public.fields()
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.fields) ? res.data.fields : [];
        if (list.length > 0) {
          setFields(list);
          setSelectedFieldId(list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  // 2. Fetch live slots for selectedDate (admin endpoint allows selecting current ongoing hour)
  const loadDaySlots = (fieldId, dateStr) => {
    if (!fieldId || !dateStr) return;
    setLoadingSlots(true);
    apiClient.admin.getAvailability(fieldId, dateStr)
      .then((res) => {
        const slots = Array.isArray(res.data?.slots) ? res.data.slots : Array.isArray(res.data) ? res.data : [];
        setDaySlots(slots);
      })
      .catch(() => setDaySlots([]))
      .finally(() => setLoadingSlots(false));
  };

  useEffect(() => {
    setSelectedHours([]);
    loadDaySlots(selectedFieldId, selectedDate);
  }, [selectedFieldId, selectedDate]);

  // Generate HD PNG receipt after walk-in booking is created
  useEffect(() => {
    let active = true;
    if (createdBooking) {
      generateReceiptPhoto(createdBooking)
        .then((res) => {
          if (active && res?.dataUrl) setReceiptUrl(res.dataUrl);
        })
        .catch(() => {});
    } else {
      setReceiptUrl('');
    }
    return () => { active = false; };
  }, [createdBooking]);

  const activeField = useMemo(() => {
    return fields.find((f) => f.id === Number(selectedFieldId)) || fields[0] || {
      id: 1,
      name: 'Lapangan Mini Soccer Polinela',
      day_start_hour: 6,
      night_start_hour: 15,
      close_hour: 24,
      price_umum: 150000,
      price_mahasiswa: 100000,
      price_karyawan: 120000,
      price_umum_malam: 200000,
      price_mahasiswa_malam: 135000,
      price_karyawan_malam: 160000,
      discount_active: false,
      discount_percent: 0,
      discount_amount: 0,
    };
  }, [fields, selectedFieldId]);

  const dayStartHour = Number(activeField.day_start_hour || 6);
  const nightStartHour = Number(activeField.night_start_hour || 15);
  const closeHour = Number(activeField.close_hour || 24);
  const isCampusTier = tariffTier === 'mahasiswa' || tariffTier === 'karyawan';

  const operationalSlots = useMemo(() => {
    return (Array.isArray(daySlots) ? daySlots : []).filter(
      (s) => Number(s.hour) >= dayStartHour && Number(s.hour) < closeHour
    );
  }, [daySlots, dayStartHour, closeHour]);

  const getSlotRate = (hour, tier) => {
    const isNight = Number(hour) >= nightStartHour;
    let raw = isNight
      ? Number(activeField[`price_${tier}_malam`] || (tier === 'mahasiswa' ? 135000 : tier === 'karyawan' ? 160000 : 200000))
      : Number(activeField[`price_${tier}`] || (tier === 'mahasiswa' ? 100000 : tier === 'karyawan' ? 120000 : 150000));
    let final = raw;
    if (activeField.discount_active) {
      const pct = Math.max(0, Math.min(95, Number(activeField.discount_percent) || 0));
      const amt = Math.max(0, Math.round(Number(activeField.discount_amount) || 0));
      if (pct > 0) final = Math.round((final * (100 - pct)) / 100);
      if (amt > 0) final = Math.max(0, final - amt);
    }
    return { raw, final, isNight };
  };

  const quote = useMemo(() => {
    let rawTotal = 0;
    let total = 0;
    selectedHours.forEach((h) => {
      const r = getSlotRate(h, tariffTier);
      rawTotal += r.raw;
      total += r.final;
    });
    const discountSaved = Math.max(0, rawTotal - total);
    const paidNow = paymentStatus === 'fully_paid' ? total : Math.round(total * 0.5);
    const remaining = Math.max(0, total - paidNow);
    return { rawTotal, total, discountSaved, paidNow, remaining };
  }, [activeField, selectedHours, tariffTier, paymentStatus, nightStartHour]);

  const toggleHour = (hour, status) => {
    if (status !== 'available') return;
    setError('');
    if (selectedHours.includes(hour)) {
      if (selectedHours.length === 1) {
        setSelectedHours([]);
      } else {
        const min = Math.min(...selectedHours);
        const max = Math.max(...selectedHours);
        if (hour === min || hour === max) {
          setSelectedHours(selectedHours.filter((h) => h !== hour));
        } else {
          setSelectedHours([hour]);
        }
      }
    } else if (selectedHours.length === 0) {
      setSelectedHours([hour]);
    } else {
      const min = Math.min(...selectedHours);
      const max = Math.max(...selectedHours);
      if (hour === min - 1 && selectedHours.length < 3) {
        setSelectedHours([hour, ...selectedHours].sort((a, b) => a - b));
      } else if (hour === max + 1 && selectedHours.length < 3) {
        setSelectedHours([...selectedHours, hour].sort((a, b) => a - b));
      } else {
        setSelectedHours([hour]);
      }
    }
  };

  const handleMemberChange = (idx, key, val) => {
    setTeamMembers((prev) => prev.map((row, i) => (i === idx ? { ...row, [key]: val } : row)));
  };

  const filledMembersCount = useMemo(
    () => teamMembers.filter((m) => m.full_name.trim().length >= 2 && m.identity_number.trim().length >= 4).length,
    [teamMembers]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (selectedHours.length === 0) {
      setError('Pilih minimal 1 jam bermain yang kosong.');
      return;
    }
    if (!customerName.trim()) {
      setError('Nama pemesan / tim wajib diisi.');
      return;
    }

    const cleanedMembers = isCampusTier
      ? teamMembers.map((m) => ({
          full_name: m.full_name.trim(),
          identity_number: m.identity_number.trim(),
        }))
      : [];

    if (isCampusTier) {
      const idLabel = tariffTier === 'mahasiswa' ? 'NPM' : 'NIP / ID Karyawan';
      const roleLabel = tariffTier === 'mahasiswa' ? 'Mahasiswa' : 'Karyawan';
      if (leaderIdentity.trim().length < 4) {
        setError(`${idLabel} pemesan (ketua) wajib diisi.`);
        return;
      }
      const seen = new Set([leaderIdentity.trim().toLowerCase()]);
      for (let i = 0; i < 4; i++) {
        if (!cleanedMembers[i]?.full_name || cleanedMembers[i].full_name.length < 2) {
          setError(`Nama ${roleLabel} ke-${i + 2} wajib diisi.`);
          return;
        }
        if (!cleanedMembers[i]?.identity_number || cleanedMembers[i].identity_number.length < 4) {
          setError(`${idLabel} ${roleLabel} ke-${i + 2} wajib diisi.`);
          return;
        }
        const norm = cleanedMembers[i].identity_number.toLowerCase();
        if (seen.has(norm)) {
          setError(`${idLabel} "${cleanedMembers[i].identity_number}" ganda. Setiap anggota wajib berbeda.`);
          return;
        }
        seen.add(norm);
      }
    }

    setSubmitting(true);
    try {
      const sorted = [...selectedHours].sort((a, b) => a - b);
      const res = await apiClient.admin.manualBooking({
        field_id: selectedFieldId,
        booking_date: selectedDate,
        hours: sorted,
        start_hour: sorted[0],
        end_hour: sorted[sorted.length - 1] + 1,
        customer_name: customerName.trim(),
        whatsapp: whatsapp.trim(),
        tariff_tier: tariffTier,
        category: tariffTier,
        identity_number: isCampusTier ? leaderIdentity.trim() : '',
        members: isCampusTier ? cleanedMembers : [],
        total_price: quote.total,
        payment_type: paymentStatus === 'dp_paid_50' ? 'dp_50' : 'full_100',
        payment_status: paymentStatus,
        settlement_method: paymentMethod,
        check_in_now: selectedDate === todayStr && checkInNow,
      });

      const saved = res?.data;
      if (saved) {
        setCreatedBooking(saved);
        loadDaySlots(selectedFieldId, selectedDate);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setCreatedBooking(null);
    setReceiptUrl('');
    setSelectedHours([]);
    setCustomerName('');
    setWhatsapp('');
    setLeaderIdentity('');
    setTeamMembers(createEmptyMembers());
    setError('');
    loadDaySlots(selectedFieldId, selectedDate);
  };

  const hasValidWa = whatsapp && whatsapp.replace(/\D/g, '').length >= 10;

  return (
    <DashboardLayout
      role={isSuper ? 'superadmin' : 'admin'}
      menuItems={isSuper ? superMenuItems : adminMenuItems}
      title="Booking Langsung (Walk-in)"
      user={user}
    >
      <PageHeader
        title="Booking Langsung"
        highlightWord="Langsung"
        subtitle="Catat pemesan langsung di tempat agar slot terkunci dan otomatis masuk pembukuan."
        breadcrumbs={[
          { label: 'BERANDA', path: '/' },
          { label: isSuper ? 'SUPER ADMIN' : 'ADMIN', path: isSuper ? '/superadmin' : '/admin' },
          { label: 'BOOKING LANGSUNG' },
        ]}
      />

      <div className="-mt-4 sm:-mt-6 pb-12">
        {createdBooking ? (
          /* SUCCESS & RECEIPT VIEW */
          <div className="max-w-3xl mx-auto bg-white rounded-2xl p-4 sm:p-6 border border-emerald-200 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#0F7D55] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-sans font-extrabold text-base sm:text-lg text-[#0E2A20]">
                    Tercatat di Pembukuan!
                  </h3>
                  <p className="text-xs text-slate-500">
                    Kode <strong className="font-mono text-[#0F7D55]">#{createdBooking.booking_code}</strong> ·{' '}
                    {createdBooking.payment_status === 'fully_paid' ? 'Lunas 100%' : 'DP 50%'} ·{' '}
                    {createdBooking.settlement_method === 'cash' ? 'Tunai (Cash)' : 'QRIS'}
                    {createdBooking.is_checked_in ? ' · Sudah Check-in' : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7D55] hover:bg-[#0B6644] text-white font-bold text-xs cursor-pointer shrink-0"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Booking Langsung Baru</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              <div className="md:col-span-6 space-y-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Pemesan</span>
                    <span className="font-bold text-[#0E2A20]">{createdBooking.customer_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Kategori</span>
                    <span className="font-bold uppercase text-[#0F7D55]">{createdBooking.tariff_tier}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tanggal</span>
                    <span className="font-bold text-[#0E2A20]">{formatDateIndo(createdBooking.booking_date)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Jam Main</span>
                    <span className="font-bold text-[#0E2A20]">
                      {String(createdBooking.start_hour).padStart(2, '0')}:00–{String(createdBooking.end_hour).padStart(2, '0')}:00 WIB
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200">
                    <span className="text-slate-500">Masuk Pembukuan</span>
                    <span className="font-extrabold text-sm text-[#0F7D55]">{formatRupiah(createdBooking.paid_amount)}</span>
                  </div>
                  {Number(createdBooking.remaining_balance) > 0 && (
                    <div className="flex justify-between text-amber-700 font-semibold">
                      <span>Sisa di Lapangan</span>
                      <span>{formatRupiah(createdBooking.remaining_balance)}</span>
                    </div>
                  )}
                </div>

                {Array.isArray(createdBooking.members) && createdBooking.members.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                    <div className="font-bold text-[#0E2A20] text-[11px] uppercase">
                      5 Civitas Tercatat
                    </div>
                    {createdBooking.members.map((m, i) => (
                      <div key={m.id || i} className="flex justify-between text-[11px]">
                        <span className="truncate">{i + 1}. {m.full_name}{m.role_in_team === 'leader' ? ' (Ketua)' : ''}</span>
                        <span className="font-mono text-slate-500 shrink-0 ml-2">{m.identity_number}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => downloadReceiptPhoto(createdBooking)}
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ImageDown className="w-4 h-4" />
                    <span>Unduh Struk (.PNG)</span>
                  </button>
                  {hasValidWa && (
                    <button
                      type="button"
                      onClick={() => shareReceiptPhotoToCustomer(createdBooking)}
                      className="flex-1 h-10 px-3 rounded-xl bg-[#12A150] hover:bg-[#0D8741] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>Kirim ke WA</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-6">
                {receiptUrl ? (
                  <img
                    src={receiptUrl}
                    alt="Struk QR Walk-in"
                    className="w-full max-w-[260px] mx-auto rounded-2xl border border-slate-200 shadow-sm"
                  />
                ) : (
                  <div className="h-48 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-xs text-slate-400">
                    Membuat struk QR...
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* WALK-IN FORM (2-COLUMN ON DESKTOP, STACKED COMPACT ON MOBILE) */
          <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
            {/* LEFT: Live Date & Available Hour Slots */}
            <div className="lg:col-span-6 bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 flex-wrap">
                <div className="flex items-center gap-2 font-bold text-sm text-[#0E2A20]">
                  <Calendar className="w-4 h-4 text-[#0F7D55]" />
                  <span>1. Pilih Tanggal &amp; Jam</span>
                </div>
                <div className="inline-flex gap-1">
                  {[
                    { label: 'Hari Ini', val: todayStr },
                    { label: 'Besok', val: tomorrowStr },
                    { label: 'Lusa', val: dayAfterStr },
                  ].map((q) => (
                    <button
                      key={q.val}
                      type="button"
                      onClick={() => setSelectedDate(q.val)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        selectedDate === q.val
                          ? 'bg-[#0F7D55] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-emerald-50'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  min={todayStr}
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono text-[#0E2A20] focus:outline-none focus:border-[#0F7D55]"
                />
                <span className="text-[11px] text-slate-500 font-semibold shrink-0">
                  {String(dayStartHour).padStart(2, '0')}:00–{String(closeHour).padStart(2, '0')}:00 WIB
                </span>
              </div>

              {loadingSlots ? (
                <div className="py-10 text-center text-xs text-slate-400">Memuat slot kosong...</div>
              ) : (
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                  {operationalSlots.map((slot) => {
                    const hour = slot.hour;
                    const status = slot.status || 'available';
                    const isAvail = status === 'available';
                    const isSelected = selectedHours.includes(hour);
                    const isNight = hour >= nightStartHour;
                    const rate = getSlotRate(hour, tariffTier);

                    return (
                      <button
                        key={hour}
                        type="button"
                        disabled={!isAvail}
                        onClick={() => toggleHour(hour, status)}
                        className={`p-1.5 sm:p-2 rounded-xl border text-left transition-all flex flex-col justify-between min-h-[54px] sm:min-h-[64px] ${
                          isSelected
                            ? 'bg-[#0F7D55] border-[#0F7D55] text-white shadow-xs cursor-pointer'
                            : isAvail
                            ? 'bg-white border-slate-200 text-[#0E2A20] hover:border-[#0F7D55] cursor-pointer'
                            : status === 'booked'
                            ? 'bg-rose-50/70 border-rose-200 text-rose-600 cursor-not-allowed'
                            : 'bg-slate-50 border-slate-200/70 text-slate-400 cursor-not-allowed opacity-60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-0.5">
                          <span className="font-bold text-[11px] sm:text-xs tabular-nums">
                            {String(hour).padStart(2, '0')}:00
                          </span>
                          {isSelected ? (
                            <Check className="w-3 h-3 text-white stroke-[3]" />
                          ) : slot.is_ongoing && isAvail ? (
                            <span className="text-[8px] px-1 py-0.5 rounded bg-emerald-100 text-emerald-800 font-extrabold uppercase leading-none">
                              Kini
                            </span>
                          ) : isNight ? (
                            <Moon className="w-2.5 h-2.5 text-indigo-500" />
                          ) : (
                            <Sun className="w-2.5 h-2.5 text-amber-500" />
                          )}
                        </div>
                        <div className={`text-[9px] font-mono font-bold truncate ${isSelected ? 'text-emerald-100' : 'text-slate-500'}`}>
                          {isAvail ? formatRupiah(rate.final) : status === 'booked' ? 'Terisi' : status === 'locked' ? 'Dikunci' : status === 'past' ? 'Lewat' : 'Tutup'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Jam dipilih (maks. 3 jam):</span>
                <span className="font-bold text-[#0F7D55]">
                  {selectedHours.length > 0
                    ? `${String(Math.min(...selectedHours)).padStart(2, '0')}:00–${String(Math.max(...selectedHours) + 1).padStart(2, '0')}:00 WIB (${selectedHours.length}j)`
                    : 'Belum dipilih'}
                </span>
              </div>
            </div>

            {/* RIGHT: Customer, 4-Member Campus Input, & Payment */}
            <div className="lg:col-span-6 bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4">
              <div className="pb-3 border-b border-slate-100 font-bold text-sm text-[#0E2A20] flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#0F7D55]" />
                <span>2. Data Pemesan &amp; Pembayaran</span>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Category Selector */}
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                  Kategori Tarif
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'umum', label: 'Umum' },
                    { id: 'karyawan', label: 'Karyawan' },
                    { id: 'mahasiswa', label: 'Mahasiswa' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTariffTier(t.id)}
                      className={`h-9 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        tariffTier === t.id
                          ? 'bg-[#0F7D55] text-white border-[#0F7D55]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Customer Name & WhatsApp */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Nama Pemesan / Tim *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nama pemesan / tim"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#0F7D55]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    No. WhatsApp (Opsional)
                  </label>
                  <input
                    type="tel"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value.replace(/\D/g, ''))}
                    placeholder="08xxxxxxxxxx (untuk kirim struk)"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#0F7D55]"
                  />
                </div>
              </div>

              {/* Skenario 3: Mahasiswa / Karyawan 5 Civitas (Ketua + 4 Anggota) */}
              {isCampusTier && (
                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-xs text-[#0E2A20] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#0F7D55]" />
                      <span>Data 5 {tariffTier === 'mahasiswa' ? 'Mahasiswa' : 'Karyawan'} *</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-[#0F7D55] border border-emerald-200">
                      {(leaderIdentity.trim().length >= 4 ? 1 : 0) + filledMembersCount}/5
                    </span>
                  </div>

                  <input
                    type="text"
                    required
                    value={leaderIdentity}
                    onChange={(e) => setLeaderIdentity(e.target.value)}
                    placeholder={tariffTier === 'mahasiswa' ? 'NPM Pemesan (Ketua) *' : 'NIP / ID Pemesan (Ketua) *'}
                    className="w-full h-9 px-2.5 rounded-lg border border-emerald-300 bg-white text-xs font-mono focus:outline-none focus:border-[#0F7D55]"
                  />

                  <div className="space-y-1.5">
                    {teamMembers.map((m, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5">
                        <input
                          type="text"
                          required
                          value={m.full_name}
                          onChange={(e) => handleMemberChange(idx, 'full_name', e.target.value)}
                          placeholder={`Nama Anggota ${idx + 2}`}
                          className="col-span-7 h-9 px-2.5 rounded-lg border border-emerald-200 bg-white text-xs focus:outline-none focus:border-[#0F7D55]"
                        />
                        <input
                          type="text"
                          required
                          value={m.identity_number}
                          onChange={(e) => handleMemberChange(idx, 'identity_number', e.target.value)}
                          placeholder={tariffTier === 'mahasiswa' ? `NPM ${idx + 2}` : `NIP/ID ${idx + 2}`}
                          className="col-span-5 h-9 px-2.5 rounded-lg border border-emerald-200 bg-white text-xs font-mono focus:outline-none focus:border-[#0F7D55]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Payment Status (Skenario 1 Lunas vs Skenario 2 DP 50%) & Payment Method */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Status Bayar
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentStatus('fully_paid')}
                      className={`h-9 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        paymentStatus === 'fully_paid'
                          ? 'bg-emerald-50 border-[#0F7D55] text-[#0B7A3B]'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      Lunas 100%
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentStatus('dp_paid_50')}
                      className={`h-9 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        paymentStatus === 'dp_paid_50'
                          ? 'bg-emerald-50 border-[#0F7D55] text-[#0B7A3B]'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      DP 50%
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Metode Bayar
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`h-9 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                        paymentMethod === 'cash'
                          ? 'bg-emerald-50 border-[#0F7D55] text-[#0B7A3B]'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <Banknote className="w-3.5 h-3.5" />
                      <span>Tunai</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('qris')}
                      className={`h-9 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                        paymentMethod === 'qris'
                          ? 'bg-emerald-50 border-[#0F7D55] text-[#0B7A3B]'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>QRIS</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Instant Check-in toggle (Skenario 1: today) */}
              {selectedDate === todayStr && (
                <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checkInNow}
                    onChange={(e) => setCheckInNow(e.target.checked)}
                    className="w-4 h-4 accent-[#0F7D55] rounded"
                  />
                  <span className="text-xs font-semibold text-[#0E2A20]">
                    Langsung Check-in (Pemesan langsung main sekarang)
                  </span>
                </label>
              )}

              {/* Live Price Summary */}
              <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Tarif ({selectedHours.length} jam)</span>
                  <span className="font-bold text-[#0E2A20] tabular-nums">{formatRupiah(quote.total)}</span>
                </div>
                <div className="flex justify-between text-[#0B7A3B] font-extrabold text-sm">
                  <span>Masuk Pembukuan ({paymentStatus === 'fully_paid' ? 'Lunas' : 'DP 50%'})</span>
                  <span className="tabular-nums">{formatRupiah(quote.paidNow)}</span>
                </div>
                {quote.remaining > 0 && (
                  <div className="flex justify-between text-[11px] text-amber-800">
                    <span>Sisa dibayar saat hari-H</span>
                    <span className="font-bold tabular-nums">{formatRupiah(quote.remaining)}</span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || selectedHours.length === 0}
                className="w-full h-11 rounded-xl bg-gradient-to-b from-[#18B85C] to-[#0A803E] hover:from-[#1FCA67] hover:to-[#0B9247] text-white font-bold text-xs uppercase tracking-wide flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-40"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? 'Menyimpan...' : 'Simpan ke Pembukuan'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </DashboardLayout>
  );
}

export default AdminWalkinBooking;
