import React, { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TiltCard } from './tilt-card';
import { CheckCircle2, Check, Sparkles } from 'lucide-react';

/**
 * GlassCard
 * Interactive ultrared-style glass card with frosted backdrop blur,
 * gradient tint, subtle top-left radial shine, 3D glass top-right ornament,
 * bottom-left 28px glass glyph with green check, and full tactile press animation:
 * - Water-ripple wave originating from exact click/tap point
 * - Framer Motion spring compression (whileTap)
 * - Luminous glass sheen sweep
 * - Emerald active border glow
 * - Playful 3D ornament icon wiggle & checkmark pulse
 */
export function GlassCard({
  number,
  icon: Icon,
  label,
  title,
  body,
  footerLabel = 'SISTEM POLISOCCER',
  footerSub = 'Langkah 1 dari 4',
  ornamentIcon: OrnamentIcon,
  isActive = false,
  className = '',
  onClick,
  ...props
}) {
  const [ripples, setRipples] = useState([]);
  const [isPressed, setIsPressed] = useState(false);
  const cardRef = useRef(null);

  const handlePointerDown = useCallback((e) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const id = Date.now() + Math.random();

    setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
    setIsPressed(true);
    setTimeout(() => setIsPressed(false), 650);
  }, []);

  const handleClick = (e) => {
    if (onClick) {
      onClick(e);
    }
  };

  return (
    <TiltCard
      tiltLimit={8}
      scale={isActive ? 1.02 : 1}
      perspective={1000}
      effect="gravitate"
      spotlight={true}
      className={`w-full h-full rounded-[18px] sm:rounded-[28px] overflow-hidden ${className}`}
    >
      <motion.div
        ref={cardRef}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
        whileTap={{ scale: 0.98 }}
        className={`relative w-full h-full min-h-[164px] sm:min-h-[240px] p-3.5 sm:p-7 rounded-2xl sm:rounded-[24px] flex flex-col justify-between overflow-hidden select-none cursor-pointer transition-shadow duration-300 ${
          isPressed
            ? 'shadow-[0_0_0_2px_#12A150,0_20px_50px_rgba(18,161,80,0.25)]'
            : isActive
            ? 'shadow-[0_1px_0_rgba(255,255,255,0.8)_inset,0_18px_50px_rgba(14,42,32,0.12)]'
            : 'shadow-[0_1px_0_rgba(255,255,255,0.8)_inset,0_10px_30px_rgba(14,42,32,0.06)]'
        }`}
        style={{
          background: isPressed
            ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.98) 0%, rgba(215, 247, 227, 0.90) 50%, rgba(182, 236, 206, 0.75) 100%)'
            : 'linear-gradient(135deg, rgba(250, 254, 251, 0.94) 0%, rgba(227, 248, 235, 0.85) 50%, rgba(192, 239, 213, 0.60) 100%)',
          backdropFilter: 'blur(14px) saturate(130%)',
          WebkitBackdropFilter: 'blur(14px) saturate(130%)',
          border: isPressed ? '1px solid #12A150' : '1px solid rgba(255, 255, 255, 0.75)',
          ...props.style,
        }}
        {...props}
      >
      {/* 1. Subtle Glass Radial Sheen at Top-Left */}
      <div
        className="pointer-events-none absolute -top-12 -left-12 w-48 h-48 rounded-full opacity-40"
        style={{
          background: 'radial-gradient(circle, rgba(255, 255, 255, 0.95) 0%, transparent 70%)',
        }}
      />

      {/* 2. Water-Ripple Expanding from Click Coordinate */}
      <AnimatePresence>
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            initial={{ scale: 0, opacity: 0.65 }}
            animate={{ scale: 4.5, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute w-32 h-32 -translate-x-1/2 -translate-y-1/2 rounded-full z-20"
            style={{
              left: r.x,
              top: r.y,
              background:
                'radial-gradient(circle, rgba(18, 161, 80, 0.40) 0%, rgba(124, 255, 178, 0.20) 45%, transparent 75%)',
            }}
          />
        ))}
      </AnimatePresence>

      {/* 3. Diagonal Light Sheen Sweep on Click */}
      <AnimatePresence>
        {isPressed && (
          <motion.div
            initial={{ x: '-100%', opacity: 0.7 }}
            animate={{ x: '250%', opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-0 z-20 w-3/4 h-full -skew-x-12"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.85) 50%, rgba(124, 255, 178, 0.45) 75%, transparent 100%)',
            }}
          />
        )}
      </AnimatePresence>

      {/* 4. Top-Right 3D Glass Ornament */}
      <div className="absolute top-3.5 right-3.5 sm:top-6 sm:right-6 z-10">
        <motion.div
          animate={
            isPressed
              ? { rotate: [0, -12, 12, -6, 6, 0], scale: [1, 1.2, 1] }
              : { rotate: 0, scale: 1 }
          }
          transition={{ duration: 0.5, ease: 'easeInOut' }}
          className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-[14px] bg-gradient-to-br from-white/95 to-[#DDF7E8]/85 border border-white/90 shadow-xs flex items-center justify-center text-[#12A150] transition-colors duration-200"
        >
          {OrnamentIcon ? (
            <OrnamentIcon className="w-4 h-4 sm:w-5 sm:h-5 stroke-[1.8]" />
          ) : number ? (
            <span className="font-mono font-bold text-sm sm:text-lg text-[#0B7A3B]">
              {number}
            </span>
          ) : (
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 stroke-[1.8]" />
          )}
        </motion.div>
      </div>

      {/* 5. Card Header: Top-Left Chip / Icon & Label */}
      <div className="relative z-10 space-y-2.5 sm:space-y-3.5 pr-11 sm:pr-14">
        <div className="flex items-center gap-2 sm:gap-3">
          {number ? (
            <motion.div
              animate={isPressed ? { scale: [1, 1.15, 1] } : {}}
              transition={{ duration: 0.4 }}
              className={`w-8 h-8 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center font-mono font-bold text-xs sm:text-base shadow-xs shrink-0 transition-colors duration-200 ${
                isPressed
                  ? 'bg-[#12A150] text-white border-transparent'
                  : 'bg-[#E1F4E9] border border-[#12A150]/20 text-[#0B7A3B]'
              }`}
            >
              {number}
            </motion.div>
          ) : Icon ? (
            <motion.div
              animate={isPressed ? { scale: [1, 1.15, 1] } : {}}
              transition={{ duration: 0.4 }}
              className={`w-8 h-8 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shadow-xs shrink-0 transition-colors duration-200 ${
                isPressed
                  ? 'bg-[#12A150] text-white border-transparent'
                  : 'bg-[#E1F4E9] border border-[#12A150]/20 text-[#12A150]'
              }`}
            >
              <Icon className="w-4 h-4 sm:w-5 sm:h-5 stroke-[1.75]" />
            </motion.div>
          ) : null}

          {label && (
            <span className="font-mono text-[10px] sm:text-[11px] font-semibold text-[#5E7C6E] uppercase tracking-wider">
              {label}
            </span>
          )}
        </div>

        {/* Card Title */}
        <h4 className="font-sans font-bold text-sm sm:text-xl text-[#071F15] tracking-tight leading-snug">
          {title}
        </h4>

        {/* Card Body */}
        <p className="font-sans text-[11px] sm:text-sm text-[#2F4E3F] leading-relaxed line-clamp-3 font-normal">
          {body}
        </p>
      </div>

      {/* 6. Card Footer */}
      <div className="relative z-10 mt-3.5 sm:mt-5 pt-2.5 sm:pt-3.5 border-t border-[rgba(18,161,80,0.18)] flex items-center justify-between">
        <div>
          <div className="font-sans font-bold text-[10px] sm:text-[11px] uppercase tracking-[0.04em] text-[#071F15]">
            {footerLabel}
          </div>
          <div className="font-sans text-[10px] sm:text-xs text-[#5E7C6E]">
            {footerSub}
          </div>
        </div>

        <motion.div
          animate={isPressed ? { scale: [1, 1.35, 1], rotate: [0, 15, -15, 0] } : {}}
          transition={{ duration: 0.45 }}
          className="flex items-center text-[#12A150] shrink-0"
        >
          <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#12A150]" />
        </motion.div>
      </div>
    </motion.div>
    </TiltCard>
  );
}

export default GlassCard;
