import {
  ShieldAlert, ShieldCheck, UserPlus, Users, FileText,
  Settings, DollarSign, Activity, SlidersHorizontal, QrCode, PlusCircle
} from 'lucide-react';

export const superMenuItems = [
  { path: '/superadmin', label: 'Ringkasan Sistem', icon: Activity, exact: true },
  { path: '/superadmin/enterprise', label: 'Pusat Enterprise & AI', icon: ShieldCheck },
  { path: '/admin/booking-langsung', label: 'Booking Langsung', icon: PlusCircle },
  { path: '/admin/verifikasi-scan', label: 'Scan QR & Pelunasan', icon: QrCode },
  { path: '/superadmin/lapangan', label: 'Edit Harga & Diskon', icon: DollarSign },
  { path: '/superadmin/admin', label: 'Akun Pengelola', icon: UserPlus },
  { path: '/superadmin/pengguna', label: 'Semua Pengguna', icon: Users },
  { path: '/superadmin/aktivitas', label: 'Log Audit Aktivitas', icon: FileText },
  { path: '/superadmin/laporan', label: 'Laporan Keuangan', icon: SlidersHorizontal },
  { path: '/superadmin/pengaturan', label: 'Pengaturan Sistem', icon: Settings },
];