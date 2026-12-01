import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  GraduationCap,
  Briefcase,
  Users,
  Sun,
  Moon,
  ArrowRight,
  Tag,
  Sparkles,
} from 'lucide-react';

const formatRp = (val) => Number(val || 0).toLocaleString('id-ID');
const formatShortRp = (val) => {
  const n = Number(val || 0);
  if (n >= 1000) return `${Math.round(n / 1000)}rb`;
  return String(n);
};

export function TarifShowcase({
  tiersData,
  selectedTier = 'umum',
  selectedSession = 'pagi_siang',
  onSelectItem,
  onBookClick,
  dayStartHour = 6,
  nightStartHour = 15,
  closeHour = 24,
  discountActive = false,
  discountPercent = 0,
  discountAmount = 0,
  discountLabel = '',
  userCategory = null,
  isMaintenance = false,
}) {
  const dayHourStr = `${String(dayStartHour).padStart(2, '0')}:00`;
  const nightHourStr = `${String(nightStartHour).padStart(2, '0')}:00`;
  const closeHourStr = `${String(closeHour).padStart(2, '0')}:00`;
  const isNight = selectedSession === 'sore_malam';

  const items = useMemo(() => {
    const umum = tiersData.umum;
    const kar = tiersData.karyawan;
    const mhs = tiersData.mahasiswa;

    return [
      {
        tier: 'umum',
        shortTitle: 'Umum',
        fullTitle: 'Tarif Umum',
        badge: 'Tanpa Berkas',
        desc: 'Untuk masyarakat umum dan komunitas olahraga tanpa verifikasi berkas.',
        dayPrice: umum.finalDay,
        originalDayPrice: umum.rawDay,
        nightPrice: umum.finalNight,
        originalNightPrice: umum.rawNight,
        icon: Users,
      },
      {
        tier: 'karyawan',
        shortTitle: 'Karyawan',
        fullTitle: 'Tarif Karyawan',
        badge: 'Civitas Polinela',
        desc: 'Tarif khusus dosen dan tenaga kependidikan Politeknik Negeri Lampung.',
        dayPrice: kar.finalDay,
        originalDayPrice: kar.rawDay,
        nightPrice: kar.finalNight,
        originalNightPrice: kar.rawNight,
        icon: Briefcase,
      },
      {
        tier: 'mahasiswa',
        shortTitle: 'Mahasiswa',
        fullTitle: 'Tarif Mahasiswa',
        badge: 'Paling Hemat',
        desc: 'Tarif paling hemat khusus mahasiswa aktif Politeknik Negeri Lampung.',
        dayPrice: mhs.finalDay,
        originalDayPrice: mhs.rawDay,
        nightPrice: mhs.finalNight,
        originalNightPrice: mhs.rawNight,
        icon: GraduationCap,
      },
    ];
  }, [tiersData]);

  const activeItem = items.find((i) => i.tier === selectedTier) || items[0];
  const ActiveIcon = activeItem.icon;
  const activePrice = isNight ? activeItem.nightPrice : activeItem.dayPrice;
  const activeOriginalPrice = isNight ? activeItem.originalNightPrice : activeItem.originalDayPrice;
  const hasDiscount = discountActive && Number(activePrice) < Number(activeOriginalPrice);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5 lg:gap-7 items-stretch mb-8 sm:mb-10 ${
        isMaintenance ? 'opacity-60 pointer-events-none' : ''
      }`}
    >
      {/* Left Column (Desktop: Vertical 3 Cards | Mobile: Compact 3-Column Horizontal Tabs) */}
      <div className="lg:col-span-4 grid grid-cols-3 lg:grid-cols-1 lg:content-center gap-2 sm:gap-3">
        {items.map((item) => {
          const isActive = item.tier === activeItem.tier;
          const ItemIcon = item.icon;
          const displayPrice = isNight ? item.nightPrice : item.dayPrice;
          const displayOrig = isNight ? item.originalNightPrice : item.originalDayPrice;
          const itemHasDiscount = discountActive && Number(displayPrice) < Number(displayOrig);

          return (
            <motion.button
              key={item.tier}
              type="button"
              onClick={() => onSelectItem && onSelectItem(item.tier, selectedSession)}
              whileHover={{ x: isActive ? 0 : 3 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className={`relative w-full rounded-[16px] lg:rounded-[20px] p-2.5 sm:p-3.5 lg:px-5 lg:py-4.5 transition-colors cursor-pointer flex flex-col lg:flex-row items-center lg:items-center text-center lg:text-left gap-1.5 lg:gap-4 overflow-hidden ${
                isActive
                  ? 'text-white shadow-[0_10px_24px_rgba(11,107,70,0.26)] border border-[#072E20]'
                  : 'bg-white text-[#0E2A20] border border-slate-200/80 hover:border-emerald-300/90 hover:shadow-[0_6px_18px_rgba(14,42,32,0.06)]'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="activeTarifCardBg"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  className="absolute inset-0 bg-gradient-to-r from-[#0F7D55] via-[#118C5E] to-[#0B6B46] z-0"
                />
              )}

              <div
                className={`relative z-10 w-8 h-8 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-200 ${
                  isActive
                    ? 'bg-white/15 text-white border border-white/15'
                    : 'bg-[#EAF8F1] text-[#0F7D55]'
                }`}
              >
                <ItemIcon className="w-4 h-4 sm:w-5 sm:h-5 stroke-[1.9]" />
              </div>

              <div className="relative z-10 min-w-0 lg:flex-1">
                <div className="flex items-center justify-center lg:justify-between gap-1.5">
                  <span
                    className={`font-sans font-bold text-xs sm:text-sm lg:text-base leading-tight ${
                      isActive ? 'text-white' : 'text-[#0E2A20]'
                    }`}
                  >
                    {item.shortTitle}
                  </span>
                  {userCategory === item.tier && (
                    <span
                      className={`hidden lg:inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      Akun Anda
                    </span>
                  )}
                </div>

                <div className="mt-0.5 flex items-center justify-center lg:justify-start gap-1.5 flex-wrap">
                  <span
                    className={`sm:hidden font-sans text-[11px] font-semibold tabular-nums ${
                      isActive ? 'text-emerald-100' : 'text-slate-500'
                    }`}
                  >
                    Rp {formatShortRp(displayPrice)}/jam
                  </span>
                  <span
                    className={`hidden sm:inline font-sans text-xs lg:text-[13px] font-semibold tabular-nums ${
                      isActive ? 'text-emerald-100' : 'text-slate-600'
                    }`}
                  >
                    Rp {formatRp(displayPrice)} / jam
                  </span>
                  {itemHasDiscount && (
                    <span
                      className={`hidden lg:inline text-[11px] line-through tabular-nums ${
                        isActive ? 'text-emerald-200/60' : 'text-slate-400'
                      }`}
                    >
                      {formatRp(displayOrig)}
                    </span>
                  )}
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Right Column: Dark Emerald Detail Showcase Card */}
      <div className="lg:col-span-8 relative rounded-[24px] sm:rounded-[28px] bg-gradient-to-br from-[#0F3D34] via-[#0C342C] to-[#082620] text-white p-5 sm:p-8 lg:p-10 overflow-hidden shadow-[0_20px_50px_rgba(8,38,32,0.22)] flex flex-col justify-between lg:min-h-[300px]">
        {/* Decorative Floating Background Orbs */}
        <motion.div
          aria-hidden="true"
          animate={{ scale: [1, 1.06, 1], opacity: [0.38, 0.48, 0.38] }}
          transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-14 -right-14 w-44 h-44 sm:w-64 sm:h-64 rounded-full bg-[#196D5D]"
        />
        <motion.div
          aria-hidden="true"
          animate={{ scale: [1, 1.08, 1], opacity: [0.32, 0.42, 0.32] }}
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
          className="pointer-events-none absolute -bottom-20 -left-10 w-48 h-48 sm:w-64 sm:h-64 rounded-full bg-[#155E50]"
        />

        {/* Faint Watermark Icon Bottom-Right */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`wm-${activeItem.tier}`}
            initial={{ opacity: 0, scale: 0.9, rotate: -6 }}
            animate={{ opacity: 0.07, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.94, rotate: 6 }}
            transition={{ duration: 0.3 }}
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-5 -right-3 text-emerald-200"
          >
            <ActiveIcon className="w-36 h-36 sm:w-48 sm:h-48 stroke-[1.25]" />
          </motion.div>
        </AnimatePresence>

        {/* Top Bar: Clean Icon + Single Badge + Compact Sesi Switcher */}
        <div className="relative z-10 flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#34D399] text-[#07261E] flex items-center justify-center shadow-[0_8px_20px_rgba(52,211,153,0.28)] shrink-0">
              <ActiveIcon className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2]" />
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/10 text-emerald-50 text-xs font-semibold backdrop-blur-sm">
              {userCategory === activeItem.tier ? (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-[#34D399]" />
                  <span>Akun Anda</span>
                </>
              ) : (
                <span>{activeItem.badge}</span>
              )}
            </span>

            {hasDiscount && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white text-[11px] font-bold shadow-sm">
                <Tag className="w-3 h-3" />
                <span>
                  {discountPercent > 0
                    ? `-${discountPercent}%`
                    : `-${formatShortRp(discountAmount)}`}
                </span>
              </span>
            )}
          </div>

          {/* Sleek Compact Sesi Toggle */}
          <div className="inline-flex items-center p-1 rounded-full bg-black/25 border border-white/10 backdrop-blur-md">
            <button
              type="button"
              onClick={() => onSelectItem && onSelectItem(activeItem.tier, 'pagi_siang')}
              className={`relative px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                !isNight ? 'text-[#07261E]' : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              {!isNight && (
                <motion.span
                  layoutId="tarifSessionPill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-[#34D399]"
                />
              )}
              <Sun className="relative z-10 w-3.5 h-3.5" />
              <span className="relative z-10">Siang</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectItem && onSelectItem(activeItem.tier, 'sore_malam')}
              className={`relative px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                isNight ? 'text-[#07261E]' : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              {isNight && (
                <motion.span
                  layoutId="tarifSessionPill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-[#34D399]"
                />
              )}
              <Moon className="relative z-10 w-3.5 h-3.5" />
              <span className="relative z-10">Malam</span>
            </button>
          </div>
        </div>

        {/* Animated Detail Body */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeItem.tier}-${selectedSession}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex flex-col justify-between flex-1"
          >
            <div className="mt-5 sm:mt-6">
              <h3 className="font-sans font-extrabold text-2xl sm:text-3xl lg:text-4xl text-white tracking-tight">
                {activeItem.fullTitle}
              </h3>
              <p className="mt-2 text-[13px] sm:text-sm text-emerald-100/75 leading-relaxed max-w-lg">
                {activeItem.desc}
              </p>
            </div>

            {/* Bottom Divider + Price & White Pill CTA */}
            <div className="mt-6 pt-5 border-t border-white/15 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-emerald-200/75">
                  {isNight
                    ? `Sesi Sore–Malam (${nightHourStr}–${closeHourStr} WIB)`
                    : `Sesi Pagi–Siang (${dayHourStr}–${nightHourStr} WIB)`}
                  {hasDiscount && discountLabel ? ` · ${discountLabel}` : ''}
                </div>

                <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                  {hasDiscount && (
                    <span className="text-xs sm:text-sm font-mono text-emerald-200/50 line-through">
                      Rp {formatRp(activeOriginalPrice)}
                    </span>
                  )}
                  <div className="flex items-baseline gap-1">
                    <span className="text-sm sm:text-base font-bold text-emerald-100/90">Rp</span>
                    <span className="font-sans font-extrabold text-3xl sm:text-4xl lg:text-5xl text-white tabular-nums tracking-tight">
                      {formatRp(activePrice)}
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-emerald-200/75">
                      / jam
                    </span>
                  </div>
                </div>
              </div>

              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                disabled={isMaintenance}
                onClick={() => onBookClick && onBookClick(activeItem.tier, selectedSession)}
                className="group w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 sm:px-7 py-3.5 rounded-full bg-white hover:bg-emerald-50 text-[#0B332C] font-sans font-bold text-sm shadow-[0_10px_26px_rgba(0,0,0,0.22)] transition-colors cursor-pointer shrink-0"
              >
                <span>Pesan jadwal ini</span>
                <ArrowRight className="w-4 h-4 text-[#0F7D55] group-hover:translate-x-1 transition-transform duration-200" />
              </motion.button>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

export default TarifShowcase;
