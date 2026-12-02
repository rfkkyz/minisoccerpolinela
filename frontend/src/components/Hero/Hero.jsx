import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { MintBackdrop } from '../ui/MintBackdrop';
import { LogoMarquee } from './LogoMarquee';
import { GlassCarousel } from '../ui/GlassCarousel';
import { Button } from '../ui/Button';
import { content } from '../../data/content';
import {
  ArrowRight,
  Calendar,
  UserCheck,
  Lock,
  QrCode,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';

/**
 * LandingPanel (Unified Hero + Facilities Marquee + Solusi Carousels)
 * Single continuous mint grid backdrop spanning from the top hero zone
 * through the facilities strip down to the two full-bleed glass carousels.
 * Fully responsive, AA WCAG compliant, zero separate box wrappers.
 */
export function LandingPanel({ onStartBuilding, onReadDocs }) {
  const { badge, headline, subheading, ctaPrimary, ctaSecondary } = content.hero;
  const { steps } = content.about;

  // Prepare Step Carousel items (6 Langkah Lengkap: Cek -> Daftar -> Kunci -> Bayar QRIS -> WhatsApp -> Verifikasi WA)
  const stepIcons = [Calendar, UserCheck, Lock, QrCode, MessageCircle, ShieldCheck];
  const stepItems = useMemo(() => {
    return (steps || []).map((step, idx) => ({
      ...step,
      ornamentIcon: stepIcons[idx] || ShieldCheck,
    }));
  }, [steps]);

  return (
    <section
      id="beranda"
      className="landing-panel relative mx-2 sm:mx-3 mt-1.5 sm:mt-2 rounded-[20px] sm:rounded-[28px] overflow-hidden select-none border border-[rgba(255,255,255,0.75)] shadow-[0_1px_0_rgba(255,255,255,0.8)_inset,0_18px_50px_rgba(14,42,32,0.10)] scroll-mt-24 flex flex-col"
    >
      {/* 1. Single Continuous Mint Grid Backdrop for the ENTIRE Panel with field photo under grid */}
      <MintBackdrop
        variant="landing"
        tone="b"
        beams="top"
        photo="/images/hero-field.jpg"
        photoOpacity={0.35}
        className="absolute inset-0 z-0 pointer-events-none"
      />

      {/* 2. Hero Zone: Centered Modern Content */}
      <div className="hero-zone relative z-10 w-full min-h-[260px] sm:min-h-[clamp(320px,calc(100vh-280px),480px)] flex flex-col justify-center pt-5 sm:pt-12 pb-5 sm:pb-9">
        <div className="max-w-4xl mx-auto px-3.5 sm:px-6 text-center space-y-3 sm:space-y-5 my-auto">
          
          {/* Label Badge Chip */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-[#12A150]/30 text-[#0B7A3B] font-sans font-semibold text-[10px] sm:text-xs tracking-wide uppercase shadow-xs backdrop-blur-md"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#12A150] animate-pulse shrink-0" />
            <span>{badge}</span>
          </motion.div>

          {/* Main H1 Headline */}
          <h1 className="font-zen text-lg sm:text-3xl lg:text-[46px] leading-snug sm:leading-[1.18] tracking-normal break-words">
            <span className="text-[#071F15] block">
              {headline.part1}
            </span>
            <span className="text-[#0EA250] block mt-0.5 sm:mt-1.5">
              {headline.part2}
            </span>
          </h1>

          {/* Subtitle */}
          <motion.p
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="font-sans text-xs sm:text-sm lg:text-base text-[#264435] font-medium max-w-lg mx-auto leading-relaxed"
          >
            {subheading}
          </motion.p>

          {/* Action Buttons */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 pt-1"
          >
            <Button
              size="sm"
              variant="primary"
              pill
              onClick={onStartBuilding}
              className="px-5 sm:px-8 py-2.5 sm:py-3 text-xs sm:text-sm tracking-wide"
              iconRight={<ArrowRight className="w-3.5 h-3.5 text-white" />}
            >
              {ctaPrimary}
            </Button>

            <Button
              size="sm"
              variant="secondary"
              pill
              className="px-5 sm:px-8 py-2.5 sm:py-3 text-xs sm:text-sm tracking-wide"
              onClick={onReadDocs}
            >
              {ctaSecondary}
            </Button>
          </motion.div>

        </div>
      </div>

      {/* 3. Full-Bleed Facilities Marquee Strip */}
      <div className="relative z-10 w-full shrink-0">
        <LogoMarquee />
      </div>

      {/* 4. Solusi Zone (#tentang) directly on the same continuous mint backdrop */}
      <div id="tentang" className="solusi-zone relative z-10 w-full pt-6 sm:pt-12 pb-8 sm:pb-14 scroll-mt-24 space-y-4 sm:space-y-7">
        
        {/* Centered Solusi Header */}
        <div className="max-w-3xl mx-auto px-4 sm:px-8 text-center space-y-1.5 sm:space-y-2.5">
          <h2 className="font-sans text-lg sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#071F15] leading-snug">
            Alur Reservasi{' '}
            <span className="text-[#0EA250]">Mini Soccer Polinela</span>
          </h2>
          <p className="font-sans text-xs sm:text-sm text-[#2E4B3E] max-w-md mx-auto">
            Dari cek jadwal sampai scan QR di lapangan dalam 6 langkah singkat.
          </p>
        </div>

        {/* 4A. Carousel: Alur Reservasi Lapangan */}
        <div className="w-full">
          <GlassCarousel
            bare={true}
            items={stepItems}
            direction="forward"
            initialIndex={0}
            cardVariant="step"
            ariaLabel="Alur Reservasi Lapangan"
          />
        </div>

      </div>
    </section>
  );
}

export const Hero = LandingPanel;
export default LandingPanel;
