import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { MintBackdrop } from '../ui/MintBackdrop';
import { ArrowRight, UserPlus, LogIn, Sparkles, CheckCircle2 } from 'lucide-react';

export function CtaSection() {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <section className="relative w-full overflow-hidden border-t border-[rgba(18,161,80,0.18)]">
      <MintBackdrop
        variant="landing"
        tone="b"
        beams="top"
        className="w-full py-12 sm:py-20 px-4 sm:px-6 lg:px-8 relative overflow-hidden"
      >
        {/* Subtle Ambient Radial Highlight in Center */}
        <div 
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[360px] rounded-full blur-[100px] opacity-60 z-0"
          style={{
            background: 'radial-gradient(circle, rgba(124, 255, 178, 0.50) 0%, rgba(18, 161, 80, 0.18) 55%, transparent 75%)'
          }}
        />

        <div className="relative z-10 max-w-3xl mx-auto text-center flex flex-col items-center">
          {/* Main Headline */}
          <h2 className="font-sans font-extrabold text-xl sm:text-3xl lg:text-4xl text-[#062319] tracking-tight leading-snug mb-2.5">
            Siap Main di <span className="text-[#12A150]">Mini Soccer Polinela?</span>
          </h2>

          {/* Concise description */}
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto mb-6">
            Pesan langsung tanpa akun untuk Umum, atau login pakai email kampus Polinela.
          </p>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3 w-full sm:w-auto">
            {user ? (
              <button
                onClick={() => {
                  if (user.role === 'superadmin') navigate('/superadmin');
                  else if (user.role === 'admin') navigate('/admin');
                  else navigate('/dashboard/booking');
                }}
                className="w-full sm:w-auto h-10 sm:h-11 px-7 rounded-full bg-gradient-to-b from-[#18B85C] to-[#0A803E] hover:from-[#1FCA67] hover:to-[#0B9247] text-white font-sans font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
              >
                <span>{user.role === 'user' ? 'Pesan Lapangan' : 'Buka Dashboard'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <>
                <button
                  onClick={() => navigate('/booking')}
                  className="w-full sm:w-auto h-10 sm:h-11 px-7 rounded-full bg-gradient-to-b from-[#18B85C] to-[#0A803E] hover:from-[#1FCA67] hover:to-[#0B9247] text-white font-sans font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <span>Booking Sekarang</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => navigate('/login')}
                  className="w-full sm:w-auto h-10 sm:h-11 px-7 rounded-full bg-white text-[#071F15] hover:text-[#0B7A3B] font-sans font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 border border-emerald-200 shadow-xs transition-all cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#12A150]" />
                  <span>Login Polinela</span>
                </button>
              </>
            )}
          </div>
        </div>
      </MintBackdrop>
    </section>
  );
}

export default CtaSection;
