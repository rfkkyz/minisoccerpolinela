import { 
  LayoutDashboard, CalendarCheck, CalendarRange, 
  Newspaper, Users, UserCog, DollarSign, QrCode, PlusCircle, ShieldCheck 
} from 'lucide-react';

export const adminMenuItems = [
  { path: '/admin', label: 'Ringkasan Admin', icon: LayoutDashboard, exact: true },
  { path: '/admin/booking-langsung', label: 'Booking Langsung', icon: PlusCircle },
  { path: '/admin/reservasi', label: 'Kelola Reservasi', icon: CalendarCheck },
  { path: '/admin/verifikasi-scan', label: 'Scan QR & Pelunasan', icon: QrCode },
  { path: '/admin/jadwal', label: 'Jadwal & Blokir', icon: CalendarRange },
  { path: '/admin/tarif', label: 'Lihat Harga & Diskon', icon: DollarSign },
  { path: '/admin/berita', label: 'Berita & Galeri', icon: Newspaper },
  { path: '/admin/pengguna', label: 'Verifikasi Pengguna', icon: Users },
  { path: '/admin/profil', label: 'Profil Admin', icon: UserCog },
  { path: '/admin/keamanan', label: 'Keamanan Akun', icon: ShieldCheck },
];

