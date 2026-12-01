import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { apiClient } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../utils/format';
import {
  Calendar as CalendarIcon,
  Clock,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Check,
  Moon,
  Sun,
  CalendarCheck,
  CalendarX2,
} from 'lucide-react';

function getLocalTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

export function ScheduleSection() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [fields, setFields] = useState([
    { id: 1, name: 'Lapangan Mini Soccer Polinela', day_start_hour: 6, night_start_hour: 15, close_hour: 24 },
  ]);
  const [selectedFieldId, setSelectedFieldId] = useState(1);

  const today = new Date();
  const todayStr = getLocalTodayStr();
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth() + 1); // 1-12
  const [selectedDate, setSelectedDate] = useState(todayStr);

  // Month availability map keyed by 'YYYY-MM-DD' + booked summary list
  const [monthMap, setMonthMap] = useState({});
  const [bookedSummary, setBookedSummary] = useState([]);
  const [loadingMonth, setLoadingMonth] = useState(false);

  // Hourly slots for selected date
  const [daySlots, setDaySlots] = useState([]);
  const [loadingDay, setLoadingDay] = useState(false);

  // Filter tabs for mobile readability: 'all' | 'day' | 'night'
  const [sessionFilter, setSessionFilter] = useState('all');

  // Selected consecutive hours (max 3)
  const [selectedHours, setSelectedHours] = useState([]);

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

  // 2. Fetch Month Availability
  useEffect(() => {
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
  }, [selectedFieldId, currentYear, currentMonth]);

  // 3. Fetch Day Slots
  useEffect(() => {
    setLoadingDay(true);
    apiClient.public.availability(selectedFieldId, selectedDate)
      .then((res) => {
        let slots = [];
        if (res.data && Array.isArray(res.data.slots)) {
          slots = res.data.slots;
        } else if (Array.isArray(res.data)) {
          slots = res.data;
        } else {
          slots = Array.from({ length: 18 }, (_, i) => ({
            hour: i + 6,
            status: 'available',
          }));
        }
        setDaySlots(slots);
        setSelectedHours((prev) => {
          const avail = slots.filter((s) => s.status === 'available').map((s) => s.hour);
          const valid = prev.filter((h) => avail.includes(h));
          if (valid.length > 0) return valid;
          return avail.length > 0 ? [avail[0]] : [];
        });
      })
      .catch(() => {
        const fallback = Array.from({ length: 18 }, (_, i) => ({
          hour: i + 6,
          status: 'available',
        }));
        setDaySlots(fallback);
        setSelectedHours([8]);
      })
      .finally(() => setLoadingDay(false));
  }, [selectedFieldId, selectedDate]);

  const activeFieldObj = fields.find((f) => f.id === Number(selectedFieldId)) || fields[0] || {};
  const openHourNum = Number(activeFieldObj.day_start_hour || 6);
  const nightStartNum = Number(activeFieldObj.night_start_hour || 15);
  const closeHourNum = Number(activeFieldObj.close_hour || 24);
  const openHourStr = `${String(openHourNum).padStart(2, '0')}:00`;
  const closeHourStr = `${String(closeHourNum).padStart(2, '0')}:00`;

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

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];

  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const firstDayIndex = new Date(currentYear, currentMonth - 1, 1).getDay();

  // Stats & booked ranges for the selected date
  const selectedDayStats = useMemo(() => {
    const avail = daySlots.filter((s) => s.status === 'available').length;
    const bookedHours = daySlots.filter((s) => s.status === 'booked').map((s) => s.hour);
    const lockedHours = daySlots
      .filter((s) => s.status === 'locked' || s.status === 'pending_hold')
      .map((s) => s.hour);
    return {
      availableCount: avail,
      bookedCount: bookedHours.length,
      bookedRanges: mergeBookedRanges(bookedHours),
      lockedRanges: mergeBookedRanges(lockedHours),
    };
  }, [daySlots]);

  const filteredSlots = useMemo(() => {
    if (sessionFilter === 'day') return daySlots.filter((s) => s.hour < nightStartNum);
    if (sessionFilter === 'night') return daySlots.filter((s) => s.hour >= nightStartNum);
    return daySlots;
  }, [daySlots, sessionFilter, nightStartNum]);

  const toggleHour = (hour, status) => {
    if (status !== 'available') return;
    if (selectedHours.includes(hour)) {
      if (selectedHours.length > 1) {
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
    if (selectedHours.length === 0) return 'Belum ada jam dipilih';
    const min = Math.min(...selectedHours);
    const max = Math.max(...selectedHours);
    return `${String(min).padStart(2, '0')}:00 – ${String(max + 1).padStart(2, '0')}:00 WIB`;
  }, [selectedHours]);

  const handleProceedBooking = () => {
    if (selectedHours.length === 0) return;
    const minHour = Math.min(...selectedHours);
    const duration = selectedHours.length;
    const params = `field_id=${selectedFieldId}&date=${selectedDate}&start_hour=${minHour}&duration=${duration}`;
    if (user) {
      navigate(`/dashboard/booking?${params}`);
    } else {
      navigate(`/booking?${params}`);
    }
  };

  const formatShortDate = (isoDate) => {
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

  return (
    <section
      id="jadwal"
      className="py-14 sm:py-24 bg-[var(--paper)] text-[var(--ink)] px-3.5 sm:px-6 lg:px-8 relative overflow-hidden scroll-mt-24"
    >
      <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 sm:pb-6 border-b border-slate-200/80">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#12A150]/30 text-[#0B7A3B] font-sans font-semibold text-[11px] tracking-wide uppercase shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#12A150] animate-pulse shrink-0" />
              <span>Jadwal Real-Time</span>
            </div>
            <h2 className="font-sans font-extrabold text-2xl sm:text-4xl tracking-tight leading-tight text-[#0E2A20]">
              Cek Jadwal Lapangan{' '}
              <span className="text-[#0F7D55] block sm:inline">Bebas Antrean &amp; Transparan</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-xl">
              Lihat tanggal &amp; jam yang sudah terisi maupun slot kosong ({openHourStr}–{closeHourStr} WIB) secara langsung.
            </p>
          </div>

          {/* Compact Legend */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-4 gap-y-2 text-[11px] sm:text-xs font-medium text-slate-600 bg-white px-3.5 py-2.5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#12A150] shrink-0" />
              <span>Tersedia</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
              <span>Terisi</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
              <span>Proses</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-300 shrink-0" />
              <span>Lewat</span>
            </div>
          </div>
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
          {/* LEFT COLUMN (5 cols): Calendar + Daftar Tanggal Sudah Dibooking */}
          <div className="lg:col-span-5 space-y-4">
            {/* Monthly Calendar Card */}
            <div className="bg-white rounded-[24px] p-4 sm:p-6 border border-slate-200/80 shadow-[0_10px_30px_rgba(14,42,32,0.05)] space-y-4">
              {/* Calendar Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EAF8F1] text-[#0F7D55] flex items-center justify-center shrink-0">
                    <CalendarIcon className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span className="font-sans font-bold text-base sm:text-lg text-[#0E2A20] tracking-tight">
                    {monthNames[currentMonth - 1]} {currentYear}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    aria-label="Bulan sebelumnya"
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#0F7D55] hover:bg-emerald-50 text-slate-700 hover:text-[#0F7D55] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    aria-label="Bulan berikutnya"
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#0F7D55] hover:bg-emerald-50 text-slate-700 hover:text-[#0F7D55] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 text-center font-sans text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
                {Array.from({ length: firstDayIndex }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-10 sm:h-11" />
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
                      title={
                        bookedCount > 0
                          ? `${bookedCount} jam sudah terisi`
                          : isPast
                          ? 'Tanggal sudah lewat'
                          : 'Semua jam tersedia'
                      }
                      className={`relative h-10 sm:h-11 rounded-xl flex flex-col items-center justify-center transition-all duration-150 cursor-pointer ${
                        isSelected
                          ? 'bg-[#0F7D55] text-white font-extrabold shadow-[0_6px_16px_rgba(15,125,85,0.32)] scale-[1.03]'
                          : isPast
                          ? 'text-slate-300 cursor-not-allowed'
                          : isToday
                          ? 'bg-emerald-50 text-[#0F7D55] font-extrabold border-2 border-[#0F7D55]'
                          : bookedCount > 0
                          ? 'bg-amber-50/70 text-[#0E2A20] font-bold border border-amber-200/80 hover:border-[#0F7D55]'
                          : 'bg-slate-50/70 text-[#0E2A20] font-semibold border border-transparent hover:bg-emerald-50 hover:border-emerald-200'
                      }`}
                    >
                      <span className="font-sans text-xs leading-none">{dayNum}</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1 ${
                          isSelected ? 'bg-white' : dotColor
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Compact Footer Info */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                  <span>Tanda kuning = ada jam terisi</span>
                </span>
                <span className="font-semibold text-[#0F7D55]">
                  {openHourStr}–{closeHourStr} WIB
                </span>
              </div>
            </div>

            {/* Booked Schedule Summary Card (Transparan: Tanggal & Jam Terisi Bulan Ini) */}
            <div className="bg-white rounded-[22px] p-4 sm:p-5 border border-slate-200/80 shadow-[0_8px_24px_rgba(14,42,32,0.04)]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <CalendarX2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-sans font-bold text-xs sm:text-sm text-[#0E2A20] leading-tight">
                      Jadwal Sudah Dibooking
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Bulan {monthNames[currentMonth - 1]} {currentYear}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-600 border border-rose-200/70">
                  {bookedSummary.length} Tanggal
                </span>
              </div>

              {loadingMonth ? (
                <div className="py-4 text-center text-xs text-slate-400">Memuat jadwal terisi...</div>
              ) : bookedSummary.length === 0 ? (
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/60 flex items-center gap-2.5 text-xs text-emerald-800 font-medium">
                  <CalendarCheck className="w-4 h-4 text-[#0F7D55] shrink-0" />
                  <span>Belum ada jadwal terisi bulan ini — semua tanggal masih terbuka.</span>
                </div>
              ) : (
                <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                  {bookedSummary.map((item) => {
                    const isCurrent = item.date === selectedDate;
                    return (
                      <button
                        key={item.date}
                        type="button"
                        onClick={() => setSelectedDate(item.date)}
                        className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-2 ${
                          isCurrent
                            ? 'bg-emerald-50/90 border-[#0F7D55] shadow-2xs'
                            : 'bg-slate-50/70 border-slate-200/70 hover:border-emerald-300 hover:bg-emerald-50/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-sans font-bold text-xs text-[#0E2A20]">
                            {formatShortDate(item.date)}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {item.booked_ranges.map((rng) => (
                              <span
                                key={rng}
                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200/80 font-mono text-[10px] font-semibold"
                              >
                                {rng}
                              </span>
                            ))}
                          </div>
                        </div>
                        <span className="text-[10px] font-bold text-rose-600 shrink-0 mt-0.5">
                          {item.booked_slots} jam
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (7 cols): Hourly Slot Picker + Dark Emerald CTA Bar */}
          <div className="lg:col-span-7 bg-white rounded-[24px] p-4 sm:p-6 border border-slate-200/80 shadow-[0_10px_30px_rgba(14,42,32,0.05)] space-y-4 sm:space-y-5">
            {/* Header Date + Availability Count + Session Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-sans font-bold text-base sm:text-xl text-[#0E2A20] tracking-tight">
                    {formatDate(selectedDate)}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#EAF8F1] text-[#0F7D55]">
                    {selectedDayStats.availableCount} kosong
                  </span>
                  {selectedDayStats.bookedCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-600">
                      {selectedDayStats.bookedCount} terisi
                    </span>
                  )}
                </div>
                <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                  Ketuk jam kosong untuk memilih (maks. 3 jam berurutan).
                </p>
              </div>

              {/* Session Filter Tabs for Easy Mobile Browsing */}
              <div className="grid grid-cols-3 sm:inline-flex p-1 rounded-xl bg-slate-100/90 border border-slate-200/70">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'day', label: 'Siang', icon: Sun },
                  { id: 'night', label: 'Malam', icon: Moon },
                ].map((tab) => {
                  const active = sessionFilter === tab.id;
                  const TabIcon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSessionFilter(tab.id)}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-[#0F7D55] shadow-xs font-bold'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      {TabIcon && <TabIcon className="w-3 h-3" />}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Highlighted Banner of Booked Times on Selected Date */}
            {selectedDayStats.bookedRanges.length > 0 && (
              <div className="p-3 rounded-2xl bg-rose-50/80 border border-rose-200/80 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-rose-700 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Sudah dibooking:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedDayStats.bookedRanges.map((rng) => (
                    <span
                      key={rng}
                      className="px-2 py-0.5 rounded-md bg-white text-rose-700 border border-rose-200 font-mono text-[11px] font-bold"
                    >
                      {rng} WIB
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Hourly Slot Grid */}
            {loadingDay ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-2.5">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-16 sm:h-[70px] rounded-2xl bg-slate-100 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${selectedDate}-${sessionFilter}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-2.5"
                >
                  {filteredSlots.map((slot) => {
                    const hour = slot.hour;
                    const status = slot.status || 'available';
                    const isAvailable = status === 'available';
                    const isBooked = status === 'booked';
                    const isLocked = status === 'locked' || status === 'pending_hold';
                    const isPast = status === 'past';
                    const isSelected = selectedHours.includes(hour) && isAvailable;
                    const isNight = hour >= nightStartNum;

                    return (
                      <button
                        key={hour}
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => toggleHour(hour, status)}
                        className={`p-2.5 sm:p-3 rounded-2xl border text-left transition-all duration-150 flex flex-col justify-between min-h-[64px] sm:min-h-[72px] ${
                          isSelected
                            ? 'bg-gradient-to-br from-[#0F7D55] to-[#0A6443] border-[#0F7D55] text-white shadow-[0_8px_18px_rgba(15,125,85,0.28)] scale-[1.02] cursor-pointer'
                            : isAvailable
                            ? 'bg-white border-slate-200/90 text-[#0E2A20] hover:border-[#0F7D55] hover:bg-emerald-50/40 active:scale-[0.97] cursor-pointer'
                            : isBooked
                            ? 'bg-rose-50/85 border-rose-200 text-rose-700 cursor-not-allowed'
                            : isLocked
                            ? 'bg-amber-50/85 border-amber-200 text-amber-800 cursor-not-allowed'
                            : 'bg-slate-50 border-slate-200/60 text-slate-400 cursor-not-allowed opacity-70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`font-sans font-bold text-xs sm:text-sm tabular-nums ${
                              isSelected
                                ? 'text-white'
                                : isBooked
                                ? 'text-rose-700'
                                : isPast
                                ? 'text-slate-400'
                                : 'text-[#0E2A20]'
                            }`}
                          >
                            {String(hour).padStart(2, '0')}:00
                          </span>

                          {isSelected ? (
                            <span className="w-4 h-4 rounded-full bg-white text-[#0F7D55] flex items-center justify-center shrink-0">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          ) : isNight ? (
                            <Moon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isBooked ? 'text-rose-400' : isPast ? 'text-slate-300' : 'text-indigo-400'
                              }`}
                            />
                          ) : (
                            <Sun
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isBooked ? 'text-rose-400' : isPast ? 'text-slate-300' : 'text-amber-400'
                              }`}
                            />
                          )}
                        </div>

                        <div className="mt-1.5">
                          {isSelected ? (
                            <span className="text-[10px] font-bold text-emerald-100">Dipilih</span>
                          ) : isAvailable ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0F7D55]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#12A150]" />
                              Tersedia
                            </span>
                          ) : isBooked ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Terisi
                            </span>
                          ) : isLocked ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                              Proses
                            </span>
                          ) : isPast ? (
                            <span className="text-[10px] font-medium text-slate-400">Lewat</span>
                          ) : (
                            <span className="text-[10px] font-medium text-slate-500">Tutup</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </motion.div>
              </AnimatePresence>
            )}

            {/* Dark Emerald Bottom Action Bar */}
            <div className="rounded-[20px] p-4 sm:p-5 bg-gradient-to-br from-[#0F3D34] via-[#0C342C] to-[#082620] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
              <div>
                <div className="text-[11px] font-medium text-emerald-200/80">
                  {formatShortDate(selectedDate)} · {selectedHours.length} Jam Dipilih
                </div>
                <div className="font-sans font-extrabold text-base sm:text-lg text-white tabular-nums mt-0.5">
                  {selectedRangeLabel}
                </div>
              </div>

              <button
                type="button"
                onClick={handleProceedBooking}
                disabled={selectedHours.length === 0}
                className="group w-full sm:w-auto px-6 py-3 rounded-full bg-white hover:bg-emerald-50 text-[#0B332C] font-sans font-bold text-xs sm:text-sm shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:pointer-events-none shrink-0"
              >
                <span>Pesan Jadwal Ini</span>
                <ArrowRight className="w-4 h-4 text-[#0F7D55] group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default ScheduleSection;
