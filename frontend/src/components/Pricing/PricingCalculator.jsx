import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatRupiah, formatDate, formatDateIndo } from '../../utils/format';
import { apiClient } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useCountUp } from '../../hooks/useCountUp';
import { TarifShowcase } from './TarifShowcase';
import { Chip } from '../ui/Chip';
import {
  ArrowRight,
  ArrowLeft,
  Sun,
  Moon,
  Tag,
  MapPin,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Check,
  CalendarCheck,
  CalendarX2,
} from 'lucide-react';

function getTodayWIB() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  } catch {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
}

function mergeBookedRanges(hoursArr) {
  if (!hoursArr || hoursArr.length === 0) return [];
  const sorted = [...new Set(hoursArr)].sort((a, b) => a - b);
  const ranges = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(`${String(start).padStart(2, '0')}:00–${String(prev + 1).padStart(2, '0')}:00`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(`${String(start).padStart(2, '0')}:00–${String(prev + 1).padStart(2, '0')}:00`);
  return ranges;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function PricingCalculator() {
  const navigate = useNavigate();
  const { user } = useAuth();

  // Progressive step: 1 = Tarif | 2 = Tanggal & Jam | 3 = Kalkulator & Pesan
  const [step, setStep] = useState(1);

  const [fields, setFields] = useState([
    {
      id: 1,
      name: 'Lapangan Mini Soccer Polinela',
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
    },
  ]);

  const [selectedFieldId, setSelectedFieldId] = useState(1);
  const [selectedTier, setSelectedTier] = useState(user?.category || 'umum');
  const [selectedSession, setSelectedSession] = useState('pagi_siang'); // 'pagi_siang' | 'sore_malam'
  const [paymentType, setPaymentType] = useState('dp_50'); // 'dp_50' | 'full_100'

  // Schedule state (Step 2)
  const todayStr = useMemo(() => getTodayWIB(), []);
  const [yInit, mInit] = todayStr.split('-').map(Number);
  const [currentYear, setCurrentYear] = useState(yInit || new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = useState(mInit || new Date().getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState('');
  const [monthMap, setMonthMap] = useState({});
  const [bookedSummary, setBookedSummary] = useState([]);
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [daySlots, setDaySlots] = useState([]);
  const [loadingDay, setLoadingDay] = useState(false);
  const [sessionFilter, setSessionFilter] = useState('all'); // 'all' | 'day' | 'night'
  const [selectedHours, setSelectedHours] = useState([]);

  // Sync user category once logged in
  useEffect(() => {
    if (user?.category) setSelectedTier(user.category);
  }, [user?.category]);

  // Listen for custom navigation events (e.g. clicking "Jadwal" in navbar or Hero CTA)
  useEffect(() => {
    const onGotoStep = (e) => {
      const target = Number(e?.detail?.step);
      if (target === 1 || target === 2) {
        setStep(target);
      }
    };
    window.addEventListener('polisoccer:booking-flow-step', onGotoStep);
    return () => window.removeEventListener('polisoccer:booking-flow-step', onGotoStep);
  }, []);

  // 1. Fetch fields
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

  // 2. Fetch Month Availability when Step 2 is visited or month changes
  useEffect(() => {
    if (step !== 2) return;
    setLoadingMonth(true);
    apiClient.public.monthAvailability(selectedFieldId, currentYear, currentMonth)
      .then((res) => {
        const payload = res.data || {};
        const daysArr = Array.isArray(payload.days) ? payload.days : [];
        const map = {};
        daysArr.forEach((d) => {
          map[d.date] = d;
        });
        setMonthMap(map);
        setBookedSummary(Array.isArray(payload.booked_summary) ? payload.booked_summary : []);
      })
      .catch(() => {
        setMonthMap({});
        setBookedSummary([]);
      })
      .finally(() => setLoadingMonth(false));
  }, [step, selectedFieldId, currentYear, currentMonth]);

  // 3. Fetch Day Slots ONLY after user picks a date
  useEffect(() => {
    if (!selectedDate) {
      setDaySlots([]);
      setSelectedHours([]);
      return;
    }
    setLoadingDay(true);
    apiClient.public.availability(selectedFieldId, selectedDate)
      .then((res) => {
        let slots = [];
        if (res.data && Array.isArray(res.data.slots)) {
          slots = res.data.slots;
        } else if (Array.isArray(res.data)) {
          slots = res.data;
        }
        setDaySlots(slots);
        setSelectedHours([]);
      })
      .catch(() => {
        setDaySlots([]);
        setSelectedHours([]);
      })
      .finally(() => setLoadingDay(false));
  }, [selectedFieldId, selectedDate]);

  const activeField = useMemo(() => {
    return fields.find((f) => f.id === Number(selectedFieldId)) || fields[0];
  }, [fields, selectedFieldId]);

  const dayStartHour = Number(activeField?.day_start_hour || 6);
  const nightStartHour = Number(activeField?.night_start_hour || 15);
  const closeHour = Number(activeField?.close_hour || 24);
  const openHourStr = `${String(dayStartHour).padStart(2, '0')}:00`;
  const closeHourStr = `${String(closeHour).padStart(2, '0')}:00`;
  const isMaintenance =
    Boolean(activeField?.maintenance_mode) ||
    activeField?.status === 'maintenance' ||
    activeField?.status === 'perawatan';

  const calcDiscounted = (raw) => {
    const base = Math.max(0, Math.round(Number(raw) || 0));
    if (!activeField?.discount_active) return base;
    let finalPrice = base;
    const pct = Math.max(0, Math.min(95, Number(activeField?.discount_percent) || 0));
    const amt = Math.max(0, Math.round(Number(activeField?.discount_amount) || 0));
    if (pct > 0) finalPrice = Math.round((finalPrice * (100 - pct)) / 100);
    if (amt > 0) finalPrice = Math.max(0, finalPrice - amt);
    return finalPrice;
  };

  const getTierPrices = (tier) => {
    const rawDay = tier === 'mahasiswa'
      ? Number(activeField?.price_mahasiswa || activeField?.prices?.mahasiswa || 100000)
      : tier === 'karyawan'
      ? Number(activeField?.price_karyawan || activeField?.prices?.karyawan || 120000)
      : Number(activeField?.price_umum || activeField?.prices?.umum || 150000);

    const rawNight = tier === 'mahasiswa'
      ? Number(activeField?.price_mahasiswa_malam || activeField?.prices_malam?.mahasiswa || 135000)
      : tier === 'karyawan'
      ? Number(activeField?.price_karyawan_malam || activeField?.prices_malam?.karyawan || 160000)
      : Number(activeField?.price_umum_malam || activeField?.prices_malam?.umum || 200000);

    return {
      rawDay,
      finalDay: calcDiscounted(rawDay),
      rawNight,
      finalNight: calcDiscounted(rawNight),
    };
  };

  const umumPrices = getTierPrices('umum');
  const mhsPrices = getTierPrices('mahasiswa');
  const karPrices = getTierPrices('karyawan');

  // Exact per-hour calculation for Step 3 based on selected hours & tier
  const estimate = useMemo(() => {
    const tp = getTierPrices(selectedTier);
    let rawTotal = 0;
    let total = 0;
    let dayCount = 0;
    let nightCount = 0;

    selectedHours.forEach((h) => {
      if (h >= nightStartHour) {
        rawTotal += tp.rawNight;
        total += tp.finalNight;
        nightCount++;
      } else {
        rawTotal += tp.rawDay;
        total += tp.finalDay;
        dayCount++;
      }
    });

    const discountSaved = Math.max(0, rawTotal - total);
    const payNow = paymentType === 'dp_50' ? Math.round(total * 0.5) : total;
    const remaining = total - payNow;

    return { rawTotal, total, discountSaved, payNow, remaining, dayCount, nightCount };
  }, [activeField, selectedTier, selectedHours, paymentType, nightStartHour]);

  const animatedTotal = useCountUp(estimate.total, 320);

  const operationalSlots = useMemo(() => {
    return (Array.isArray(daySlots) ? daySlots : []).filter(
      (s) => Number(s.hour) >= dayStartHour && Number(s.hour) < closeHour
    );
  }, [daySlots, dayStartHour, closeHour]);

  const selectedDayStats = useMemo(() => {
    const avail = operationalSlots.filter((s) => s.status === 'available').length;
    const bookedHours = operationalSlots.filter((s) => s.status === 'booked').map((s) => s.hour);
    return {
      availableCount: avail,
      bookedCount: bookedHours.length,
      bookedRanges: mergeBookedRanges(bookedHours),
    };
  }, [operationalSlots]);

  const filteredSlots = useMemo(() => {
    if (sessionFilter === 'day') return operationalSlots.filter((s) => s.hour < nightStartHour);
    if (sessionFilter === 'night') return operationalSlots.filter((s) => s.hour >= nightStartHour);
    return operationalSlots;
  }, [operationalSlots, sessionFilter, nightStartHour]);

  const toggleHour = (hour, status) => {
    if (status !== 'available') return;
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

  const selectedRangeLabel = useMemo(() => {
    if (selectedHours.length === 0) return 'Belum pilih jam';
    const min = Math.min(...selectedHours);
    const max = Math.max(...selectedHours);
    return `${String(min).padStart(2, '0')}:00 – ${String(max + 1).padStart(2, '0')}:00 WIB`;
  }, [selectedHours]);

  const formatShortDate = (isoDate) => {
    if (!isoDate) return '-';
    try {
      const dt = new Date(`${isoDate}T00:00:00`);
      return new Intl.DateTimeFormat('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }).format(dt);
    } catch {
      return isoDate;
    }
  };

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const firstDayIndex = new Date(currentYear, currentMonth - 1, 1).getDay();

  const handleProceedToBooking = () => {
    if (isMaintenance) return;
    if (!selectedDate || selectedHours.length === 0) return;
    if (user && ['admin', 'superadmin'].includes(user.role)) {
      navigate('/admin/booking-langsung');
      return;
    }
    const minHour = Math.min(...selectedHours);
    const duration = selectedHours.length;
    const params = `field_id=${selectedFieldId}&date=${selectedDate}&start_hour=${minHour}&duration=${duration}&tier=${selectedTier}&pay=${paymentType}&autolock=1`;
    if (selectedTier === 'umum') {
      navigate(user ? `/dashboard/booking?${params}` : `/booking?${params}`);
    } else if (user) {
      navigate(`/dashboard/booking?${params}`);
    } else {
      navigate(`/login?redirect=${encodeURIComponent(`/dashboard/booking?${params}`)}`);
    }
  };

  const scrollToFlowTop = () => {
    const el = document.getElementById('tarif');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const goToStep = (nextStep) => {
    setStep(nextStep);
    setTimeout(scrollToFlowTop, 60);
  };

  const flowSteps = [
    { id: 1, label: '1. Tarif' },
    { id: 2, label: '2. Tanggal & Jam' },
    { id: 3, label: '3. Estimasi' },
  ];

  return (
    <section id="tarif" className="py-8 sm:py-14 bg-[var(--paper-2)] relative overflow-x-clip scroll-mt-24">
      <div id="jadwal" className="scroll-mt-24" />
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 space-y-5 sm:space-y-7">
        {/* Maintenance Mode / Field Closed Banner */}
        {isMaintenance && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-2.5 text-xs sm:text-sm font-semibold">
              <CalendarX2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Pemesanan online sedang ditutup sementara untuk pemeliharaan sistem atau lapangan. Silakan hubungi pengelola melalui WhatsApp untuk informasi jadwal.
              </span>
            </div>
            <a
              href={`https://wa.me/${(activeField?.admin_whatsapp || '6285832303702').replace(/\D/g, '').replace(/^0/, '62')}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#0F7D55] hover:bg-[#0B6644] text-white font-bold text-xs shrink-0 transition-colors"
            >
              Hubungi Pengelola
            </a>
          </div>
        )}

        {/* Compact Header + 3-Step Indicator */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="font-sans font-extrabold text-base sm:text-2xl lg:text-3xl text-[var(--ink)] tracking-tight leading-snug">
              Cek Tarif dan Jadwal{' '}
              <span className="text-[var(--accent-heading)]">yang Tersedia Sekarang!</span>
            </h2>
            {activeField?.discount_active && (Number(activeField?.discount_percent) > 0 || Number(activeField?.discount_amount) > 0) && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white text-[11px] font-bold">
                <Tag className="w-3 h-3" />
                <span>
                  {activeField.discount_label || 'PROMO'}: Hemat{' '}
                  {Number(activeField.discount_percent) > 0
                    ? `${activeField.discount_percent}%`
                    : formatRupiah(activeField.discount_amount)}
                  /jam
                </span>
              </div>
            )}
          </div>

          {/* Stepper Pills */}
          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
            {flowSteps.map((s) => {
              const isCurrent = step === s.id;
              const isDone = step > s.id;
              const canClick = s.id === 1 || (s.id === 2) || (s.id === 3 && selectedDate && selectedHours.length > 0);
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={!canClick}
                  onClick={() => canClick && setStep(s.id)}
                  className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all text-center ${
                    isCurrent
                      ? 'bg-[#0F7D55] text-white shadow-xs cursor-pointer'
                      : isDone
                      ? 'bg-emerald-50 text-[#0F7D55] hover:bg-emerald-100 cursor-pointer'
                      : canClick
                      ? 'text-slate-600 hover:bg-slate-50 cursor-pointer'
                      : 'text-slate-300 cursor-not-allowed'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Progressive Step Content (No AnimatePresence mode="wait" to avoid lockup with nested infinite animations) */}
        <div>
          {/* TAHAP 1: PILIH TARIF */}
          {step === 1 && (
            <div className="animate-in fade-in duration-200">
              <TarifShowcase
                tiersData={{
                  mahasiswa: mhsPrices,
                  karyawan: karPrices,
                  umum: umumPrices,
                }}
                selectedTier={selectedTier}
                selectedSession={selectedSession}
                onSelectItem={(tier, session) => {
                  setSelectedTier(tier);
                  setSelectedSession(session);
                }}
                onBookClick={(tier, session) => {
                  setSelectedTier(tier);
                  setSelectedSession(session);
                  setSessionFilter('all');
                  goToStep(2);
                }}
                ctaLabel="Selanjutnya"
                dayStartHour={dayStartHour}
                nightStartHour={nightStartHour}
                closeHour={closeHour}
                discountActive={Boolean(activeField?.discount_active)}
                discountPercent={Number(activeField?.discount_percent || 0)}
                discountAmount={Number(activeField?.discount_amount || 0)}
                discountLabel={activeField?.discount_label || ''}
                userCategory={user?.category || null}
                isMaintenance={isMaintenance}
              />
            </div>
          )}

          {/* TAHAP 2: PILIH TANGGAL & JAM */}
          {step === 2 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start animate-in fade-in duration-200">
              {/* LEFT: Calendar + Booked Summary */}
              <div className="lg:col-span-5 space-y-3.5">
                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/80 shadow-xs space-y-3">
                  {/* Calendar Month Header */}
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <CalendarIcon className="w-4 h-4 text-[#0F7D55]" />
                      <span className="font-sans font-bold text-sm sm:text-base text-[#0E2A20]">
                        {MONTH_NAMES[currentMonth - 1]} {currentYear}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handlePrevMonth}
                        aria-label="Bulan sebelumnya"
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-50 border border-slate-200 hover:border-[#0F7D55] text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextMonth}
                        aria-label="Bulan berikutnya"
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-50 border border-slate-200 hover:border-[#0F7D55] text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Weekday Headers */}
                  <div className="grid grid-cols-7 text-center font-sans text-[10px] font-bold text-slate-400 uppercase">
                    {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
                      <div key={d} className="py-1">{d}</div>
                    ))}
                  </div>

                  {/* Calendar Grid */}
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {Array.from({ length: firstDayIndex }).map((_, i) => (
                      <div key={`empty-${i}`} className="h-8 sm:h-10" />
                    ))}

                    {Array.from({ length: daysInMonth }).map((_, i) => {
                      const dayNum = i + 1;
                      const dateKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                      const isSelected = selectedDate === dateKey;
                      const isPast = dateKey < todayStr;
                      const isToday = dateKey === todayStr;

                      const dayInfo = monthMap[dateKey];
                      const bookedCount = dayInfo ? Number(dayInfo.booked_slots || 0) : 0;
                      const availableCount = dayInfo ? Number(dayInfo.available_slots ?? 1) : 1;

                      let dotColor = 'bg-emerald-500';
                      if (isPast) dotColor = 'bg-slate-200';
                      else if (availableCount === 0) dotColor = 'bg-rose-500';
                      else if (bookedCount > 0) dotColor = 'bg-amber-400';

                      return (
                        <button
                          key={dateKey}
                          type="button"
                          disabled={isPast}
                          onClick={() => setSelectedDate(dateKey)}
                          className={`relative h-8 sm:h-10 rounded-lg sm:rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[#0F7D55] text-white font-extrabold shadow-sm'
                              : isPast
                              ? 'text-slate-300 cursor-not-allowed'
                              : isToday
                              ? 'bg-emerald-50 text-[#0F7D55] font-extrabold border border-[#0F7D55]'
                              : bookedCount > 0
                              ? 'bg-amber-50/70 text-[#0E2A20] font-bold border border-amber-200/80'
                              : 'bg-slate-50/70 text-[#0E2A20] font-semibold hover:bg-emerald-50'
                          }`}
                        >
                          <span className="font-sans text-[11px] sm:text-xs leading-none">{dayNum}</span>
                          <span className={`w-1 sm:w-1.5 h-1 sm:h-1.5 rounded-full mt-0.5 sm:mt-1 ${isSelected ? 'bg-white' : dotColor}`} />
                        </button>
                      );
                    })}
                  </div>

                  {/* Compact Footer Legend */}
                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-500">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" />Kosong</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" />Sebagian</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500" />Penuh</span>
                    </div>
                    <span className="font-semibold text-[#0F7D55]">{openHourStr}–{closeHourStr}</span>
                  </div>
                </div>

                {/* Compact Booked Summary */}
                <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-[#0E2A20]">
                      <CalendarX2 className="w-3.5 h-3.5 text-rose-600" />
                      <span>Jadwal Terisi ({MONTH_NAMES[currentMonth - 1]})</span>
                    </div>
                    <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full">
                      {bookedSummary.length} tgl
                    </span>
                  </div>
                  {loadingMonth ? (
                    <div className="text-xs text-slate-400 py-2 text-center">Memuat...</div>
                  ) : bookedSummary.length === 0 ? (
                    <div className="p-2.5 rounded-xl bg-emerald-50/70 text-[11px] text-emerald-800 font-medium flex items-center gap-1.5">
                      <CalendarCheck className="w-3.5 h-3.5 text-[#0F7D55] shrink-0" />
                      <span>Belum ada jadwal terisi bulan ini.</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {bookedSummary.map((item) => (
                        <button
                          key={item.date}
                          type="button"
                          onClick={() => setSelectedDate(item.date)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                            item.date === selectedDate
                              ? 'bg-emerald-50 border-[#0F7D55]'
                              : 'bg-slate-50/70 border-slate-200/70 hover:border-emerald-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-[#0E2A20] mr-2">{formatShortDate(item.date)}</span>
                            <span className="font-mono text-[10px] text-rose-700">
                              {(Array.isArray(item?.booked_ranges) ? item.booked_ranges : []).join(', ')}
                            </span>
                          </div>
                          <span className="text-[10px] font-bold text-rose-600 shrink-0">{item.booked_slots}j</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT: Time Slots (only after date selected) */}
              <div className="lg:col-span-7 bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4">
                {!selectedDate ? (
                  <div className="py-10 sm:py-16 text-center space-y-2">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0F7D55] flex items-center justify-center mx-auto">
                      <CalendarIcon className="w-5 h-5" />
                    </div>
                    <h3 className="font-sans font-bold text-sm sm:text-base text-[#0E2A20]">
                      Pilih Tanggal di Kalender
                    </h3>
                    <p className="text-xs text-slate-500">
                      Jam tersedia akan muncul setelah tanggal dipilih.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Kembali ke Tarif</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 flex-wrap">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-sans font-bold text-xs sm:text-base text-[#0E2A20]">
                            {formatDate(selectedDate)}
                          </h3>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF8F1] text-[#0F7D55]">
                            {selectedDayStats.availableCount} kosong
                          </span>
                        </div>
                        <p className="text-[10px] sm:text-[11px] text-slate-400">
                          Operasional {openHourStr}–{closeHourStr} WIB · Maks. 3 jam
                        </p>
                      </div>

                      <div className="inline-flex p-0.5 sm:p-1 rounded-xl bg-slate-100 border border-slate-200/70 shrink-0">
                        {[
                          { id: 'all', label: 'Semua' },
                          { id: 'day', label: 'Siang', icon: Sun },
                          { id: 'night', label: 'Malam', icon: Moon },
                        ].map((tab) => {
                          const TabIcon = tab.icon;
                          const active = sessionFilter === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setSessionFilter(tab.id)}
                              className={`px-2 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                                active ? 'bg-white text-[#0F7D55] shadow-xs font-bold' : 'text-slate-500'
                              }`}
                            >
                              {TabIcon && <TabIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3" />}
                              <span>{tab.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {loadingDay ? (
                      <div className="py-10 text-center text-xs text-slate-400">Memuat slot jam...</div>
                    ) : (
                      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                        {filteredSlots.map((slot) => {
                          const hour = slot.hour;
                          const status = slot.status || 'available';
                          const isAvailable = status === 'available';
                          const isSelected = selectedHours.includes(hour);
                          const isBooked = status === 'booked';
                          const isLocked = status === 'locked' || status === 'pending_hold';
                          const isPast = status === 'past';
                          const isNight = hour >= nightStartHour;

                          return (
                            <button
                              key={hour}
                              type="button"
                              disabled={!isAvailable}
                              onClick={() => toggleHour(hour, status)}
                              className={`p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border text-left transition-all flex flex-col justify-between min-h-[48px] sm:min-h-[64px] ${
                                isSelected
                                  ? 'bg-[#0F7D55] border-[#0F7D55] text-white shadow-sm cursor-pointer'
                                  : isAvailable
                                  ? 'bg-white border-slate-200 text-[#0E2A20] hover:border-[#0F7D55] hover:bg-emerald-50/40 cursor-pointer'
                                  : isBooked
                                  ? 'bg-rose-50/70 border-rose-200 text-rose-700 cursor-not-allowed'
                                  : isLocked
                                  ? 'bg-amber-50/70 border-amber-200 text-amber-800 cursor-not-allowed'
                                  : 'bg-slate-50 border-slate-200/70 text-slate-400 cursor-not-allowed opacity-65'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-0.5">
                                <span className="font-sans font-bold text-[11px] sm:text-sm tabular-nums">
                                  {String(hour).padStart(2, '0')}:00
                                </span>
                                {isSelected ? (
                                  <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white stroke-[3] shrink-0" />
                                ) : isNight ? (
                                  <Moon className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-indigo-500 shrink-0" />
                                ) : (
                                  <Sun className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-500 shrink-0" />
                                )}
                              </div>
                              <span className={`text-[8px] sm:text-[9px] font-bold mt-0.5 sm:mt-1 truncate ${
                                isSelected
                                  ? 'text-emerald-100'
                                  : isAvailable
                                  ? 'text-[#0F7D55]'
                                  : isBooked
                                  ? 'text-rose-600'
                                  : isLocked
                                  ? 'text-amber-700'
                                  : 'text-slate-400'
                              }`}>
                                {isSelected ? 'Dipilih' : isAvailable ? 'Tersedia' : isBooked ? 'Terisi' : isLocked ? 'Proses' : isPast ? 'Lewat' : 'Tutup'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Bottom Action Bar (same horizontal rhythm on mobile & desktop) */}
                    <div className="rounded-xl p-3 sm:p-4 bg-gradient-to-br from-[#0F3D34] to-[#082620] text-white flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] sm:text-[11px] text-emerald-200/80 truncate">
                          {formatShortDate(selectedDate)} · {selectedHours.length} Jam
                        </div>
                        <div className="font-sans font-extrabold text-xs sm:text-base tabular-nums truncate">
                          {selectedRangeLabel}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => goToStep(1)}
                          className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-[11px] sm:text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                          <span className="hidden sm:inline">Kembali</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectedHours.length === 0}
                          onClick={() => goToStep(3)}
                          className="px-3.5 sm:px-5 py-1.5 sm:py-2 rounded-full bg-white hover:bg-emerald-50 text-[#0B332C] font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                        >
                          <span>Selanjutnya</span>
                          <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0F7D55]" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAHAP 3: RINGKASAN LAPANGAN MINI SOCCER POLINELA & LANJUT BAYAR */}
          {step === 3 && (() => {
            const tp = getTierPrices(selectedTier);
            return (
              <div className="max-w-md mx-auto animate-in fade-in duration-200">
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-emerald-500/20 shadow-sm space-y-3.5">
                  {/* Field Header */}
                  <div className="pb-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-sans font-bold text-sm sm:text-base text-[#0E2A20] truncate">
                        {activeField?.name || 'Lapangan Mini Soccer Polinela'}
                      </h3>
                      <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-[#12A150] shrink-0" />
                        <span className="truncate">Polinela, Bandar Lampung</span>
                      </p>
                    </div>
                    <Chip tier={selectedTier} />
                  </div>

                  {/* Quick Category Switcher */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'umum', label: 'Umum' },
                      { id: 'karyawan', label: 'Karyawan' },
                      { id: 'mahasiswa', label: 'Mahasiswa' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTier(t.id)}
                        className={`h-8 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                          selectedTier === t.id
                            ? 'bg-[#0F7D55] text-white border-[#0F7D55]'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-300'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {/* Rates & Selected Schedule Details */}
                  <div className="space-y-1.5 text-xs font-sans">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Siang ({String(dayStartHour).padStart(2, '0')}–{String(nightStartHour).padStart(2, '0')})</span>
                      <span className="font-bold text-[#0E2A20]">{formatRupiah(tp.finalDay)}/j</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Malam ({String(nightStartHour).padStart(2, '0')}–{String(closeHour).padStart(2, '0')})</span>
                      <span className="font-bold text-indigo-700">{formatRupiah(tp.finalNight)}/j</span>
                    </div>
                    {estimate.discountSaved > 0 && (
                      <div className="flex justify-between items-center text-rose-600 font-bold">
                        <span>Diskon Promo</span>
                        <span>-{formatRupiah(estimate.discountSaved)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-1.5 border-t border-slate-100">
                      <span className="text-slate-500">Tanggal</span>
                      <span className="font-bold text-[#0E2A20]">{formatDateIndo(selectedDate)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Jam</span>
                      <span className="font-bold text-[#0E2A20]">
                        {selectedHours.length > 0
                          ? `${Math.min(...selectedHours)}:00 - ${Math.max(...selectedHours) + 1}:00 (${selectedHours.length}j)`
                          : '-'}
                      </span>
                    </div>
                  </div>

                  {/* Payment Scheme Selector (DP 50% / Lunas 100%) */}
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setPaymentType('dp_50')}
                      className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        paymentType === 'dp_50'
                          ? 'bg-emerald-50 border-[#0F7D55] text-[#0B7A3B]'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      DP 50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentType('full_100')}
                      className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                        paymentType === 'full_100'
                          ? 'bg-emerald-50 border-[#0F7D55] text-[#0B7A3B]'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      Lunas 100%
                    </button>
                  </div>

                  {/* Total & Pay Now Box */}
                  <div className="pt-2.5 border-t border-slate-100 space-y-2">
                    <div className="flex justify-between items-baseline">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">Total</span>
                      <span className="font-sans font-extrabold text-xl text-[#0E2A20] tabular-nums">
                        {formatRupiah(animatedTotal)}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200/80 space-y-1">
                      <div className="flex justify-between items-center text-xs text-[#0B7A3B] font-bold">
                        <span>{paymentType === 'dp_50' ? 'DP 50%' : 'Lunas 100%'}</span>
                        <span className="text-sm font-extrabold tabular-nums">{formatRupiah(estimate.payNow)}</span>
                      </div>
                      {estimate.remaining > 0 && (
                        <div className="flex justify-between items-center text-[11px] text-slate-500">
                          <span>Sisa di lapangan</span>
                          <span className="font-semibold text-slate-700 tabular-nums">{formatRupiah(estimate.remaining)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      disabled={isMaintenance || selectedHours.length === 0}
                      onClick={handleProceedToBooking}
                      className="w-full h-10 sm:h-11 rounded-xl bg-gradient-to-b from-[#18B85C] to-[#0A803E] hover:from-[#1FCA67] hover:to-[#0B9247] text-white font-sans font-bold text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-40"
                    >
                      <span>
                        {isMaintenance
                          ? 'Booking Ditutup Sementara'
                          : !user && selectedTier !== 'umum'
                            ? 'Login & Bayar'
                            : 'Lanjut Bayar'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="w-full h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-sans font-semibold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Ubah Jadwal</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </section>
  );
}

export default PricingCalculator;
