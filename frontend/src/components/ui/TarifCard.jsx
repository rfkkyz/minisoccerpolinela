import React from 'react';
import { motion } from 'framer-motion';
import { TiltCard } from './tilt-card';
import {
  Users,
  GraduationCap,
  Briefcase,
  ArrowRight,
  CheckCircle2,
  FileCheck,
  BadgeCheck,
  Sparkles,
  Sun,
  Moon,
  Tag,
} from 'lucide-react';

const TIER_META = {
  umum: {
    tier: 'umum',
    name: 'Tarif Umum',
    title: 'Umum',
    subtitle: 'Masyarakat & Komunitas',
    desc: 'Untuk masyarakat umum dan komunitas olahraga tanpa verifikasi berkas kampus.',
    docChip: 'Tanpa Dokumen',
    docIcon: CheckCircle2,
    docBadgeClass: 'bg-white/80 text-slate-700 border-slate-200/80',
    icon: Users,
    accentGradient: 'from-slate-400 via-emerald-400 to-[#12A150]',
    ctaText: 'Pesan Tarif Umum',
  },
  mahasiswa: {
    tier: 'mahasiswa',
    name: 'Tarif Mahasiswa',
    title: 'Mahasiswa',
    subtitle: 'Mahasiswa Aktif Polinela',
    desc: 'Untuk mahasiswa aktif Politeknik Negeri Lampung dengan verifikasi KTM.',
    docChip: 'Wajib KTM Aktif',
    docIcon: FileCheck,
    docBadgeClass: 'bg-emerald-50/80 text-emerald-800 border-emerald-200/80',
    icon: GraduationCap,
    accentGradient: 'from-[#12A150] via-[#22C55E] to-[#0A803E]',
    ctaText: 'Pesan Tarif Mahasiswa',
  },
  karyawan: {
    tier: 'karyawan',
    name: 'Tarif Karyawan',
    title: 'Karyawan',
    subtitle: 'Dosen & Tenaga Kependidikan',
    desc: 'Untuk dosen dan karyawan/staf di lingkungan Politeknik Negeri Lampung.',
    docChip: 'Wajib ID Card / KTA',
    docIcon: BadgeCheck,
    docBadgeClass: 'bg-teal-50/80 text-teal-800 border-teal-200/80',
    icon: Briefcase,
    accentGradient: 'from-teal-500 via-emerald-500 to-[#0A803E]',
    ctaText: 'Pesan Tarif Karyawan',
  },
};

