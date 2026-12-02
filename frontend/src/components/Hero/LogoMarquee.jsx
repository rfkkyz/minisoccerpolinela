import React from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export function LogoMarquee() {
  const reducedMotion = useReducedMotion();
  const label = 'MINI SOCCER POLITEKNIK NEGERI LAMPUNG';
  const displayItems = Array.from({ length: 8 }, () => label);

  return (
    <div
      className="relative w-full overflow-hidden select-none h-9 sm:h-11 flex items-center bg-white/60 backdrop-blur-[10px] border-t border-b border-[rgba(18,161,80,0.18)]"
      style={{
        maskImage:
          'linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%)',
      }}
    >
      <div
        className={`flex items-center gap-8 sm:gap-12 whitespace-nowrap ${
          reducedMotion ? 'justify-center w-full' : 'animate-marquee'
        }`}
        style={{
          width: reducedMotion ? '100%' : 'max-content',
        }}
      >
        {(reducedMotion ? [label] : displayItems).map((text, i) => (
          <div
            key={i}
            className="flex items-center gap-2 text-[#2E4D3E] shrink-0"
          >
            <span className="w-1.5 h-1.5 rounded-[2px] bg-[#12A150] shrink-0" />
            <span className="font-sans text-[10px] sm:text-[11px] font-bold tracking-wider uppercase">
              {text}
            </span>
          </div>
        ))}
      </div>

      <style>{`
        @keyframes marquee {
          0% {
            transform: translateX(0%);
          }
          100% {
            transform: translateX(-50%);
          }
        }
        .animate-marquee {
          animation: marquee 28s linear infinite;
        }
      `}</style>
    </div>
  );
}

export default LogoMarquee;
