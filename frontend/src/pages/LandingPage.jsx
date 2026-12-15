import React from 'react';
import { PublicLayout } from '../components/layout/PublicLayout';
import { Hero } from '../components/Hero/Hero';
import { WeatherWidget } from '../components/WeatherWidget';
import { PricingCalculator } from '../components/Pricing/PricingCalculator';
import { NewsSection } from '../components/News/NewsSection';
import { CtaSection } from '../components/Cta/CtaSection';

export default function LandingPage() {
  const handleScrollToSection = (targetId, flowStep = null) => {
    if (flowStep) {
      window.dispatchEvent(new CustomEvent('polisoccer:booking-flow-step', { detail: { step: flowStep } }));
    }
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <PublicLayout>
      {/* 1. Unified Landing Panel: Hero + Strip + Solusi Carousels (#beranda & #tentang) */}
      <Hero
        onStartBuilding={() => handleScrollToSection('tarif', 1)}
        onReadDocs={() => handleScrollToSection('tarif', 1)}
      />

      {/* 1b. Widget Cuaca Lapangan Real-Time (Open-Meteo + DB Cache 30 Menit) */}
      <WeatherWidget />

      {/* 2. Unified Progressive Section: Tarif -> Tanggal & Jam -> Kalkulator Estimasi (#tarif & #jadwal) */}
      <PricingCalculator />

      {/* 3. Section Berita, Pengumuman & Galeri (#berita) */}
      <NewsSection />

      {/* 4. Section CTA */}
      <CtaSection />
    </PublicLayout>
  );
}
