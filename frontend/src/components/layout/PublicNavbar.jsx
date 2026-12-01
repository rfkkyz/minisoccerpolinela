import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { 
  Menu, X, ChevronDown, ChevronRight, 
  MapPin, Phone, Layers, CheckCircle2, User, LogOut, LayoutDashboard,
  Calendar, Clock, ShieldCheck, Sparkles, Newspaper, Info, Tag, Search
} from 'lucide-react';

const navButtonVariants = {
  initial: {
    gap: 0,
    paddingLeft: ".6rem",
    paddingRight: ".6rem",
  },
  animate: (isExpanded) => ({
    gap: isExpanded ? ".4rem" : 0,
    paddingLeft: isExpanded ? ".85rem" : ".6rem",
    paddingRight: isExpanded ? ".85rem" : ".6rem",
  }),
};

const navSpanVariants = {
  initial: { width: 0, opacity: 0 },
  animate: { width: "auto", opacity: 1 },
  exit: { width: 0, opacity: 0 },
};

const navTransition = { delay: 0.05, type: "spring", bounce: 0.25, duration: 0.45 };

export function PublicNavbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  // Scroll state
  const [scrolled, setScrolled] = useState(false);

  // Active section via scroll-spy
  const [activeSection, setActiveSection] = useState('');

  // Dropdowns state: 'tentang' | 'tarif' | 'jadwal' | 'berita' | 'booking' | 'user' | null
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [hoveredTab, setHoveredTab] = useState(null);
  const hoverTimeoutRef = useRef(null);
  const navRef = useRef(null);

  // Mobile menu state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileAccordion, setMobileAccordion] = useState(null);

  const toggleMobileMenu = () => {
    setMobileMenuOpen(!mobileMenuOpen);
  };

  // Fields state for Tarif dropdown
  const [fields, setFields] = useState([]);
  const [fieldsLoading, setFieldsLoading] = useState(true);
  const hasMultipleFields = Array.isArray(fields) && fields.length > 1;

  // 1. Fetch fields for the Tarif dropdown on mount
  useEffect(() => {
    let isMounted = true;
    setFieldsLoading(true);
    apiClient.public.fields()
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res.data) 
          ? res.data 
          : Array.isArray(res.data?.fields) 
            ? res.data.fields 
            : [];
        setFields(list);
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setFieldsLoading(false);
      });
    return () => { isMounted = false; };
  }, []);

  // 2. Scroll listener
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 8);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // 3. Scroll-spy
  useEffect(() => {
    if (location.pathname !== '/') {
      setActiveSection('');
      return;
    }

    const sectionIds = ['tentang', 'tarif', 'jadwal', 'berita'];
    const observers = [];

    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              setActiveSection(id);
            }
          });
        },
        { rootMargin: '-20% 0px -70% 0px' }
      );

      observer.observe(el);
      observers.push(observer);
    });

    return () => observers.forEach((obs) => obs.disconnect());
  }, [location.pathname]);

  // Close dropdowns on route change
  useEffect(() => {
    setActiveDropdown(null);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Navigation click handler
  const handleNavClick = (target, e) => {
    if (e) e.preventDefault();
    setActiveDropdown(null);
    setMobileMenuOpen(false);

    if (target.startsWith('#')) {
      const targetId = target.slice(1);
      if (location.pathname !== '/') {
        navigate('/' + target);
      } else {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }
    } else {
      navigate(target);
    }
  };

  // Hover-intent for dropdowns
  const handleMouseEnter = (name) => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setActiveDropdown(name);
    }, 60);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setActiveDropdown(null);
    }, 100);
  };

  const isItemActive = (id, path) => {
    if (path) return location.pathname === path;
    if (location.pathname === '/' && activeSection === id) return true;
    return false;
  };

  const bookingTargetUrl = user ? '/dashboard/booking' : '/booking';

  return (
    <>
      {/* Skip to Content */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[200] focus:px-4 focus:py-2 focus:bg-[#0E2A20] focus:text-white focus:rounded-md focus:text-xs"
      >
        Lewati ke konten
      </a>

      {/* Main Navbar Bar with Liquid Glass */}
      <header
        ref={navRef}
        className={`sticky top-0 z-[100] w-full transition-all duration-300 ease-out select-none ${
          scrolled
            ? 'h-[64px] bg-white/80 backdrop-blur-2xl border-b border-white/60 shadow-[0_8px_32px_rgba(14,42,32,0.06)]'
            : 'h-[66px] lg:h-[70px] bg-white/70 backdrop-blur-xl border-b border-white/50 shadow-xs'
        }`}
      >
        <div className="max-w-[1440px] h-full mx-auto px-5 sm:px-8 flex items-center justify-between">
          
          {/* ======================================================== */}
          {/* LEFT GROUP: LOGO + ADJACENT NAVIGATION LINKS (Mistral)   */}
          {/* ======================================================== */}
          <div className="flex items-center gap-5 lg:gap-7">
            
            {/* Logo */}
            <Link
              to="/"
              onClick={(e) => {
                if (location.pathname === '/') {
                  e.preventDefault();
                  handleNavClick('#beranda');
                }
              }}
              aria-label="Polisoccer Beranda"
              className="inline-flex items-center gap-2.5 group cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#12A150] rounded-lg"
            >
              <div className="w-8 h-8 rounded-lg bg-white p-1 border border-white/80 shadow-2xs flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-200">
                <img src="/logo-polinela.png" alt="Logo Polinela" className="w-full h-full object-contain" />
              </div>
              <span className="font-extrabold text-[20px] lg:text-[22px] tracking-tight uppercase leading-none font-sans flex items-center">
                <span className="text-[#0E2A20]">POLI</span>
                <span className="text-[#12A150]">SOCCER</span>
              </span>
            </Link>

            {/* Liquid Glass Expandable Navigation Tabs */}
            <nav
              aria-label="Navigasi Utama"
              className="hidden md:flex items-center gap-0.5 p-1 rounded-full bg-white/60 backdrop-blur-xl border border-white/80 shadow-[0_4px_20px_rgba(14,42,32,0.05),inset_0_1px_1px_rgba(255,255,255,0.9)] ring-1 ring-black/[0.04]"
            >
              {/* 1. TENTANG (with chevron) */}
              {(() => {
                const isSelected = isItemActive('tentang') || activeDropdown === 'tentang';
                const isExpanded = isSelected || hoveredTab === 'tentang';
                return (
                  <div
                    className="relative"
                    onMouseEnter={() => {
                      setHoveredTab('tentang');
                      handleMouseEnter('tentang');
                    }}
                    onMouseLeave={() => {
                      setHoveredTab(null);
                      handleMouseLeave();
                    }}
                  >
                    <motion.button
                      type="button"
                      variants={navButtonVariants}
                      initial={false}
                      animate="animate"
                      custom={isExpanded}
                      transition={navTransition}
                      onClick={() => setActiveDropdown(activeDropdown === 'tentang' ? null : 'tentang')}
                      className={`h-8 sm:h-9 rounded-full font-sans text-xs sm:text-[13px] inline-flex items-center transition-all duration-200 cursor-pointer select-none ${
                        isSelected
                          ? 'bg-emerald-500/15 text-[#0A803E] font-bold shadow-xs border border-emerald-500/20'
                          : 'text-slate-600 hover:text-[#0E2A20] hover:bg-black/[0.04]'
                      }`}
                    >
                      <Info size={16} className="shrink-0" />
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.span
                            variants={navSpanVariants}
                            initial="initial"
                            animate="animate"
                            exit="exit"
                            transition={navTransition}
                            className="overflow-hidden whitespace-nowrap inline-flex items-center gap-1"
                          >
                            <span>Tentang</span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                activeDropdown === 'tentang' ? 'rotate-180 text-[#12A150]' : 'text-slate-400'
                              }`}
                            />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.button>

                    {/* Dropdown Panel "Tentang" with Liquid Glass */}
                    <AnimatePresence>
                      {activeDropdown === 'tentang' && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          transition={{ duration: 0.15 }}
                          className="absolute top-[calc(100%+8px)] left-0 w-[340px] bg-white/90 backdrop-blur-2xl rounded-2xl p-2 border border-white/80 shadow-[0_20px_50px_rgba(14,42,32,0.12)] z-50 space-y-1"
                        >
                          <button
                            type="button"
                            onClick={(e) => handleNavClick('#tentang', e)}
                            className="w-full text-left p-2.5 rounded-xl flex items-center gap-3 transition-colors hover:bg-[#F0F8F3] group cursor-pointer"
                          >
                            <div className="w-9 h-9 rounded-lg bg-[#E1ECE6] flex items-center justify-center text-[#0E2A20] group-hover:bg-[#12A150] group-hover:text-white transition-colors shrink-0">
                              <Layers className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-[14px] font-semibold text-[#0E2A20] leading-tight">Cara Kerja</div>
                              <div className="text-[12px] text-slate-500 truncate">Alur reservasi online bebas bentrok</div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#12A150] opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>

                          <a
                            href="https://wa.me/628117200000?text=Halo%20Admin%20Polisoccer%2C%20saya%20ingin%20bertanya%20tentang%20reservasi%20lapangan"
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setActiveDropdown(null)}
                            className="w-full text-left p-2.5 rounded-xl flex items-center gap-3 transition-colors hover:bg-[#F0F8F3] group cursor-pointer"
                          >
                            <div className="w-9 h-9 rounded-lg bg-[#E1ECE6] flex items-center justify-center text-[#0E2A20] group-hover:bg-[#12A150] group-hover:text-white transition-colors shrink-0">
                              <Phone className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-[14px] font-semibold text-[#0E2A20] leading-tight">Kontak Admin</div>
                              <div className="text-[12px] text-slate-500 truncate">Layanan WhatsApp BPU Polinela</div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#12A150] opacity-0 group-hover:opacity-100 transition-opacity" />
                          </a>

                          <button
                            type="button"
                            onClick={(e) => handleNavClick('#tentang', e)}
                            className="w-full text-left p-2.5 rounded-xl flex items-center gap-3 transition-colors hover:bg-[#F0F8F3] group cursor-pointer"
                          >
                            <div className="w-9 h-9 rounded-lg bg-[#E1ECE6] flex items-center justify-center text-[#0E2A20] group-hover:bg-[#12A150] group-hover:text-white transition-colors shrink-0">
                              <MapPin className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-[14px] font-semibold text-[#0E2A20] leading-tight">Lokasi Lapangan</div>
                              <div className="text-[12px] text-slate-500 truncate">Kampus Politeknik Negeri Lampung</div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#12A150] opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })()}

              {/* 2. TARIF (Dropdown if > 1 lapangan, direct link if only 1) */}
              {(() => {
                const isSelected = isItemActive('tarif') || activeDropdown === 'tarif';
                const isExpanded = isSelected || hoveredTab === 'tarif';

                if (hasMultipleFields) {
                  return (
                    <div
                      className="relative"
                      onMouseEnter={() => {
                        setHoveredTab('tarif');
                        handleMouseEnter('tarif');
                      }}
                      onMouseLeave={() => {
                        setHoveredTab(null);
                        handleMouseLeave();
                      }}
                    >
                      <motion.button
                        type="button"
                        variants={navButtonVariants}
                        initial={false}
                        animate="animate"
                        custom={isExpanded}
                        transition={navTransition}
                        onClick={() => setActiveDropdown(activeDropdown === 'tarif' ? null : 'tarif')}
                        className={`h-8 sm:h-9 rounded-full font-sans text-xs sm:text-[13px] inline-flex items-center transition-all duration-200 cursor-pointer select-none ${
                          isSelected
                            ? 'bg-emerald-500/15 text-[#0A803E] font-bold shadow-xs border border-emerald-500/20'
                            : 'text-slate-600 hover:text-[#0E2A20] hover:bg-black/[0.04]'
                        }`}
                      >
                        <Tag size={16} className="shrink-0" />
                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <motion.span
                              variants={navSpanVariants}
                              initial="initial"
                              animate="animate"
                              exit="exit"
                              transition={navTransition}
                              className="overflow-hidden whitespace-nowrap inline-flex items-center gap-1"
                            >
                              <span>Tarif</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                  activeDropdown === 'tarif' ? 'rotate-180 text-[#12A150]' : 'text-slate-400'
                                }`}
                              />
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </motion.button>

                      {/* Dropdown Panel "Tarif" with Liquid Glass */}
                      <AnimatePresence>
                        {activeDropdown === 'tarif' && (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 6 }}
                            transition={{ duration: 0.15 }}
                            className="absolute top-[calc(100%+8px)] left-0 w-[340px] bg-white/90 backdrop-blur-2xl rounded-2xl p-2 border border-white/80 shadow-[0_20px_50px_rgba(14,42,32,0.12)] z-50 space-y-1"
                          >
                            {fieldsLoading ? (
                              <div className="p-3 space-y-2">
                                <div className="h-10 bg-slate-50 rounded-lg animate-pulse" />
                              </div>
                            ) : (
                              fields.slice(0, 3).map((f) => {
                                const lowestPrice = Math.min(
                                  Number(f.price_mahasiswa || f.prices?.mahasiswa || 100000),
                                  Number(f.price_karyawan || f.prices?.karyawan || 120000),
                                  Number(f.price_umum || f.prices?.umum || 150000)
                                );
                                return (
                                  <button
                                    key={f.id}
                                    type="button"
                                    onClick={(e) => handleNavClick('#tarif', e)}
                                    className="w-full text-left p-2.5 rounded-xl flex items-center gap-3 transition-colors hover:bg-[#F0F8F3] group cursor-pointer"
                                  >
                                    <div className="w-9 h-9 rounded-lg bg-[#E1ECE6] flex items-center justify-center text-[#0E2A20] group-hover:bg-[#12A150] group-hover:text-white transition-colors shrink-0">
                                      <CheckCircle2 className="w-4 h-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="text-[14px] font-semibold text-[#0E2A20] leading-tight truncate">
                                        {f.name || f.nama}
                                      </div>
                                      <div className="text-[12px] text-slate-500 truncate">
                                        Mulai Rp{lowestPrice.toLocaleString('id-ID')} / jam
                                      </div>
                                    </div>
                                    <ChevronRight className="w-4 h-4 text-[#12A150] opacity-0 group-hover:opacity-100 transition-opacity" />
                                  </button>
                                );
                              })
                            )}

                            <div className="pt-2 border-t border-slate-100 px-2 pb-1">
                              <button
                                type="button"
                                onClick={(e) => handleNavClick('#tarif', e)}
                                className="w-full text-left text-[12px] font-bold text-[#12A150] hover:text-[#0E2A20] flex items-center justify-between cursor-pointer py-1"
                              >
                                <span>Lihat Kalkulator Tarif Lengkap</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                }

                // If only 1 field: clean direct link with Expandable animation
                return (
                  <motion.button
                    key="tarif-direct"
                    type="button"
                    variants={navButtonVariants}
                    initial={false}
                    animate="animate"
                    custom={isExpanded}
                    transition={navTransition}
                    onMouseEnter={() => setHoveredTab('tarif')}
                    onMouseLeave={() => setHoveredTab(null)}
                    onClick={(e) => handleNavClick('#tarif', e)}
                    className={`h-8 sm:h-9 rounded-full font-sans text-xs sm:text-[13px] inline-flex items-center transition-all duration-200 cursor-pointer select-none ${
                      isSelected
                        ? 'bg-emerald-500/15 text-[#0A803E] font-bold shadow-xs border border-emerald-500/20'
                        : 'text-slate-600 hover:text-[#0E2A20] hover:bg-black/[0.04]'
                    }`}
                  >
                    <Tag size={16} className="shrink-0" />
                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.span
                          variants={navSpanVariants}
                          initial="initial"
                          animate="animate"
                          exit="exit"
                          transition={navTransition}
                          className="overflow-hidden whitespace-nowrap"
                        >
                          Tarif
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                );
              })()}

              {/* 3. JADWAL (Dropdown if > 1 lapangan, direct link if only 1) */}
              {(() => {
                const isSelected = isItemActive('jadwal') || activeDropdown === 'jadwal';
                const isExpanded = isSelected || hoveredTab === 'jadwal';

                if (hasMultipleFields) {
                  return (
                    <div
                      className="relative"
                      onMouseEnter={() => {
                        setHoveredTab('jadwal');
                        handleMouseEnter('jadwal');
                      }}
                      onMouseLeave={() => {
                        setHoveredTab(null);
                        handleMouseLeave();
                      }}
                    >
                      <motion.button
                        type="button"
                        variants={navButtonVariants}
                        initial={false}
                        animate="animate"
                        custom={isExpanded}
                        transition={navTransition}
                        onClick={(e) => handleNavClick('#jadwal', e)}
                        className={`h-8 sm:h-9 rounded-full font-sans text-xs sm:text-[13px] inline-flex items-center transition-all duration-200 cursor-pointer select-none ${
                          isSelected
                            ? 'bg-emerald-500/15 text-[#0A803E] font-bold shadow-xs border border-emerald-500/20'
                            : 'text-slate-600 hover:text-[#0E2A20] hover:bg-black/[0.04]'
                        }`}
                      >
                        <Calendar size={16} className="shrink-0" />
                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <motion.span
                              variants={navSpanVariants}
                              initial="initial"
                              animate="animate"
                              exit="exit"
                              transition={navTransition}
                              className="overflow-hidden whitespace-nowrap inline-flex items-center gap-1"
                            >
                              <span>Jadwal</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                  activeDropdown === 'jadwal' ? 'rotate-180 text-[#12A150]' : 'text-slate-400'
                                }`}
                              />
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </motion.button>

                      {/* Dropdown Panel "Jadwal" with Liquid Glass */}
                      <AnimatePresence>
                        {activeDropdown === 'jadwal' && (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 6 }}
                            transition={{ duration: 0.15 }}
                            className="absolute top-[calc(100%+8px)] left-0 w-[300px] bg-white/90 backdrop-blur-2xl rounded-2xl p-2 border border-white/80 shadow-[0_20px_50px_rgba(14,42,32,0.12)] z-50 space-y-1"
                          >
                            {fields.slice(0, 3).map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={(e) => handleNavClick('#jadwal', e)}
                                className="w-full text-left p-2.5 rounded-xl flex items-center gap-3 transition-colors hover:bg-[#F0F8F3] group cursor-pointer"
                              >
                                <div className="w-9 h-9 rounded-lg bg-[#E1ECE6] flex items-center justify-center text-[#0E2A20] group-hover:bg-[#12A150] group-hover:text-white transition-colors shrink-0">
                                  <Calendar className="w-4 h-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="text-[14px] font-semibold text-[#0E2A20] leading-tight truncate">
                                    {f.name || f.nama}
                                  </div>
                                  <div className="text-[12px] text-slate-500 truncate">
                                    Cek slot ketersediaan per jam
                                  </div>
                                </div>
                                <ChevronRight className="w-4 h-4 text-[#12A150] opacity-0 group-hover:opacity-100 transition-opacity" />
                              </button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                }

                // If only 1 field: clean direct link with Expandable animation
                return (
                  <motion.button
                    key="jadwal-direct"
                    type="button"
                    variants={navButtonVariants}
                    initial={false}
                    animate="animate"
                    custom={isExpanded}
                    transition={navTransition}
                    onMouseEnter={() => setHoveredTab('jadwal')}
                    onMouseLeave={() => setHoveredTab(null)}
                    onClick={(e) => handleNavClick('#jadwal', e)}
                    className={`h-8 sm:h-9 rounded-full font-sans text-xs sm:text-[13px] inline-flex items-center transition-all duration-200 cursor-pointer select-none ${
                      isSelected
                        ? 'bg-emerald-500/15 text-[#0A803E] font-bold shadow-xs border border-emerald-500/20'
                        : 'text-slate-600 hover:text-[#0E2A20] hover:bg-black/[0.04]'
                    }`}
                  >
                    <Calendar size={16} className="shrink-0" />
                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.span
                          variants={navSpanVariants}
                          initial="initial"
                          animate="animate"
                          exit="exit"
                          transition={navTransition}
                          className="overflow-hidden whitespace-nowrap"
                        >
                          Jadwal
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                );
              })()}

              {/* 4. BERITA (Direct link with Expandable animation) */}
              {(() => {
                const isSelected = isItemActive('berita') || activeDropdown === 'berita';
                const isExpanded = isSelected || hoveredTab === 'berita';
                return (
                  <motion.button
                    type="button"
                    variants={navButtonVariants}
                    initial={false}
                    animate="animate"
                    custom={isExpanded}
                    transition={navTransition}
                    onMouseEnter={() => setHoveredTab('berita')}
                    onMouseLeave={() => setHoveredTab(null)}
                    onClick={(e) => handleNavClick('#berita', e)}
                    className={`h-8 sm:h-9 rounded-full font-sans text-xs sm:text-[13px] inline-flex items-center transition-all duration-200 cursor-pointer select-none ${
                      isSelected
                        ? 'bg-emerald-500/15 text-[#0A803E] font-bold shadow-xs border border-emerald-500/20'
                        : 'text-slate-600 hover:text-[#0E2A20] hover:bg-black/[0.04]'
                    }`}
                  >
                    <Newspaper size={16} className="shrink-0" />
                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.span
                          variants={navSpanVariants}
                          initial="initial"
                          animate="animate"
                          exit="exit"
                          transition={navTransition}
                          className="overflow-hidden whitespace-nowrap"
                        >
                          Berita
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                );
              })()}

              {/* Separator */}
              <div className="mx-1 h-[18px] w-[1px] bg-slate-300/60" aria-hidden="true" />

              {/* 5. CEK STATUS (Direct link with Expandable animation) */}
              {(() => {
                const isSelected = isItemActive('', '/cek-status');
                const isExpanded = isSelected || hoveredTab === 'status';
                return (
                  <Link
                    to="/cek-status"
                    onMouseEnter={() => setHoveredTab('status')}
                    onMouseLeave={() => setHoveredTab(null)}
                    className="inline-block"
                  >
                    <motion.div
                      variants={navButtonVariants}
                      initial={false}
                      animate="animate"
                      custom={isExpanded}
                      transition={navTransition}
                      className={`h-8 sm:h-9 rounded-full font-sans text-xs sm:text-[13px] inline-flex items-center transition-all duration-200 cursor-pointer select-none ${
                        isSelected
                          ? 'bg-emerald-500/15 text-[#0A803E] font-bold shadow-xs border border-emerald-500/20'
                          : 'text-slate-600 hover:text-[#0E2A20] hover:bg-black/[0.04]'
                      }`}
                    >
                      <Search size={15} className="shrink-0" />
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.span
                            variants={navSpanVariants}
                            initial="initial"
                            animate="animate"
                            exit="exit"
                            transition={navTransition}
                            className="overflow-hidden whitespace-nowrap"
                          >
                            Cek Status
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  </Link>
                );
              })()}
            </nav>

          </div>

          {/* ======================================================== */}
          {/* RIGHT GROUP: ACTION BUTTONS (Mistral: Button > & Button v) */}
          {/* ======================================================== */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            
            {!user ? (
              <>
                {/* Button 1: Masuk (Liquid Glass White Capsule) */}
                <Link
                  to="/login"
                  className="group hidden sm:inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-gradient-to-b from-white/95 via-white/85 to-[#EBF9F2]/80 hover:bg-white text-[#0E2A20] hover:text-[#0B7A3B] font-sans font-bold text-xs lg:text-[13px] border border-white/90 shadow-[0_4px_12px_rgba(14,42,32,0.05),inset_0_1.5px_2px_rgba(255,255,255,0.95)] hover:shadow-[0_6px_20px_rgba(18,161,80,0.16)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-xl transition-all duration-300 cursor-pointer"
                >
                  <span>Masuk</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#0B7A3B] group-hover:translate-x-0.5 transition-transform" />
                </Link>

                {/* Button 2: Booking Sekarang (Emerald Liquid Glass Capsule) */}
                <div
                  className="relative hidden sm:block"
                  onMouseEnter={() => handleMouseEnter('booking')}
                  onMouseLeave={handleMouseLeave}
                >
                  <button
                    type="button"
                    onClick={(e) => handleNavClick('#jadwal', e)}
                    className="group relative inline-flex items-center gap-2 h-9 px-4 lg:px-5 rounded-full bg-gradient-to-b from-[#18B85C]/95 via-[#12A150]/95 to-[#0A803E] text-white font-sans font-bold text-xs lg:text-[13px] border border-white/40 shadow-[0_4px_16px_rgba(18,161,80,0.32),inset_0_1.5px_2px_rgba(255,255,255,0.7)] hover:from-[#1FCA67] hover:to-[#0B9247] hover:shadow-[0_8px_24px_rgba(18,161,80,0.48)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-xl transition-all duration-300 cursor-pointer overflow-hidden"
                  >
                    <div className="pointer-events-none absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent rounded-t-full opacity-80" />
                    <span className="relative z-10">Booking Lapangan</span>
                    <ChevronDown
                      className={`relative z-10 w-3.5 h-3.5 text-white/90 transition-transform duration-200 ${
                        activeDropdown === 'booking' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {/* Booking Quick Dropdown */}
                  <AnimatePresence>
                    {activeDropdown === 'booking' && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 6 }}
                        transition={{ duration: 0.15 }}
                        className="absolute top-[calc(100%+6px)] right-0 w-[260px] bg-white rounded-2xl p-2 border border-[#DCE8E0] shadow-[0_20px_50px_rgba(14,42,32,0.12)] z-50 space-y-1"
                      >
                        <button
                          type="button"
                          onClick={(e) => handleNavClick('#jadwal', e)}
                          className="w-full text-left p-2.5 rounded-xl flex items-center gap-3 transition-colors hover:bg-[#F0F8F3] group cursor-pointer"
                        >
                          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-[#12A150] flex items-center justify-center shrink-0">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-[13px] font-semibold text-[#0E2A20]">Pesan Jadwal Sekarang</div>
                            <div className="text-[11px] text-slate-500">Reservasi resmi anti-bentrok</div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => handleNavClick('#tarif', e)}
                          className="w-full text-left p-2.5 rounded-xl flex items-center gap-3 transition-colors hover:bg-[#F0F8F3] group cursor-pointer"
                        >
                          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-[13px] font-semibold text-[#0E2A20]">Cek Tarif Kategori</div>
                            <div className="text-[11px] text-slate-500">Umum, Mhs & Karyawan</div>
                          </div>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </>
            ) : (
              <>
                {/* User is logged in: Dashboard Button (Liquid Glass White Capsule) */}
                <button
                  type="button"
                  onClick={() => {
                    if (user.role === 'superadmin') navigate('/superadmin');
                    else if (user.role === 'admin') navigate('/admin');
                    else navigate('/dashboard');
                  }}
                  className="group hidden sm:inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-gradient-to-b from-white/95 via-white/85 to-[#EBF9F2]/80 hover:bg-white text-[#0E2A20] hover:text-[#0B7A3B] font-sans font-bold text-xs lg:text-[13px] border border-white/90 shadow-[0_4px_12px_rgba(14,42,32,0.05),inset_0_1.5px_2px_rgba(255,255,255,0.95)] hover:shadow-[0_6px_20px_rgba(18,161,80,0.16)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-xl transition-all duration-300 cursor-pointer"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-[#12A150]" />
                  <span>Dashboard</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#0B7A3B] group-hover:translate-x-0.5 transition-transform" />
                </button>

                {/* User Dropdown Button (Emerald Liquid Glass Capsule) */}
                <div
                  className="relative hidden sm:block"
                  onMouseEnter={() => handleMouseEnter('user')}
                  onMouseLeave={handleMouseLeave}
                >
                  <button
                    type="button"
                    onClick={() => setActiveDropdown(activeDropdown === 'user' ? null : 'user')}
                    className="group relative h-9 px-3.5 rounded-full bg-gradient-to-b from-[#18B85C]/95 via-[#12A150]/95 to-[#0A803E] hover:from-[#1FCA67] hover:to-[#0B9247] text-white flex items-center gap-2 cursor-pointer border border-white/40 shadow-[0_4px_16px_rgba(18,161,80,0.32),inset_0_1.5px_2px_rgba(255,255,255,0.7)] hover:shadow-[0_8px_24px_rgba(18,161,80,0.48)] hover:-translate-y-0.5 active:translate-y-0 backdrop-blur-xl transition-all duration-300 overflow-hidden"
                  >
                    <div className="pointer-events-none absolute top-0 inset-x-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent rounded-t-full opacity-80" />
                    <div className="relative z-10 w-5 h-5 rounded-full bg-white/20 text-white flex items-center justify-center font-bold text-[10px] uppercase">
                      {(user.full_name || user.username || 'U').slice(0, 2)}
                    </div>
                    <span className="relative z-10 font-sans text-[13px] font-bold max-w-[90px] truncate">
                      {user.full_name?.split(' ')[0] || user.username}
                    </span>
                    <ChevronDown className="relative z-10 w-3.5 h-3.5 text-white/90" />
                  </button>

                  <AnimatePresence>
                    {activeDropdown === 'user' && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 6 }}
                        transition={{ duration: 0.15 }}
                        className="absolute top-[calc(100%+6px)] right-0 w-[190px] bg-white rounded-2xl p-2 border border-[#DCE8E0] shadow-[0_20px_50px_rgba(14,42,32,0.12)] z-50 space-y-1"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDropdown(null);
                            if (user.role === 'superadmin') navigate('/superadmin');
                            else if (user.role === 'admin') navigate('/admin');
                            else navigate('/dashboard');
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F0F8F3] text-[13px] font-medium text-[#0E2A20] flex items-center gap-2"
                        >
                          <LayoutDashboard className="w-4 h-4 text-[#12A150]" />
                          <span>Dashboard</span>
                        </button>
                        {user.role === 'admin' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveDropdown(null);
                              navigate('/admin/reservasi');
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F0F8F3] text-[13px] font-medium text-[#0E2A20] flex items-center gap-2"
                          >
                            <Calendar className="w-4 h-4 text-[#12A150]" />
                            <span>Kelola Reservasi</span>
                          </button>
                        ) : user.role === 'superadmin' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveDropdown(null);
                              navigate('/superadmin/lapangan');
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F0F8F3] text-[13px] font-medium text-[#0E2A20] flex items-center gap-2"
                          >
                            <Calendar className="w-4 h-4 text-[#12A150]" />
                            <span>Kelola Lapangan</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveDropdown(null);
                              navigate('/dashboard/booking');
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F0F8F3] text-[13px] font-medium text-[#0E2A20] flex items-center gap-2"
                          >
                            <Calendar className="w-4 h-4 text-[#12A150]" />
                            <span>Booking Baru</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDropdown(null);
                            if (user.role === 'superadmin') navigate('/superadmin');
                            else if (user.role === 'admin') navigate('/admin/profil');
                            else navigate('/dashboard/profil');
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F0F8F3] text-[13px] font-medium text-[#0E2A20] flex items-center gap-2"
                        >
                          <User className="w-4 h-4 text-[#12A150]" />
                          <span>Profil Saya</span>
                        </button>
                        <div className="border-t border-[#DCE8E0] my-1" />
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDropdown(null);
                            logout();
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-rose-50 text-[13px] font-medium text-rose-600 flex items-center gap-2"
                        >
                          <LogOut className="w-4 h-4 text-rose-600" />
                          <span>Keluar</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </>
            )}

            {/* Mobile Hamburger Button */}
            <button
              type="button"
              onClick={toggleMobileMenu}
              aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
              className="md:hidden w-10 h-10 rounded-lg flex items-center justify-center text-[#0E2A20] hover:bg-black/[0.04] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

        </div>
      </header>

      {/* ======================================================== */}
      {/* MOBILE MENU SHEET                                        */}
      {/* ======================================================== */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-x-0 top-[64px] z-50 bg-white border-b border-[#DCE8E0] shadow-xl p-5 md:hidden space-y-4 max-h-[calc(100vh-80px)] overflow-y-auto"
          >
            <div className="space-y-1">
              <button
                type="button"
                onClick={(e) => handleNavClick('#tentang', e)}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#0E2A20] hover:bg-[#F0F8F3]"
              >
                Tentang
              </button>
              <button
                type="button"
                onClick={(e) => handleNavClick('#tarif', e)}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#0E2A20] hover:bg-[#F0F8F3]"
              >
                Tarif Lapangan
              </button>
              <button
                type="button"
                onClick={(e) => handleNavClick('#jadwal', e)}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#0E2A20] hover:bg-[#F0F8F3]"
              >
                Jadwal Lapangan
              </button>
              <button
                type="button"
                onClick={(e) => handleNavClick('#berita', e)}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#0E2A20] hover:bg-[#F0F8F3]"
              >
                Berita & Kegiatan
              </button>
              <Link
                to="/cek-status"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-semibold text-[#0E2A20] hover:bg-[#F0F8F3]"
              >
                Cek Status Booking
              </Link>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              {!user ? (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full h-10 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0E2A20] font-sans font-semibold text-sm flex items-center justify-center gap-1.5"
                  >
                    <span>Masuk</span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={(e) => handleNavClick('#jadwal', e)}
                    className="w-full h-10 rounded-lg bg-[#0E2A20] hover:bg-[#12A150] text-white font-sans font-semibold text-sm flex items-center justify-center gap-2"
                  >
                    <span>Booking Lapangan</span>
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      if (user.role === 'superadmin') navigate('/superadmin');
                      else if (user.role === 'admin') navigate('/admin');
                      else navigate('/dashboard');
                    }}
                    className="w-full h-10 rounded-lg bg-[#0E2A20] text-white font-sans font-semibold text-sm flex items-center justify-center gap-2"
                  >
                    <span>Buka Dashboard</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logout();
                    }}
                    className="w-full h-10 rounded-lg bg-rose-50 text-rose-600 font-sans font-semibold text-sm flex items-center justify-center"
                  >
                    Keluar
                  </button>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default PublicNavbar;
