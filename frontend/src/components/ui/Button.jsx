import React from 'react';
import { Loader2 } from 'lucide-react';

export function Button({
  children,
  variant = 'primary', // 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'dark'
  size = 'md',        // 'sm' | 'md' | 'lg'
  pill = false,
  block = false,
  className = '',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  onClick,
  ...props
}) {
  const baseStyles =
    'relative font-sans font-bold inline-flex items-center justify-center gap-2 transition-all duration-300 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12A150] focus-visible:ring-offset-2 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none disabled:active:scale-100 overflow-hidden';

  const sizeStyles = {
    sm: 'h-9 px-4 text-xs tracking-wide',
    md: 'h-11 px-6 text-sm tracking-wide',
    lg: 'h-[52px] px-8 text-base tracking-wide',
  };

  const radiusStyles = pill
    ? 'rounded-full'
    : size === 'sm'
    ? 'rounded-xl'
    : size === 'lg'
    ? 'rounded-2xl'
    : 'rounded-[14px]';

  const variantStyles = {
    // Primary: Emerald Liquid Glass with inner rim highlight and specular sheen
    primary:
      'bg-gradient-to-b from-[#18B85C]/95 via-[#12A150]/95 to-[#0A803E] text-white border border-white/40 shadow-[0_8px_25px_rgba(18,161,80,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.7),inset_0_-1.5px_1px_rgba(0,0,0,0.2)] hover:from-[#1FCA67] hover:to-[#0B9247] hover:shadow-[0_12px_32px_rgba(18,161,80,0.48),inset_0_1.5px_2.5px_rgba(255,255,255,0.9)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-xl',

    // Accent: Electric Mint Liquid Glass
    accent:
      'bg-gradient-to-b from-[#7CFFB2]/95 via-[#4ADE80]/95 to-[#12A150] text-[#062417] border border-white/60 shadow-[0_8px_25px_rgba(74,222,128,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.9),inset_0_-1px_1px_rgba(0,0,0,0.15)] hover:from-[#8EFEB9] hover:to-[#16B45B] hover:shadow-[0_12px_32px_rgba(74,222,128,0.5),inset_0_1.5px_2.5px_rgba(255,255,255,1)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-xl',

    // Secondary: Crystal Frosted Liquid Glass with pearlescent rim
    secondary:
      'bg-gradient-to-b from-white/95 via-white/85 to-[#EBF9F2]/80 text-[#071F15] border border-white/90 shadow-[0_6px_20px_rgba(14,42,32,0.06),inset_0_1.5px_2px_rgba(255,255,255,0.95),inset_0_-1px_1px_rgba(0,0,0,0.04)] hover:bg-white hover:text-[#0B7A3B] hover:border-emerald-300/80 hover:shadow-[0_10px_28px_rgba(18,161,80,0.18),inset_0_1.5px_2px_rgba(255,255,255,1)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-2xl',

    // Ghost: Subtle Liquid Glass Mist
    ghost:
      'bg-white/40 hover:bg-white/85 text-[#0E2A20] hover:text-[#0B7A3B] border border-transparent hover:border-white/80 hover:shadow-[0_4px_16px_rgba(14,42,32,0.06),inset_0_1px_1.5px_rgba(255,255,255,0.85)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-md',

    // Outline: Mint Glass Bordered
    outline:
      'bg-white/55 backdrop-blur-xl border border-[#12A150]/40 text-[#0B7A3B] shadow-[0_4px_16px_rgba(18,161,80,0.08),inset_0_1px_1.5px_rgba(255,255,255,0.9)] hover:bg-[#12A150]/10 hover:border-[#12A150] hover:text-[#085E2D] hover:shadow-[0_8px_24px_rgba(18,161,80,0.16)] hover:-translate-y-0.5 active:translate-y-0',

    // Danger: Ruby Liquid Glass
    danger:
      'bg-gradient-to-b from-rose-500/90 via-rose-600/95 to-red-700 text-white border border-white/35 shadow-[0_8px_24px_rgba(225,29,72,0.32),inset_0_1.5px_2px_rgba(255,255,255,0.65),inset_0_-1px_1px_rgba(0,0,0,0.2)] hover:from-rose-400 hover:to-red-600 hover:shadow-[0_12px_30px_rgba(225,29,72,0.45)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-xl',

    // Dark: Deep Obsidian Liquid Glass
    dark:
      'bg-gradient-to-b from-[#132A20]/95 via-[#0A1A14]/95 to-[#05100C] text-white border border-white/20 shadow-[0_8px_25px_rgba(0,0,0,0.35),inset_0_1.5px_2px_rgba(255,255,255,0.3),inset_0_-1px_1px_rgba(0,0,0,0.4)] hover:border-emerald-400/40 hover:shadow-[0_12px_32px_rgba(18,161,80,0.25)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-2xl',
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={`${baseStyles} ${sizeStyles[size] || sizeStyles.md} ${radiusStyles} ${
        variantStyles[variant] || variantStyles.primary
      } ${block ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {/* Specular curved liquid glass top reflection sheen */}
      <div className="pointer-events-none absolute top-0 inset-x-0 h-[45%] bg-gradient-to-b from-white/30 to-transparent rounded-t-inherit opacity-85" />

      <span className="relative z-10 inline-flex items-center gap-2">
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          icon && <span className="shrink-0">{icon}</span>
        )}
        <span>{children}</span>
        {!loading && iconRight && <span className="shrink-0">{iconRight}</span>}
      </span>
    </button>
  );
}

export default Button;
