import React, { useState, useEffect } from 'react';
import { PushpinTearFooter } from './ui/PushpinTearFooter';
import { apiClient } from '../api';

export function Footer() {
  const [adminWa, setAdminWa] = useState('6282188997766');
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
    <PushpinTearFooter
      brand="polisoccer."
      name="Politeknik Negeri Lampung"
      logoHref="/"
      logo={
        <span className="inline-flex items-center gap-2 font-sans font-extrabold tracking-tight text-white">
          <img
            src="/logo-polinela.png"
            alt="POLINELA"
            className="w-7 h-7 object-contain rounded-lg bg-white/95 p-0.5 shadow-xs"
          />
          <span className="text-base sm:text-lg tracking-wide">POLISOCCER</span>
        </span>
      }
      sheet="#0F7D55"
      paper="#F4FBF7"
      sheetInk="#FFFFFF"
      paperInk="#0E3A32"
      seed={14}
      email="minisoccer@polinela.ac.id"
      newsletter={{
        label: 'Info promo & jadwal turnamen terbaru',
        placeholder: 'email@kamu.com',
      }}
      status={{
        label: `Buka setiap hari ${openHr}–${closeHr} WIB`,
        href: '/#jadwal',
      }}
      mark="POLINELA · BPU"
      timeZone="Asia/Jakarta"
      timeLabel="WIB"
      socials={[
        { icon: 'chat', label: 'WhatsApp Admin', href: waUrl },
        { icon: 'globe', label: 'Politeknik Negeri Lampung', href: 'https://polinela.ac.id' },
        { icon: 'mail', label: 'Email Pengelola', href: 'mailto:minisoccer@polinela.ac.id' },
      ]}
      columns={[
        {
          title: 'navigasi',
          links: [
            { label: 'Beranda', href: '/' },
            { label: 'Tarif Sewa', href: '/#tarif' },
            { label: 'Berita & Galeri', href: '/#berita' },
          ],
          cta: { label: 'jadwal.', href: '/#jadwal' },
        },
        {
          title: 'layanan',
          links: [
            { label: 'Cek Status', href: '/cek-status' },
            { label: 'Daftar Akun', href: '/daftar' },
            { label: 'Masuk Portal', href: '/login' },
          ],
          cta: { label: 'wa admin.', href: waUrl },
        },
      ]}
      sideLinks={[
        { icon: 'shield', label: 'cek status', href: '/cek-status' },
        { icon: 'doc', label: 'tarif', href: '/#tarif' },
      ]}
      chat={{ label: 'chat wa', href: waUrl }}
      copyright="© 2026 POLISOCCER"
      credit="Jl. Soekarno Hatta No. 10, Bandar Lampung"
      handle={{ label: '@polisoccer.polinela', href: waUrl }}
    />
  );
}

export default Footer;