export function TarifCard({
  tier = 'umum',
  price = 150000,
  originalPrice = 150000,
  nightPrice = 200000,
  originalNightPrice = 200000,
  dayStartHour = 6,
  nightStartHour = 15,
  closeHour = 24,
  discountActive = false,
  discountPercent = 0,
  discountAmount = 0,
  discountLabel = '',
  isUserCategory = false,
  isMaintenance = false,
  onSelect,
  index = 0,
  className = '',
}) {
  const meta = TIER_META[tier] || TIER_META.umum;
  const Icon = meta.icon;
  const DocIcon = meta.docIcon;

  const hasDiscountDay = discountActive && Number(price) < Number(originalPrice);
  const hasDiscountNight = discountActive && Number(nightPrice) < Number(originalNightPrice);
  const dayHourStr = `${String(dayStartHour).padStart(2, '0')}:00`;
  const nightHourStr = `${String(nightStartHour).padStart(2, '0')}:00`;
  const closeHourStr = `${String(closeHour).padStart(2, '0')}:00`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 25 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45, delay: index * 0.1, ease: [0.22, 1, 0.36, 1] }}
      className={`h-full ${isMaintenance ? 'opacity-50 pointer-events-none' : ''} ${className}`}
    >
      <TiltCard
        tiltLimit={12}
        scale={1.025}
        perspective={1000}
        effect="gravitate"
        spotlight={true}
        className={`group relative h-full flex flex-col justify-between rounded-[20px] sm:rounded-[26px] p-4 sm:p-7 bg-white/65 backdrop-blur-2xl transition-all duration-300 ${
          isUserCategory
            ? 'border-2 border-[#12A150] shadow-[0_16px_48px_rgba(18,161,80,0.18),inset_0_1px_2px_rgba(255,255,255,0.95)] ring-4 ring-[#12A150]/15'
            : 'border border-white/80 shadow-[0_8px_32px_rgba(14,42,32,0.06),inset_0_1px_2px_rgba(255,255,255,0.85)] hover:border-emerald-300/80 hover:shadow-[0_20px_50px_rgba(18,161,80,0.14)]'
        }`}
      >
        {/* 1. Sleek Top Accent Liquid Glass Bar */}
        <div
          className={`absolute top-0 inset-x-0 h-1.5 rounded-t-[20px] sm:rounded-t-[26px] bg-gradient-to-r ${meta.accentGradient} opacity-90 transition-opacity duration-300 group-hover:opacity-100 shadow-xs`}
        />

        {/* 2. Top Zone: Icon + Document Requirement Pill */}
        <div>
          <div className="flex items-center justify-between gap-2.5 pt-1">
            <div className="flex items-center gap-2.5">
              {/* Liquid Glass Icon Box */}
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-[14px] sm:rounded-[18px] bg-gradient-to-br from-white/90 to-emerald-100/60 backdrop-blur-md border border-white/90 text-[#12A150] flex items-center justify-center shadow-xs group-hover:scale-110 group-hover:-rotate-3 group-hover:shadow-[0_8px_20px_rgba(18,161,80,0.2)] transition-all duration-300">
                <Icon className="w-4 h-4 sm:w-6 sm:h-6 stroke-[1.85]" />
              </div>

              {/* Title visible beside icon on mobile for ultra-compactness */}
              <div className="sm:hidden">
                <h3 className="font-sans font-bold text-base text-[var(--ink)] tracking-tight leading-none">
                  {meta.title}
                </h3>
              </div>
            </div>

            {/* Document Requirement Pill with Liquid Glass */}
            <span
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-sans font-semibold border ${meta.docBadgeClass} backdrop-blur-md shadow-2xs transition-colors shrink-0`}
            >
              <DocIcon className="w-3 sm:w-3.5 h-3 sm:h-3.5 shrink-0" />
              <span>{meta.docChip}</span>
            </span>
          </div>

          {/* 3. Tier Title & Description */}
          <div className="mt-3 sm:mt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="hidden sm:block font-sans font-bold text-xl sm:text-2xl text-[var(--ink)] tracking-tight">
                {meta.title}
              </h3>
              {hasDiscountDay || hasDiscountNight ? (
                <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-extrabold text-white bg-gradient-to-r from-rose-500 to-amber-500 px-2.5 py-0.5 rounded-full shadow-xs">
                  <Tag className="w-3 h-3" />
                  <span>
                    {discountPercent > 0
                      ? `DISKON ${discountPercent}%`
                      : `HEMAT Rp ${Number(discountAmount).toLocaleString('id-ID')}`}
                  </span>
                </span>
              ) : isUserCategory ? (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-[#0A803E] bg-emerald-100/70 border border-emerald-300/80 px-2 py-0.5 rounded-full">
                  <Sparkles className="w-3 h-3 text-[#12A150]" />
                  <span>Kategori Akun Anda</span>
                </span>
              ) : null}
            </div>
            <p className="text-[11px] sm:text-[13px] text-[var(--ink-2)] mt-0.5 sm:mt-1.5 leading-relaxed min-h-0 sm:min-h-[36px] line-clamp-2">
              {meta.desc}
            </p>
          </div>

          {/* 4. Dual Price Box: Pagi-Siang & Sore-Malam */}
          <div className="mt-3 sm:mt-5 space-y-2.5">
            {/* Pagi - Siang Box */}
            <div className="p-3 sm:p-3.5 rounded-xl sm:rounded-[18px] bg-gradient-to-br from-white/85 to-amber-50/40 backdrop-blur-md border border-amber-200/70 shadow-2xs">
              <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-sans font-bold uppercase tracking-wider text-amber-800 mb-1">
                <span className="flex items-center gap-1">
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span>Pagi – Siang</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500">{dayHourStr} – {nightHourStr}</span>
              </div>
              <div className="flex items-baseline gap-1.5 flex-wrap">
                {hasDiscountDay && (
                  <span className="text-xs font-mono text-slate-400 line-through">
                    Rp {Number(originalPrice).toLocaleString('id-ID')}
                  </span>
                )}
                <div className="flex items-baseline gap-1">
                  <span className="text-xs sm:text-sm font-bold text-[var(--ink-2)]">Rp</span>
                  <span className="font-sans font-extrabold text-xl sm:text-2xl text-[var(--ink)] tabular-nums tracking-tight">
                    {Number(price).toLocaleString('id-ID')}
                  </span>
                  <span className="text-[10px] sm:text-xs font-semibold text-[var(--ink-3)]">/ jam</span>
                </div>
              </div>
            </div>

            {/* Sore - Malam Box (Lebih Mahal) */}
            <div className="p-3 sm:p-3.5 rounded-xl sm:rounded-[18px] bg-gradient-to-br from-white/85 to-indigo-50/50 backdrop-blur-md border border-indigo-200/80 shadow-2xs">
              <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-sans font-bold uppercase tracking-wider text-indigo-900 mb-1">
                <span className="flex items-center gap-1">
                  <Moon className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Sore – Malam</span>
                </span>
                <span className="font-mono text-[10px] text-indigo-600 font-semibold">{nightHourStr} – {closeHourStr}</span>
              </div>
              <div className="flex items-baseline gap-1.5 flex-wrap">
                {hasDiscountNight && (
                  <span className="text-xs font-mono text-slate-400 line-through">
                    Rp {Number(originalNightPrice).toLocaleString('id-ID')}
                  </span>
                )}
                <div className="flex items-baseline gap-1">
                  <span className="text-xs sm:text-sm font-bold text-indigo-950">Rp</span>
                  <span className="font-sans font-extrabold text-xl sm:text-2xl text-indigo-950 tabular-nums tracking-tight">
                    {Number(nightPrice).toLocaleString('id-ID')}
                  </span>
                  <span className="text-[10px] sm:text-xs font-semibold text-slate-500">/ jam</span>
                </div>
              </div>
            </div>

            <div className="px-1 flex items-center justify-between text-[10px] sm:text-[11px] text-[#0B7A3B] font-semibold">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#12A150] animate-pulse" />
                <span>DP 50% mulai Rp {(Math.round(Number(price) * 0.5)).toLocaleString('id-ID')}</span>
              </span>
              {discountActive && discountLabel && (
                <span className="text-rose-600 font-bold truncate max-w-[140px]">{discountLabel}</span>
              )}
            </div>
          </div>
        </div>

        {/* 5. Action CTA Button */}
        <div className="pt-3 sm:pt-5 mt-3 sm:mt-5 border-t border-slate-200/50">
          <button
            type="button"
            onClick={() => onSelect && onSelect(tier)}
            disabled={isMaintenance}
            className="group/btn relative w-full h-11 sm:h-12 rounded-xl sm:rounded-2xl font-sans font-bold text-xs sm:text-sm tracking-wide transition-all duration-300 flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer bg-gradient-to-b from-white/95 via-white/85 to-[#EBF9F2]/80 hover:from-[#18B85C] hover:to-[#0A803E] text-[#071F15] hover:text-white border border-white/90 hover:border-white/50 shadow-[0_4px_16px_rgba(14,42,32,0.06),inset_0_1.5px_2px_rgba(255,255,255,0.95)] hover:shadow-[0_12px_32px_rgba(18,161,80,0.38),inset_0_1.5px_2px_rgba(255,255,255,0.7)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-xl overflow-hidden"
          >
            <div className="pointer-events-none absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/40 to-transparent rounded-t-xl sm:rounded-t-2xl opacity-80" />
            <span className="relative z-10">{meta.ctaText}</span>
            <ArrowRight className="relative z-10 w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#12A150] group-hover/btn:text-white group-hover/btn:translate-x-1 transition-all duration-200" />
          </button>
        </div>
      </TiltCard>
    </motion.div>
  );
}

export default TarifCard;
