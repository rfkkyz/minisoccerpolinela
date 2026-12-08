import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api';
import { getErrorMessage } from '../utils/errorMessage';
import { 
  User, Mail, Phone, Lock, Eye, EyeOff, ArrowRight, 
  FileText, CheckCircle2, ShieldCheck, Send, RefreshCw, Clock 
} from 'lucide-react';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';

const OTP_STORAGE_KEY = 'polisoccer_register_otp_v1';

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatWaitLabel(totalSeconds) {
  const s = Math.max(0, Math.ceil(Number(totalSeconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return `${rem} detik`;
  if (rem === 0) return `${mins} menit`;
  return `${mins} menit ${rem} detik`;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register } = useAuth();

  const queryParams = new URLSearchParams(location.search);
  const redirectUrl = queryParams.get('redirect') || null;
  const initialCategory = queryParams.get('tier') || queryParams.get('category') || 'umum';

  // Form State
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [category, setCategory] = useState(
    ['mahasiswa', 'karyawan'].includes(initialCategory) ? initialCategory : 'mahasiswa'
  );
  const [identityNumber, setIdentityNumber] = useState('');

  // Email OTP Verification State (timestamp-based so timers stay accurate when switching to Gmail on mobile)
  const [otpSent, setOtpSent] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [cooldownUntilMs, setCooldownUntilMs] = useState(0);
  const [expiresAtMs, setExpiresAtMs] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [otpSendCount, setOtpSendCount] = useState(0);
  const [otpMaxSends, setOtpMaxSends] = useState(5);
  const [otpInfo, setOtpInfo] = useState('');
  const [otpError, setOtpError] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailVerificationToken, setEmailVerificationToken] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Restore active OTP countdown if user refreshes or switches tabs on mobile
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(OTP_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved?.email) return;
      const now = Date.now();
      const stillRelevant = (saved.expiresAtMs && saved.expiresAtMs > now) || (saved.cooldownUntilMs && saved.cooldownUntilMs > now);
      if (stillRelevant) {
        setEmail(saved.email);
        if (saved.email.endsWith('@student.polinela.ac.id')) {
          setCategory('mahasiswa');
          const prefix = saved.email.split('@')[0];
          if (/^[0-9]{8,12}$/.test(prefix)) setIdentityNumber((prev) => prev || prefix);
        } else if (saved.email.endsWith('@polinela.ac.id')) {
          setCategory('karyawan');
        }
        setOtpSent(true);
        setCooldownUntilMs(Number(saved.cooldownUntilMs) || 0);
        setExpiresAtMs(Number(saved.expiresAtMs) || 0);
        setOtpSendCount(Number(saved.sendCount) || 1);
        setOtpMaxSends(Number(saved.maxSends) || 5);
        setOtpInfo(`Kode verifikasi 6 digit telah dikirim dari minsocpolinela@gmail.com ke ${saved.email}.`);
      } else {
        sessionStorage.removeItem(OTP_STORAGE_KEY);
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  const otpCooldown = cooldownUntilMs > nowTick ? Math.ceil((cooldownUntilMs - nowTick) / 1000) : 0;
  const otpExpiresLeft = expiresAtMs > nowTick ? Math.ceil((expiresAtMs - nowTick) / 1000) : 0;
  const isOtpExpired = otpSent && expiresAtMs > 0 && otpExpiresLeft === 0;

  useEffect(() => {
    if (otpCooldown <= 0 && otpExpiresLeft <= 0) return;
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown > 0, otpExpiresLeft > 0]);

  const clearStoredOtp = () => {
    try {
      sessionStorage.removeItem(OTP_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const persistOtpState = (payload) => {
    try {
      sessionStorage.setItem(OTP_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore
    }
  };

  const categoryOptions = [
    { value: 'mahasiswa', label: 'Mahasiswa Polinela (@student.polinela.ac.id)' },
    { value: 'karyawan', label: 'Karyawan / Dosen Polinela (@polinela.ac.id)' }
  ];

  const cleanEmailLower = (email || '').trim().toLowerCase();
  const isCampusEmailValid =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmailLower) &&
    (cleanEmailLower.endsWith('@student.polinela.ac.id') || cleanEmailLower.endsWith('@polinela.ac.id'));

  const handleEmailChange = (val) => {
    setEmail(val);
    const lower = val.trim().toLowerCase();
    if (lower.endsWith('@student.polinela.ac.id')) {
      setCategory('mahasiswa');
      const prefix = lower.split('@')[0];
      if (/^[0-9]{8,12}$/.test(prefix) && !identityNumber) {
        setIdentityNumber(prefix);
      }
    } else if (lower.endsWith('@polinela.ac.id')) {
      setCategory('karyawan');
    }
    if (lower !== verifiedEmail) {
      setEmailVerified(false);
      setEmailVerificationToken('');
      setOtpSent(false);
      setOtpCode('');
      setCooldownUntilMs(0);
      setExpiresAtMs(0);
      setOtpSendCount(0);
      setOtpInfo('');
      setOtpError('');
      clearStoredOtp();
    }
  };

  const handleResetEmail = () => {
    setEmailVerified(false);
    setEmailVerificationToken('');
    setVerifiedEmail('');
    setOtpSent(false);
    setOtpCode('');
    setCooldownUntilMs(0);
    setExpiresAtMs(0);
    setOtpSendCount(0);
    setOtpInfo('');
    setOtpError('');
    clearStoredOtp();
  };

  const handleSendOtp = async () => {
    setError('');
    setOtpError('');
    setOtpInfo('');

    if (!isCampusEmailValid) {
      setOtpError('Masukkan alamat email kampus Polinela yang valid (@student.polinela.ac.id atau @polinela.ac.id).');
      return;
    }

    setOtpSending(true);
    try {
      const res = await apiClient.auth.sendRegisterOtp(cleanEmailLower);
      const now = Date.now();
      const cooldownSec = Number(res?.data?.cooldown_seconds) || 60;
      const expiresSec = Number(res?.data?.expires_in_seconds) || 600;
      const nextSendCount = Number(res?.data?.send_count) || (otpSendCount + 1);
      const maxSends = Number(res?.data?.max_sends) || 5;
      const nextCooldownUntil = now + cooldownSec * 1000;
      const nextExpiresAt = res?.data?.expires_at
        ? new Date(res.data.expires_at).getTime()
        : now + expiresSec * 1000;

      setNowTick(now);
      setOtpSent(true);
      setOtpCode('');
      setCooldownUntilMs(nextCooldownUntil);
      setExpiresAtMs(nextExpiresAt);
      setOtpSendCount(nextSendCount);
      setOtpMaxSends(maxSends);
      setOtpInfo(
        res?.message ||
          `Kode verifikasi 6 digit telah dikirim dari minsocpolinela@gmail.com ke ${cleanEmailLower}.`
      );
      persistOtpState({
        email: cleanEmailLower,
        cooldownUntilMs: nextCooldownUntil,
        expiresAtMs: nextExpiresAt,
        sendCount: nextSendCount,
        maxSends
      });
    } catch (err) {
      const errData = err?.response?.data;
      const retrySec = Number(errData?.retry_after_seconds || 0);
      if (retrySec > 0) {
        const now = Date.now();
        const nextCooldownUntil = now + retrySec * 1000;
        setNowTick(now);
        setCooldownUntilMs(nextCooldownUntil);
        setOtpSent(true);
        if (errData?.send_count) setOtpSendCount(Number(errData.send_count));
        if (errData?.max_sends) setOtpMaxSends(Number(errData.max_sends));
        persistOtpState({
          email: cleanEmailLower,
          cooldownUntilMs: nextCooldownUntil,
          expiresAtMs,
          sendCount: Number(errData?.send_count) || otpSendCount || 1,
          maxSends: Number(errData?.max_sends) || otpMaxSends
        });
      }
      setOtpError(getErrorMessage(err));
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError('');
    if (isOtpExpired) {
      setOtpError('Kode verifikasi sudah kedaluwarsa. Klik "Kirim Ulang Kode" untuk mendapatkan kode baru.');
      return;
    }
    const digits = (otpCode || '').replace(/\D/g, '').trim();
    if (digits.length !== 6) {
      setOtpError('Masukkan 6 digit kode verifikasi yang dikirim ke email kampus Anda.');
      return;
    }

    setOtpVerifying(true);
    try {
      const res = await apiClient.auth.verifyRegisterOtp(cleanEmailLower, digits);
      const token = res?.data?.email_verification_token;
      if (token) {
        setEmailVerificationToken(token);
        setEmailVerified(true);
        setVerifiedEmail(cleanEmailLower);
        setOtpInfo('Email kampus berhasil diverifikasi.');
        setOtpError('');
        clearStoredOtp();
      }
    } catch (err) {
      setOtpError(getErrorMessage(err));
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!isCampusEmailValid) {
      setError(
        'Pendaftaran akun khusus Civitas Polinela menggunakan email kampus (@student.polinela.ac.id atau @polinela.ac.id). Untuk masyarakat Umum, silakan klik tombol "Booking Umum" di atas.'
      );
      return;
    }

    const cleanOtpDigits = (otpCode || '').replace(/\D/g, '').trim();
    if (!emailVerificationToken && cleanOtpDigits.length !== 6) {
      setError(
        'Email kampus wajib diverifikasi terlebih dahulu. Klik tombol "Kirim Kode" lalu masukkan 6 digit kode yang dikirim dari minsocpolinela@gmail.com.'
      );
      return;
    }

    if (password !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    const cleanPhone = (whatsapp || '').replace(/\D/g, '');
    if (!cleanPhone) {
      setError('Nomor WhatsApp wajib diisi.');
      return;
    }
    if (!/^(08|628)[0-9]{8,12}$/.test(cleanPhone)) {
      setError('Nomor WhatsApp tidak valid. Format: 08xx atau 628xx dengan panjang 10-14 digit angka.');
      return;
    }

    if (!agreeTerms) {
      setError('Anda harus menyetujui syarat & ketentuan reservasi.');
      return;
    }

    if (category !== 'umum') {
      const cleanId = (identityNumber || '').trim();
      if (!cleanId) {
        setError(`Kategori ${category === 'mahasiswa' ? 'Mahasiswa' : 'Karyawan'} wajib mengisi nomor identitas (${category === 'mahasiswa' ? 'NPM' : 'NIP'}).`);
        return;
      }
      if (category === 'mahasiswa' && !/^[0-9]{8,12}$/.test(cleanId)) {
        setError('NPM Mahasiswa harus berupa 8-12 digit angka.');
        return;
      }
      if (category === 'karyawan' && !/^[A-Za-z0-9\.\-\s]{6,20}$/.test(cleanId)) {
        setError('NIP/NIK Karyawan harus berupa 6-20 karakter.');
        return;
      }
    }

    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('username', username || email.split('@')[0]);
      formData.append('email', cleanEmailLower);
      formData.append('whatsapp', cleanPhone);
      formData.append('category', category);
      formData.append('password', password);
      if (emailVerificationToken) {
        formData.append('email_verification_token', emailVerificationToken);
      } else if (cleanOtpDigits.length === 6) {
        formData.append('otp_code', cleanOtpDigits);
      }

      if (category !== 'umum') {
        formData.append('identity_number', identityNumber.trim());
      }

      await register(formData);
      clearStoredOtp();

      if (redirectUrl) {
        navigate(redirectUrl);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Daftar Akun Polinela"
      subtitle="Khusus email kampus @student.polinela.ac.id / @polinela.ac.id dengan verifikasi kode OTP"
      badge="CIVITAS POLINELA"
      className="max-w-[560px]"
    >
      {/* Shortcut Banner for Masyarakat Umum (No Login Needed!) */}
      <div className="mb-4 px-3.5 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-emerald-900">
          Masyarakat Umum? Langsung pesan tanpa akun.
        </span>
        <Link
          to="/booking"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0F7D55] hover:bg-[#0B6644] text-white font-bold text-xs shrink-0 transition-colors"
        >
          <span>Booking Umum</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3.5 rounded-[12px] bg-rose-50 border border-rose-200 text-[var(--danger)] text-xs font-medium flex items-start gap-2">
            <span className="text-sm leading-none shrink-0">⚠</span>
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Nama Lengkap"
            type="text"
            required
            placeholder="Rifki Rangga Saputra"
            icon={User}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <Input
            label="No. WhatsApp"
            type="tel"
            required
            placeholder="081234567890"
            icon={Phone}
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value.replace(/\D/g, ''))}
            hint="Format: 08xx / 628xx (10-14 digit)"
          />
        </div>

        {/* Email Kampus + Autentifikasi Kode OTP */}
        <div className="p-3.5 sm:p-4 rounded-[16px] bg-[var(--paper-2)]/70 border border-[var(--line-strong)] space-y-3">
          <div className="space-y-1.5">
            <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div className="flex-1 min-w-0">
                <Input
                  label="Email Kampus Polinela"
                  type="email"
                  required
                  disabled={emailVerified || otpSent}
                  placeholder="npm@student.polinela.ac.id"
                  icon={Mail}
                  value={email}
                  onChange={(e) => handleEmailChange(e.target.value)}
                />
              </div>

              {!emailVerified && !otpSent ? (
                <Button
                  type="button"
                  variant="accent"
                  size="md"
                  loading={otpSending}
                  disabled={!isCampusEmailValid || otpSending}
                  onClick={handleSendOtp}
                  icon={<Send className="w-3.5 h-3.5" />}
                  className="h-12 shrink-0 whitespace-nowrap"
                >
                  Kirim Kode
                </Button>
              ) : (
                <button
                  type="button"
                  onClick={handleResetEmail}
                  className="h-12 px-3.5 rounded-[12px] border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Ganti Email
                </button>
              )}
            </div>

            {!emailVerified && !otpSent && (
              <p className="text-[11px] text-[var(--ink-3)]">
                Wajib <strong>@student.polinela.ac.id</strong> atau <strong>@polinela.ac.id</strong>. Kode OTP 6 digit dikirim dari <strong>minsocpolinela@gmail.com</strong>.
              </p>
            )}
          </div>

          {emailVerified ? (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Email kampus terverifikasi ({verifiedEmail})</span>
            </div>
          ) : (
            <>
              {otpInfo && (
                <div className="px-3 py-2 rounded-xl bg-emerald-50/90 border border-emerald-200 text-emerald-900 text-xs leading-relaxed">
                  {otpInfo}
                </div>
              )}

              {otpError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  ⚠ {otpError}
                </div>
              )}

              {otpSent && (
                <div className="pt-1 space-y-2.5 animate-in fade-in duration-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                      Kode Verifikasi 6 Digit * {otpSendCount > 0 && <span className="text-[var(--ink-3)]">({otpSendCount}/{otpMaxSends})</span>}
                    </label>

                    {expiresAtMs > 0 && (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold border ${
                          isOtpExpired
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : otpExpiresLeft <= 120
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{isOtpExpired ? 'Kode kedaluwarsa' : `Berlaku ${formatClock(otpExpiresLeft)}`}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      disabled={isOtpExpired}
                      placeholder="000000"
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                        setOtpError('');
                      }}
                      className="flex-1 px-4 py-2.5 rounded-xl border border-[var(--line-strong)] bg-white text-center font-mono text-base font-extrabold tracking-[0.35em] text-[var(--ink)] outline-none focus:border-[var(--accent-strong)] focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      loading={otpVerifying}
                      disabled={otpCode.length !== 6 || otpVerifying || isOtpExpired}
                      onClick={handleVerifyOtp}
                      icon={<ShieldCheck className="w-4 h-4" />}
                      className="shrink-0 whitespace-nowrap"
                    >
                      Verifikasi Kode
                    </Button>
                  </div>

                  {/* Resend OTP Footer Bar with Progressive Cooldown Timer */}
                  <div className="pt-2 border-t border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="text-[11px] text-[var(--ink-3)] leading-snug">
                      {isOtpExpired
                        ? 'Masa berlaku habis. Kirim ulang untuk kode baru.'
                        : 'Belum masuk? Cek folder Spam / Promosi di email kampus.'}
                    </span>

                    {otpCooldown > 0 ? (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-slate-600 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shrink-0 self-start sm:self-auto">
                        <Clock className="w-3 h-3 text-amber-600" />
                        <span>Kirim ulang dalam {formatWaitLabel(otpCooldown)}</span>
                      </span>
                    ) : otpSendCount >= otpMaxSends ? (
                      <span className="font-mono text-[11px] font-bold text-amber-700 shrink-0">
                        Batas {otpMaxSends}/{otpMaxSends} kirim per jam tercapai
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={otpSending}
                        onClick={handleSendOtp}
                        className="inline-flex items-center gap-1.5 font-bold text-xs text-[#0F7D55] hover:text-[#0A5C3E] hover:underline disabled:opacity-50 shrink-0 self-start sm:self-auto cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${otpSending ? 'animate-spin' : ''}`} />
                        <span>{otpSending ? 'Mengirim ulang...' : 'Kirim Ulang Kode'}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <Select
          label="Kategori Akun"
          required
          options={categoryOptions}
          value={category}
          onChange={(val) => setCategory(val)}
        />

        {category !== 'umum' && (
          <div className="p-4 rounded-[16px] bg-[var(--surface-tint)] border border-[var(--line-strong)] space-y-2.5 animate-in fade-in duration-200">
            <div className="text-xs font-mono font-semibold text-[var(--accent-strong)] uppercase">
              Identitas {category === 'mahasiswa' ? 'Mahasiswa Polinela' : 'Karyawan / Dosen Polinela'}
            </div>

            <Input
              label={category === 'mahasiswa' ? 'NPM (Nomor Pokok Mahasiswa)' : 'NIP / ID Pegawai'}
              type="text"
              required
              placeholder={category === 'mahasiswa' ? 'Contoh: 21753000' : 'Contoh: 198805120001'}
              icon={FileText}
              value={identityNumber}
              onChange={(e) => setIdentityNumber(e.target.value)}
              hint="Tidak perlu upload foto KTM/KTA — cukup verifikasi kode OTP email kampus & tunjukkan kartu fisik saat di lapangan."
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Kata Sandi"
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="Minimal 8 karakter"
            icon={Lock}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <Input
            label="Konfirmasi Sandi"
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="Ulangi kata sandi"
            icon={Lock}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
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
        </div>

        <div className="pt-2 flex items-start gap-2.5">
          <input
            type="checkbox"
            id="agreeTerms"
            checked={agreeTerms}
            onChange={(e) => setAgreeTerms(e.target.checked)}
            className="mt-0.5 rounded border-[var(--line-strong)] text-[var(--accent-strong)] focus:ring-[var(--accent-strong)]"
          />
          <label htmlFor="agreeTerms" className="text-xs text-[var(--ink-2)] leading-relaxed cursor-pointer select-none">
            Saya menyetujui seluruh ketentuan sewa, jadwal operasional, dan peraturan lapangan Mini Soccer Politeknik Negeri Lampung.
          </label>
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
            Daftar Sekarang
          </Button>
        </div>

        <div className="pt-4 text-center border-t border-[var(--line)]">
          <p className="text-xs text-[var(--ink-2)]">
            Sudah memiliki akun?{' '}
            <Link
              to="/login"
              className="font-bold text-[var(--accent-strong)] hover:underline"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}

export default RegisterPage;
