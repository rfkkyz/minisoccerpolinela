import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Phone,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ArrowLeft,
  GraduationCap,
  Briefcase,
  User,
  ShieldCheck,
  MessageSquare
} from 'lucide-react';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { apiClient } from '../api';
import { getErrorMessage } from '../utils/errorMessage';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();

  // Steps: 1 = Verify Identity, 2 = Set New Password, 3 = Success
  const [step, setStep] = useState(1);

  // Step 1 Form
  const [categoryType, setCategoryType] = useState('akademik'); // 'akademik' (mhs/karyawan) or 'umum'
  const [identifier, setIdentifier] = useState('');
  const [phone, setPhone] = useState('');

  // Verified user data & reset token
  const [resetToken, setResetToken] = useState('');
  const [verifiedUser, setVerifiedUser] = useState(null);

  // Step 2 Form
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [adminWa, setAdminWa] = useState('6282188997766');

  useEffect(() => {
    apiClient.public.fields()
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.fields) ? res.data.fields : [];
        if (list.length > 0 && list[0].admin_whatsapp) {
          setAdminWa(list[0].admin_whatsapp.replace(/\D/g, '').replace(/^0/, '62'));
        }
      })
      .catch(() => {});
  }, []);

  // Step 1: Handle Verify Identity
  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');

    const cleanId = identifier.trim();
    const cleanPhone = phone.trim();

    if (!cleanId) {
      setError(
        categoryType === 'akademik'
          ? 'NPM, NIP, atau Email Polinela wajib diisi.'
          : 'Alamat email terdaftar wajib diisi.'
      );
      return;
    }

    if (!cleanPhone) {
      setError('Nomor WhatsApp yang terdaftar pada akun wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiClient.auth.forgotPassword({
        identifier: cleanId,
        phone: cleanPhone
      });

      if (res?.success) {
        setResetToken(res.reset_token);
        setVerifiedUser(res.user);
        setStep(2);
      } else {
        setError(res?.message || 'Identitas akun tidak ditemukan.');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Handle Reset Password
  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');

    if (!newPassword || newPassword.length < 8) {
      setError('Kata sandi baru minimal 8 karakter.');
      return;
    }

    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError('Kata sandi baru harus mengandung kombinasi huruf dan angka.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiClient.auth.resetPassword({
        reset_token: resetToken,
        new_password: newPassword
      });

      if (res?.success) {
        setStep(3);
      } else {
        setError(res?.message || 'Gagal mengatur ulang kata sandi.');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // WhatsApp Helpdesk link
  const waHelpMessage = encodeURIComponent(
    `Halo Admin Polisoccer Polinela, saya memerlukan bantuan reset kata sandi akun saya.\n\n` +
      `Kategori: ${categoryType === 'akademik' ? 'Mahasiswa / Karyawan' : 'Umum'}\n` +
      `Identitas (NPM/NIP/Email): ${identifier || '-'}\n` +
      `Nomor HP: ${phone || '-'}\n\n` +
      `Mohon bantuannya untuk mengatur ulang kata sandi. Terima kasih!`
  );

  return (
    <AuthLayout
      title={step === 3 ? 'Berhasil Diperbarui' : 'Pemulihan Akun'}
      subtitle={
        step === 1
          ? 'Verifikasi data akun mahasiswa, karyawan, atau umum'
          : step === 2
          ? 'Buat kata sandi baru untuk akun Anda'
          : 'Kata sandi akun Anda telah berhasil diperbarui'
      }
      badge="LUPA KATA SANDI"
    >
      {/* ================= STEP 1: VERIFIKASI IDENTITAS ================= */}
      {step === 1 && (
        <form onSubmit={handleVerify} className="space-y-4">
          {error && (
            <div className="p-3.5 rounded-[12px] bg-rose-50 border border-rose-200 text-[var(--danger)] text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Kategori Pengguna Tab */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Kategori Pengguna:
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setCategoryType('akademik');
                  setError('');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  categoryType === 'akademik'
                    ? 'bg-white text-[#0A803E] shadow-xs border border-emerald-300'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Mahasiswa / Karyawan</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCategoryType('umum');
                  setError('');
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  categoryType === 'umum'
                    ? 'bg-white text-[#0A803E] shadow-xs border border-emerald-300'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Masyarakat Umum</span>
              </button>
            </div>
          </div>

          {/* Input Identifier (NPM/NIP atau Email) */}
          <Input
            label={
              categoryType === 'akademik'
                ? 'NPM, NIP, atau Email Polinela'
                : 'Alamat Email Terdaftar'
            }
            type="text"
            required
            placeholder={
              categoryType === 'akademik'
                ? 'Contoh: 21753045 atau karyawan@polinela.ac.id'
                : 'Contoh: nama@gmail.com'
            }
            icon={categoryType === 'akademik' ? GraduationCap : Mail}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />

          {/* Input Nomor WhatsApp Terdaftar */}
          <div>
            <Input
              label="Nomor WhatsApp Terdaftar"
              type="tel"
              required
              placeholder="Contoh: 081234567890"
              icon={Phone}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))}
            />
            <p className="text-[11px] text-[var(--ink-3)] mt-1.5">
              Masukkan nomor ponsel/WhatsApp yang Anda daftarkan pada akun ini.
            </p>
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              variant="accent"
              size="lg"
              block
              loading={loading}
              iconRight={<ArrowRight className="w-4 h-4" />}
            >
              Verifikasi & Lanjut
            </Button>
          </div>

          {/* Bantuan Helpdesk / Kontak Admin */}
          <div className="pt-4 mt-2 border-t border-[var(--line)]">
            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-amber-900">
                <HelpCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Lupa nomor HP atau email sudah tidak aktif?</span>
              </div>
              <p className="text-amber-800 text-[11px] leading-relaxed">
                Pengelola Lapangan / Superadmin BPU Polinela dapat membantu mereset kata sandi akun Anda secara langsung.
              </p>
              <a
                href={`https://wa.me/${adminWa}?text=${waHelpMessage}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Hubungi Admin via WhatsApp
              </a>
            </div>
          </div>

          <div className="pt-2 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--ink)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Halaman Masuk
            </Link>
          </div>
        </form>
      )}

      {/* ================= STEP 2: BUAT KATA SANDI BARU ================= */}
      {step === 2 && (
        <form onSubmit={handleResetPassword} className="space-y-4">
          {error && (
            <div className="p-3.5 rounded-[12px] bg-rose-50 border border-rose-200 text-[var(--danger)] text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Banner Akun Terverifikasi */}
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center shrink-0 text-emerald-700 font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                Akun Terverifikasi
              </div>
              <div className="text-xs font-bold text-[var(--ink)] truncate">
                {verifiedUser?.full_name || 'Pengguna'}
              </div>
              <div className="text-[11px] text-[var(--ink-3)] truncate">
                {verifiedUser?.identity_number
                  ? `ID: ${verifiedUser.identity_number}`
                  : verifiedUser?.masked_email}
              </div>
            </div>
          </div>

          {/* Input Password Baru */}
          <Input
            label="Kata Sandi Baru"
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="Minimal 8 karakter kombinasi"
            icon={Lock}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            iconRight={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-[var(--ink-3)] hover:text-[var(--ink)] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />

          {/* Input Konfirmasi Password Baru */}
          <Input
            label="Ulangi Kata Sandi Baru"
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="Ketik ulang kata sandi baru"
            icon={Lock}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-[var(--ink-2)] space-y-1">
            <div className="font-semibold text-[var(--ink)]">Ketentuan Sandi:</div>
            <div className="flex items-center gap-1.5">
              <span className={newPassword.length >= 8 ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                {newPassword.length >= 8 ? '✓' : '•'} Minimal 8 karakter
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={
                  /[A-Za-z]/.test(newPassword) && /[0-9]/.test(newPassword)
                    ? 'text-emerald-600 font-bold'
                    : 'text-slate-400'
                }
              >
                {/[A-Za-z]/.test(newPassword) && /[0-9]/.test(newPassword) ? '✓' : '•'} Kombinasi huruf dan angka
              </span>
            </div>
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              variant="accent"
              size="lg"
              block
              loading={loading}
              iconRight={<CheckCircle2 className="w-4 h-4" />}
            >
              Simpan Kata Sandi Baru
            </Button>
          </div>

          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setError('');
              }}
              className="text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
            >
              Ganti Akun Lain
            </button>
          </div>
        </form>
      )}

      {/* ================= STEP 3: SUKSES ================= */}
      {step === 3 && (
        <div className="space-y-5 text-center py-2">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-1.5">
            <h3 className="font-sans font-bold text-lg text-[var(--ink)]">
              Kata Sandi Berhasil Diperbarui!
            </h3>
            <p className="text-xs text-[var(--ink-2)] max-w-xs mx-auto leading-relaxed">
              Akun Anda sekarang sudah dapat digunakan dengan kata sandi baru. Silakan masuk untuk melanjutkan reservasi lapangan.
            </p>
          </div>

          <div className="pt-2">
            <Button
              type="button"
              variant="accent"
              size="lg"
              block
              onClick={() => navigate('/login')}
              iconRight={<ArrowRight className="w-4 h-4" />}
            >
              Masuk Sekarang
            </Button>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}
