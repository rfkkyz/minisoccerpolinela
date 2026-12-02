import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../api';

export function Footer() {
  const [adminWa, setAdminWa] = useState('6285832303702');
  const [openHr, setOpenHr] = useState('06:00');
  const [closeHr, setCloseHr] = useState('24:00');

  useEffect(() => {
    apiClient.public
      .fields()
      .then((res) => {
        const list = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.fields)
          ? res.data.fields
          : [];
        if (list.length > 0) {
          const f = list[0];
          if (f.admin_whatsapp) {
            setAdminWa(f.admin_whatsapp.replace(/\D/g, '').replace(/^0/, '62'));
          }
          if (f.day_start_hour) setOpenHr(`${String(f.day_start_hour).padStart(2, '0')}:00`);
          if (f.close_hour) setCloseHr(`${String(f.close_hour).padStart(2, '0')}:00`);
        }
      })
      .catch(() => {});
  }, []);

  const waUrl = `https://wa.me/${adminWa}?text=${encodeURIComponent(
    'Halo Admin PoliSoccer Polinela, saya ingin bertanya tentang reservasi lapangan.'
  )}`;

  return (
    <footer className="w-full bg-[#0E3A32] text-white border-t border-emerald-900/40">
      <div className="max-w-5xl mx-auto px-4 py-7 sm:py-9 text-center space-y-3">
        <div className="inline-flex items-center justify-center gap-2">
          <img
            src="/logo-polinela.png"
            alt="Polinela"
            className="w-6 h-6 object-contain rounded-md bg-white/95 p-0.5 shrink-0"
          />
          <span className="font-sans font-bold text-sm sm:text-base tracking-tight text-white">
            Mini Soccer Politeknik Negeri Lampung
          </span>
        </div>

        <p className="text-[11px] sm:text-xs text-emerald-100/75">
          Jl. Soekarno Hatta No. 10, Bandar Lampung · Buka {openHr}–{closeHr} WIB
        </p>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] sm:text-xs font-medium text-emerald-100/85">
          <Link to="/#tarif" className="hover:text-white transition-colors">Tarif &amp; Jadwal</Link>
          <span className="text-emerald-400/40">·</span>
          <Link to="/cek-status" className="hover:text-white transition-colors">Cek Status</Link>
          <span className="text-emerald-400/40">·</span>
          <a href={waUrl} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">
            WhatsApp Admin
          </a>
        </div>

        <div className="pt-3 border-t border-white/10 text-[10px] sm:text-[11px] text-emerald-200/60">
          © {new Date().getFullYear()} Mini Soccer Politeknik Negeri Lampung
        </div>
      </div>
    </footer>
  );
}

export default Footer;
