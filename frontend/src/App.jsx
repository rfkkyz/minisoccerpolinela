import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AuthGuard, RoleGuard } from './routes/Guards';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AiAssistantWidget } from './components/AiAssistantWidget';

// Helper: auto-reload once if a lazy-loaded chunk fails after a fresh deployment
function lazyWithRetry(factory) {
  return lazy(() =>
    factory().catch((err) => {
      const hasReloaded = sessionStorage.getItem('polisoccer_chunk_reloaded');
      if (!hasReloaded) {
        sessionStorage.setItem('polisoccer_chunk_reloaded', '1');
        window.location.reload();
        return new Promise(() => {});
      }
      sessionStorage.removeItem('polisoccer_chunk_reloaded');
      throw err;
    })
  );
}

// 1. HALAMAN 1: LANDING PAGE & PUBLIK (LandingPage eager untuk FCP cepat)
import LandingPage from './pages/LandingPage';
const LoginPage = lazyWithRetry(() => import('./pages/LoginPage'));
const RegisterPage = lazyWithRetry(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazyWithRetry(() => import('./pages/ForgotPasswordPage'));
const NewsDetailPage = lazyWithRetry(() => import('./pages/NewsDetailPage'));
const CheckStatusPage = lazyWithRetry(() => import('./pages/CheckStatusPage'));
const NotFoundPage = lazyWithRetry(() => import('./pages/NotFoundPage'));

// 2. HALAMAN 2: USER DASHBOARD (Lazy-loaded)
const UserDashboard = lazyWithRetry(() => import('./pages/user/UserDashboard'));
const UserBookingWizard = lazyWithRetry(() => import('./pages/user/UserBookingWizard'));
const UserBookings = lazyWithRetry(() => import('./pages/user/UserBookings'));
const UserHistory = lazyWithRetry(() => import('./pages/user/UserHistory'));
const UserProfile = lazyWithRetry(() => import('./pages/user/UserProfile'));
const UserSecurityPrivacy = lazyWithRetry(() => import('./pages/user/UserSecurityPrivacy'));

// 3. HALAMAN 3: ADMIN DASHBOARD (Lazy-loaded)
const AdminSummary = lazyWithRetry(() => import('./pages/admin/AdminSummary'));
const AdminReservations = lazyWithRetry(() => import('./pages/admin/AdminReservations'));
const AdminSchedule = lazyWithRetry(() => import('./pages/admin/AdminSchedule'));
const AdminVerifyScan = lazyWithRetry(() => import('./pages/admin/AdminVerifyScan'));
const AdminWalkinBooking = lazyWithRetry(() => import('./pages/admin/AdminWalkinBooking'));
const AdminNews = lazyWithRetry(() => import('./pages/admin/AdminNews'));
const AdminUsers = lazyWithRetry(() => import('./pages/admin/AdminUsers'));
const AdminProfile = lazyWithRetry(() => import('./pages/admin/AdminProfile'));

// 4. HALAMAN 4: SUPERADMIN DASHBOARD (Lazy-loaded)
const SuperSummary = lazyWithRetry(() => import('./pages/superadmin/SuperSummary'));
const SuperAdmins = lazyWithRetry(() => import('./pages/superadmin/SuperAdmins'));
const SuperUsers = lazyWithRetry(() => import('./pages/superadmin/SuperUsers'));
const SuperActivity = lazyWithRetry(() => import('./pages/superadmin/SuperActivity'));
const SuperFields = lazyWithRetry(() => import('./pages/superadmin/SuperFields'));
const SuperReports = lazyWithRetry(() => import('./pages/superadmin/SuperReports'));
const SuperSettings = lazyWithRetry(() => import('./pages/superadmin/SuperSettings'));
const SuperEnterpriseHub = lazyWithRetry(() => import('./pages/superadmin/SuperEnterpriseHub'));

function PageLoader() {
  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col items-center justify-center p-6 space-y-4">
      <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-strong)]/30 flex items-center justify-center font-bold text-lg text-[var(--accent-strong)] shadow-xs animate-bounce">
        ⚽
      </div>
      <div className="font-mono text-xs uppercase tracking-widest text-[var(--accent-strong)]">
        MEMUAT POLISOCCER...
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* ======================================================== */}
              {/* 1. HALAMAN 1: PUBLIK & LANDING PAGE                      */}
              {/* ======================================================== */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/daftar" element={<RegisterPage />} />
              <Route path="/lupa-password" element={<ForgotPasswordPage />} />
              <Route path="/forgot-password" element={<Navigate to="/lupa-password" replace />} />
              <Route path="/reset-password" element={<Navigate to="/lupa-password" replace />} />
              <Route path="/berita/:id" element={<NewsDetailPage />} />
              <Route path="/berita" element={<Navigate to="/#berita" replace />} />
              <Route path="/berita-kegiatan" element={<Navigate to="/#berita" replace />} />
              <Route path="/jadwal" element={<Navigate to="/#jadwal" replace />} />
              <Route path="/jadwal-lapangan" element={<Navigate to="/#jadwal" replace />} />
              <Route path="/kalender" element={<Navigate to="/#jadwal" replace />} />
              <Route path="/tarif" element={<Navigate to="/#tarif" replace />} />
              <Route path="/tarif-lapangan" element={<Navigate to="/#tarif" replace />} />
              <Route path="/harga" element={<Navigate to="/#tarif" replace />} />
              <Route path="/biaya" element={<Navigate to="/#tarif" replace />} />
              <Route path="/tentang" element={<Navigate to="/#tentang" replace />} />
              <Route path="/tentang-kami" element={<Navigate to="/#tentang" replace />} />
              <Route path="/cara-booking" element={<Navigate to="/#tentang" replace />} />
              <Route path="/kontak" element={<Navigate to="/#kontak" replace />} />
              <Route path="/hubungi-kami" element={<Navigate to="/#kontak" replace />} />
              <Route path="/bantuan" element={<Navigate to="/#kontak" replace />} />
              <Route path="/cek-status" element={<CheckStatusPage />} />
              <Route path="/cek-tiket" element={<Navigate to="/cek-status" replace />} />
              <Route path="/tiket" element={<Navigate to="/cek-status" replace />} />
              <Route path="/status" element={<Navigate to="/cek-status" replace />} />
              <Route path="/ticket" element={<Navigate to="/cek-status" replace />} />
              <Route path="/check-ticket" element={<Navigate to="/cek-status" replace />} />
              <Route path="/booking" element={<UserBookingWizard guestMode />} />
              <Route path="/pesan" element={<Navigate to="/booking" replace />} />

              {/* ======================================================== */}
              {/* 2. HALAMAN 2: USER DASHBOARD (/dashboard/*)             */}
              {/* ======================================================== */}
              <Route path="/user" element={<Navigate to="/dashboard" replace />} />
              <Route path="/user/dashboard" element={<Navigate to="/dashboard" replace />} />
              <Route path="/user/booking" element={<Navigate to="/dashboard/booking" replace />} />
              <Route path="/user/bookings" element={<Navigate to="/dashboard/bookings" replace />} />
              <Route path="/user/pesan" element={<Navigate to="/dashboard/booking" replace />} />
              <Route path="/user/pesanan" element={<Navigate to="/dashboard/bookings" replace />} />
              <Route path="/user/riwayat" element={<Navigate to="/dashboard/riwayat" replace />} />
              <Route path="/user/history" element={<Navigate to="/dashboard/riwayat" replace />} />
              <Route path="/user/profil" element={<Navigate to="/dashboard/profil" replace />} />
              <Route path="/user/profile" element={<Navigate to="/dashboard/profil" replace />} />
              <Route path="/reservasi" element={<Navigate to="/dashboard/booking" replace />} />
              <Route path="/riwayat" element={<Navigate to="/dashboard/riwayat" replace />} />
              <Route path="/profil" element={<Navigate to="/dashboard/profil" replace />} />
              <Route path="/profile" element={<Navigate to="/dashboard/profil" replace />} />
              <Route path="/dashboard/wizard" element={<Navigate to="/dashboard/booking" replace />} />
              <Route path="/dashboard/pesan" element={<Navigate to="/dashboard/booking" replace />} />
              <Route path="/booking/baru" element={<Navigate to="/dashboard/booking" replace />} />
              <Route path="/booking-baru" element={<Navigate to="/dashboard/booking" replace />} />
              <Route path="/pesan-lapangan" element={<Navigate to="/dashboard/booking" replace />} />
              <Route
                path="/dashboard"
                element={
                  <RoleGuard allowedRoles={['user']}>
                    <UserDashboard />
                  </RoleGuard>
                }
              />
              <Route
                path="/dashboard/booking"
                element={
                  <RoleGuard allowedRoles={['user']}>
                    <UserBookingWizard />
                  </RoleGuard>
                }
              />
              <Route
                path="/dashboard/bookings"
                element={
                  <RoleGuard allowedRoles={['user']}>
                    <UserBookings />
                  </RoleGuard>
                }
              />
              <Route
                path="/dashboard/riwayat"
                element={
                  <RoleGuard allowedRoles={['user']}>
                    <UserHistory />
                  </RoleGuard>
                }
              />
              <Route
                path="/dashboard/profil"
                element={
                  <RoleGuard allowedRoles={['user']}>
                    <UserProfile />
                  </RoleGuard>
                }
              />
              <Route
                path="/dashboard/profile"
                element={<Navigate to="/dashboard/profil" replace />}
              />
              <Route
                path="/dashboard/keamanan"
                element={
                  <RoleGuard allowedRoles={['user']}>
                    <UserSecurityPrivacy roleMode="user" />
                  </RoleGuard>
                }
              />

              {/* ======================================================== */}
              {/* 3. HALAMAN 3: ADMIN DASHBOARD (/admin/*)                 */}
              {/* ======================================================== */}
              <Route path="/admin/dashboard" element={<Navigate to="/admin" replace />} />
              <Route path="/admin/scanner" element={<Navigate to="/admin/verifikasi-scan" replace />} />
              <Route path="/admin/scan" element={<Navigate to="/admin/verifikasi-scan" replace />} />
              <Route
                path="/admin/verifikasi-scan"
                element={
                  <RoleGuard allowedRoles={['admin', 'superadmin']}>
                    <AdminVerifyScan />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/verifikasi-scan/:code"
                element={
                  <RoleGuard allowedRoles={['admin', 'superadmin']}>
                    <AdminVerifyScan />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin"
                element={
                  <RoleGuard allowedRoles={['admin']}>
                    <AdminSummary />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/reservasi"
                element={
                  <RoleGuard allowedRoles={['admin']}>
                    <AdminReservations />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/booking-langsung"
                element={
                  <RoleGuard allowedRoles={['admin', 'superadmin']}>
                    <AdminWalkinBooking />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/jadwal"
                element={
                  <RoleGuard allowedRoles={['admin', 'superadmin']}>
                    <AdminSchedule />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/tarif"
                element={
                  <RoleGuard allowedRoles={['admin', 'superadmin']}>
                    <SuperFields />
                  </RoleGuard>
                }
              />
              <Route path="/admin/lapangan" element={<Navigate to="/admin/tarif" replace />} />
              <Route path="/admin/harga" element={<Navigate to="/admin/tarif" replace />} />
              <Route
                path="/admin/berita"
                element={
                  <RoleGuard allowedRoles={['admin']}>
                    <AdminNews />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/pengguna"
                element={
                  <RoleGuard allowedRoles={['admin']}>
                    <AdminUsers />
                  </RoleGuard>
                }
              />
              <Route path="/admin/users" element={<Navigate to="/admin/pengguna" replace />} />
              <Route path="/admin/schedule" element={<Navigate to="/admin/jadwal" replace />} />
              <Route path="/admin/bookings" element={<Navigate to="/admin/reservasi" replace />} />
              <Route path="/admin/booking" element={<Navigate to="/admin/reservasi" replace />} />
              <Route path="/admin/reservations" element={<Navigate to="/admin/reservasi" replace />} />
              <Route path="/admin/news" element={<Navigate to="/admin/berita" replace />} />
              <Route path="/admin/laporan" element={<Navigate to="/admin" replace />} />
              <Route path="/admin/settings" element={<Navigate to="/admin/profil" replace />} />
              <Route path="/admin/setting" element={<Navigate to="/admin/profil" replace />} />
              <Route
                path="/admin/profil"
                element={
                  <RoleGuard allowedRoles={['admin']}>
                    <AdminProfile />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/profile"
                element={<Navigate to="/admin/profil" replace />}
              />
              <Route
                path="/admin/keamanan"
                element={
                  <RoleGuard allowedRoles={['admin', 'superadmin']}>
                    <UserSecurityPrivacy roleMode="admin" />
                  </RoleGuard>
                }
              />

              {/* ======================================================== */}
              {/* 4. HALAMAN 4: SUPERADMIN DASHBOARD (/superadmin/*)       */}
              {/* ======================================================== */}
              <Route path="/superadmin/dashboard" element={<Navigate to="/superadmin" replace />} />
              <Route path="/superadmin/admins" element={<Navigate to="/superadmin/admin" replace />} />
              <Route path="/superadmin/pengelola" element={<Navigate to="/superadmin/admin" replace />} />
              <Route path="/superadmin/audit-logs" element={<Navigate to="/superadmin/aktivitas" replace />} />
              <Route path="/superadmin/audit" element={<Navigate to="/superadmin/aktivitas" replace />} />
              <Route path="/superadmin/activity" element={<Navigate to="/superadmin/aktivitas" replace />} />
              <Route path="/superadmin/log" element={<Navigate to="/superadmin/aktivitas" replace />} />
              <Route path="/superadmin/logs" element={<Navigate to="/superadmin/aktivitas" replace />} />
              <Route path="/superadmin/fields" element={<Navigate to="/superadmin/lapangan" replace />} />
              <Route path="/superadmin/field" element={<Navigate to="/superadmin/lapangan" replace />} />
              <Route path="/superadmin/tarif" element={<Navigate to="/superadmin/lapangan" replace />} />
              <Route path="/superadmin/users" element={<Navigate to="/superadmin/pengguna" replace />} />
              <Route path="/superadmin/user" element={<Navigate to="/superadmin/pengguna" replace />} />
              <Route path="/superadmin/reports" element={<Navigate to="/superadmin/laporan" replace />} />
              <Route path="/superadmin/report" element={<Navigate to="/superadmin/laporan" replace />} />
              <Route path="/superadmin/keuangan" element={<Navigate to="/superadmin/laporan" replace />} />
              <Route path="/superadmin/settings" element={<Navigate to="/superadmin/pengaturan" replace />} />
              <Route path="/superadmin/setting" element={<Navigate to="/superadmin/pengaturan" replace />} />
              <Route path="/superadmin/profil" element={<Navigate to="/admin/profil" replace />} />
              <Route path="/superadmin/profile" element={<Navigate to="/admin/profil" replace />} />
              <Route
                path="/superadmin"
                element={
                  <RoleGuard allowedRoles={['superadmin']}>
                    <SuperSummary />
                  </RoleGuard>
                }
              />
              <Route
                path="/superadmin/admin"
                element={
                  <RoleGuard allowedRoles={['superadmin']}>
                    <SuperAdmins />
                  </RoleGuard>
                }
              />
              <Route
                path="/superadmin/pengguna"
                element={
                  <RoleGuard allowedRoles={['superadmin']}>
                    <SuperUsers />
                  </RoleGuard>
                }
              />
              <Route
                path="/superadmin/aktivitas"
                element={
                  <RoleGuard allowedRoles={['superadmin']}>
                    <SuperActivity />
                  </RoleGuard>
                }
              />
              <Route
                path="/superadmin/lapangan"
                element={
                  <RoleGuard allowedRoles={['superadmin']}>
                    <SuperFields />
                  </RoleGuard>
                }
              />
              <Route
                path="/superadmin/laporan"
                element={
                  <RoleGuard allowedRoles={['superadmin']}>
                    <SuperReports />
                  </RoleGuard>
                }
              />
              <Route
                path="/superadmin/pengaturan"
                element={
                  <RoleGuard allowedRoles={['superadmin']}>
                    <SuperSettings />
                  </RoleGuard>
                }
              />
              <Route
                path="/superadmin/enterprise"
                element={
                  <RoleGuard allowedRoles={['superadmin']}>
                    <SuperEnterpriseHub />
                  </RoleGuard>
                }
              />

              {/* Catch-all 404 */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            <AiAssistantWidget />
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
