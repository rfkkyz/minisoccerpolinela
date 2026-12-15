import React from 'react';
import { useCountUp } from '../../hooks/useCountUp';
import { TiltCard } from './tilt-card';

export function StatCard({
  title,
  value = 0,
  isCurrency = false,
  prefix = '',
  suffix = '',
  icon: Icon,
  subtitle,
  change,
  isPositive = true,
  variant = 'light', // 'light' | 'dark'
  className = ''
}) {
  const numericValue = typeof value === 'number' ? value : parseFloat(value) || 0;
  const animatedValue = useCountUp(numericValue, 600);

  const displayValue = isCurrency
    ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(animatedValue)
    : `${prefix}${animatedValue.toLocaleString('id-ID')}${suffix}`;

  const isDark = variant === 'dark';

  return (
    <TiltCard
      tiltLimit={10}
      scale={1.025}
      perspective={1000}
      effect="gravitate"
      spotlight={true}
      className={`rounded-[18px] sm:rounded-[24px] p-3.5 sm:p-6 transition-all duration-300 select-none relative overflow-hidden bg-white/75 backdrop-blur-2xl text-[var(--ink)] border border-white/80 shadow-[0_8px_32px_rgba(14,42,32,0.06),inset_0_1px_2px_rgba(255,255,255,0.85)] hover:border-emerald-300/80 hover:shadow-[0_16px_40px_rgba(18,161,80,0.14)] ${className}`}
    >
      {/* Sleek top liquid glass accent */}
      <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#12A150] to-[#0A803E] opacity-75 pointer-events-none" />

      <div className="flex items-center justify-between gap-2 sm:gap-4 mb-2 sm:mb-3 relative z-10">
        <span className="text-[10px] sm:text-xs font-sans font-bold uppercase tracking-wider text-slate-500 leading-tight break-words">
          {title}
        </span>
        {Icon && (
          <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 bg-emerald-50 text-[#12A150] border border-emerald-200/80 shadow-xs group-hover:scale-110 transition-transform">
            <Icon className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2]" />
          </div>
        )}
      </div>

      <div className="font-sans text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight relative z-10 text-[var(--ink)] break-words">
        {displayValue}
      </div>

      {(subtitle || change !== undefined) && (
        <div className="mt-1.5 sm:mt-2.5 flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs relative z-10 font-sans">
          {change !== undefined && (
            <span
              className={`font-sans font-bold px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] ${
                isPositive 
                  ? 'bg-emerald-50 text-[#0B7A3B] border border-emerald-200' 
                  : 'bg-rose-50 text-rose-600 border border-rose-200'
              }`}
            >
              {change}
            </span>
          )}
          {subtitle && (
            <span className="text-[10px] sm:text-xs text-slate-400 leading-snug break-words">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </TiltCard>
  );
}

export default StatCard;
