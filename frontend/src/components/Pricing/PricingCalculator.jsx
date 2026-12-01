import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatRupiah } from '../../utils/format';
import { apiClient } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useCountUp } from '../../hooks/useCountUp';
import { TarifShowcase } from './TarifShowcase';
import { Calculator, ArrowRight, Sun, Moon, Tag } from 'lucide-react';

export function PricingCalculator({ onSelectTarif }) {
  const navigate = useNavigate();
  const { user } = useAuth();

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
      night_start_hour: 15,
      discount_active: false,
      discount_percent: 0,
      discount_amount: 0,
      discount_label: '',
      status: 'active'
    }
  ]);

  const [selectedFieldId, setSelectedFieldId] = useState(1);
  const [selectedTier, setSelectedTier] = useState(user?.category || 'umum');
  const [selectedSession, setSelectedSession] = useState('pagi_siang'); // 'pagi_siang' | 'sore_malam'
  const [duration, setDuration] = useState(2);
  const [paymentType, setPaymentType] = useState('dp_50'); // 'dp_50' | 'full_100'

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

  const activeField = useMemo(() => {
    return fields.find(f => f.id === Number(selectedFieldId)) || fields[0];
  }, [fields, selectedFieldId]);

  const dayStartHour = Number(activeField?.day_start_hour || 6);
  const nightStartHour = Number(activeField?.night_start_hour || 15);
  const closeHour = Number(activeField?.close_hour || 24);
  const dayHourStr = `${String(dayStartHour).padStart(2, '0')}:00`;
  const nightHourStr = `${String(nightStartHour).padStart(2, '0')}:00`;
  const closeHourStr = `${String(closeHour).padStart(2, '0')}:00`;

  const calcDiscounted = (raw) => {
    const base = Math.max(0, Math.round(Number(raw) || 0));
    if (!activeField?.discount_active) return base;
    let finalPrice = base;
    const pct = Math.max(0, Math.min(95, Number(activeField?.discount_percent) || 0));
    const amt = Math.max(0, Math.round(Number(activeField?.discount_amount) || 0));
    if (pct > 0) finalPrice = Math.round(finalPrice * (100 - pct) / 100);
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

  const currentTierPrices = useMemo(() => getTierPrices(selectedTier), [activeField, selectedTier]);
  const isNight = selectedSession === 'sore_malam';
  const rawPricePerHour = isNight ? currentTierPrices.rawNight : currentTierPrices.rawDay;
  const pricePerHour = isNight ? currentTierPrices.finalNight : currentTierPrices.finalDay;

  const originalTotal = rawPricePerHour * duration;
  const total = pricePerHour * duration;
  const discountSaved = Math.max(0, originalTotal - total);
  const payNow = paymentType === 'dp_50' ? Math.round(total / 2) : total;
  const remaining = total - payNow;

  const animatedTotal = useCountUp(total, 400);

  const handleBookingClick = (tier, sessionOverride) => {
    const targetTier = tier || selectedTier;
    const targetSession = sessionOverride || selectedSession;
    const startHr = targetSession === 'sore_malam' ? nightStartHour : Math.max(dayStartHour, 8);
    if (user) {
      navigate(`/dashboard/booking?field_id=${selectedFieldId}&tier=${targetTier}&start_hour=${startHr}&duration=${duration}`);
    } else if (targetTier === 'umum') {
      navigate(`/booking?field_id=${selectedFieldId}&tier=umum&start_hour=${startHr}&duration=${duration}`);
    } else {
      navigate(`/login?redirect=${encodeURIComponent(`/dashboard/booking?field_id=${selectedFieldId}&tier=${targetTier}&start_hour=${startHr}&duration=${duration}`)}`);
    }
  };

  const isMaintenance = activeField?.status === 'maintenance' || activeField?.status === 'perawatan';

  const umumPrices = getTierPrices('umum');
  const mhsPrices = getTierPrices('mahasiswa');
  const karPrices = getTierPrices('karyawan');

  return (
    <section id="tarif" className="py-12 sm:py-24 bg-[var(--paper-2)] relative scroll-mt-24">
      <div className="max-w-[1280px] mx-auto px-3.5 sm:px-12">
        
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-14">
          <div className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-full bg-white/85 border border-[#12A150]/30 text-[#0B7A3B] font-sans font-semibold text-[10px] sm:text-xs tracking-wide uppercase shadow-xs backdrop-blur-md mb-3 sm:mb-4">
            <span className="w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full bg-[#12A150] animate-pulse shrink-0" />
            <span>Skema Tarif Pagi-Siang &amp; Sore-Malam</span>
          </div>
          <h2 className="font-sans font-extrabold text-2xl sm:text-4xl text-[var(--ink)] tracking-tight">
            Tarif Transparan <span className="text-[var(--accent-heading)]">Sesuai Sesi &amp; Kategori</span>
          </h2>
          <p className="mt-2 sm:mt-3 text-xs sm:text-base text-[var(--ink-2)]">
            Tarif terbagi menjadi sesi <strong>Pagi – Siang ({dayHourStr} – {nightHourStr} WIB)</strong> dan sesi <strong>Sore – Malam ({nightHourStr} – {closeHourStr} WIB)</strong> untuk Umum, Mahasiswa, dan Karyawan.
          </p>

          {activeField?.discount_active && (Number(activeField?.discount_percent) > 0 || Number(activeField?.discount_amount) > 0) && (
            <div className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white text-xs font-extrabold shadow-sm">
              <Tag className="w-3.5 h-3.5" />
              <span>
                {activeField.discount_label || 'PROMO SPESIAL AKTIF'}: Hemat{' '}
                {Number(activeField.discount_percent) > 0 ? `${activeField.discount_percent}%` : formatRupiah(activeField.discount_amount)} / Jam!
              </span>
            </div>
          )}
        </div>

        {/* Interactive Split Tarif Showcase (Master-Detail with Animation) */}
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
          onBookClick={(tier, session) => handleBookingClick(tier, session)}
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

        {/* Interactive Estimator / Calculator Card (C2) */}
        <div className="bg-white rounded-[22px] sm:rounded-[28px] p-4 sm:p-8 border border-slate-200/80 shadow-[0_12px_36px_rgba(14,42,32,0.06)] max-w-4xl mx-auto">
          <div className="flex items-center gap-3 mb-5 sm:mb-7 pb-3.5 sm:pb-4 border-b border-slate-100">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#EAF8F1] text-[#0F7D55] flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2]" />
            </div>
            <div>
              <h3 className="font-sans font-bold text-base sm:text-xl text-[#0E2A20] leading-tight">
                Kalkulator Estimasi Biaya
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                Hitung perkiraan biaya sewa lapangan dengan cepat.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-stretch">
            {/* Form Controls Left Column */}
            <div className="lg:col-span-7 space-y-4 sm:space-y-5">
              {/* 1. Kategori */}
              <div>
                <label className="block text-[11px] sm:text-xs font-sans uppercase tracking-wider text-slate-500 mb-2 font-bold">
                  Kategori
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
                      onClick={() => setSelectedTier(t.id)}
                      className={`h-10 sm:h-11 rounded-xl font-sans text-xs sm:text-sm font-semibold border transition-all duration-150 cursor-pointer ${
                        selectedTier === t.id
                          ? 'bg-[#0F7D55] text-white border-[#0F7D55] shadow-sm'
                          : 'bg-slate-50/70 text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Sesi Waktu */}
              <div>
                <label className="block text-[11px] sm:text-xs font-sans uppercase tracking-wider text-slate-500 mb-2 font-bold">
                  Sesi Waktu
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSession('pagi_siang')}
                    className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      selectedSession === 'pagi_siang'
                        ? 'bg-emerald-50 border-[#0F7D55] text-[#0E2A20] shadow-xs'
                        : 'bg-slate-50/70 border-slate-200 text-slate-600 hover:border-emerald-300'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        selectedSession === 'pagi_siang'
                          ? 'bg-[#0F7D55] text-white'
                          : 'bg-amber-100/80 text-amber-600'
                      }`}
                    >
                      <Sun className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-sans font-bold text-xs sm:text-[13px] leading-tight truncate">
                        Pagi–Siang
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                        {dayHourStr}–{nightHourStr}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedSession('sore_malam')}
                    className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      selectedSession === 'sore_malam'
                        ? 'bg-emerald-50 border-[#0F7D55] text-[#0E2A20] shadow-xs'
                        : 'bg-slate-50/70 border-slate-200 text-slate-600 hover:border-emerald-300'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        selectedSession === 'sore_malam'
                          ? 'bg-[#0F7D55] text-white'
                          : 'bg-indigo-100/80 text-indigo-600'
                      }`}
                    >
                      <Moon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-sans font-bold text-xs sm:text-[13px] leading-tight truncate">
                        Sore–Malam
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                        {nightHourStr}–{closeHourStr}
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* 3. Durasi & 4. Pembayaran */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] sm:text-xs font-sans uppercase tracking-wider text-slate-500 mb-2 font-bold">
                    Durasi
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 2, 3].map((hrs) => (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => setDuration(hrs)}
                        className={`h-10 sm:h-11 rounded-xl font-sans text-xs sm:text-sm font-semibold border transition-all cursor-pointer tabular-nums ${
                          duration === hrs
                            ? 'bg-[#0F7D55] text-white border-[#0F7D55] shadow-sm'
                            : 'bg-slate-50/70 text-slate-700 border-slate-200 hover:border-emerald-300'
                        }`}
                      >
                        {hrs} Jam
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-sans uppercase tracking-wider text-slate-500 mb-2 font-bold">
                    Pembayaran QRIS
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentType('dp_50')}
                      className={`h-10 sm:h-11 rounded-xl font-sans text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
                        paymentType === 'dp_50'
                          ? 'bg-[#0F7D55] text-white border-[#0F7D55] shadow-sm'
                          : 'bg-slate-50/70 text-slate-700 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      DP 50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentType('full_100')}
                      className={`h-10 sm:h-11 rounded-xl font-sans text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
                        paymentType === 'full_100'
                          ? 'bg-[#0F7D55] text-white border-[#0F7D55] shadow-sm'
                          : 'bg-slate-50/70 text-slate-700 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      Lunas 100%
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Clean Dark Emerald Summary Card Right Column */}
            <div className="lg:col-span-5 rounded-[20px] p-5 sm:p-6 bg-gradient-to-br from-[#0F3D34] via-[#0C342C] to-[#082620] text-white shadow-[0_14px_36px_rgba(8,38,32,0.18)] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-emerald-200/80">
                  <span>Estimasi Total</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(pricePerHour)} × {duration} jam
                  </span>
                </div>

                <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
                  <span className="font-sans font-extrabold text-3xl sm:text-4xl text-white tabular-nums tracking-tight">
                    {formatRupiah(animatedTotal)}
                  </span>
                  {discountSaved > 0 && (
                    <span className="text-xs font-mono text-emerald-200/50 line-through">
                      {formatRupiah(originalTotal)}
                    </span>
                  )}
                </div>

                {discountSaved > 0 && (
                  <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/30 text-rose-200 text-[11px] font-semibold">
                    <Tag className="w-3 h-3" />
                    <span>Hemat {formatRupiah(discountSaved)}</span>
                  </div>
                )}

                {/* Concise Payment Breakdown */}
                <div className="mt-5 pt-4 border-t border-white/15 space-y-2.5 text-xs sm:text-sm">
                  <div className="flex items-center justify-between bg-white/10 px-3 py-2.5 rounded-xl">
                    <span className="text-emerald-100 font-medium">
                      {paymentType === 'dp_50' ? 'Bayar DP 50%' : 'Bayar Lunas'}
                    </span>
                    <span className="font-bold text-[#6EE7B7] tabular-nums">
                      {formatRupiah(payNow)}
                    </span>
                  </div>

                  {paymentType === 'dp_50' && (
                    <div className="flex items-center justify-between px-1 text-emerald-100/75">
                      <span>Sisa di lapangan</span>
                      <span className="font-semibold text-white tabular-nums">
                        {formatRupiah(remaining)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleBookingClick(selectedTier)}
                disabled={isMaintenance}
                className="group w-full mt-5 py-3.5 px-5 rounded-full bg-white hover:bg-emerald-50 text-[#0B332C] font-sans font-bold text-sm shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span>Pesan Sekarang</span>
                <ArrowRight className="w-4 h-4 text-[#0F7D55] group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}

export default PricingCalculator;
