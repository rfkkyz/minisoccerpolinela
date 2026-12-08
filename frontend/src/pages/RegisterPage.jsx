import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api';
import { getErrorMessage } from '../utils/errorMessage';
import {
  User, Mail, Phone, Lock, Eye, EyeOff, ArrowRight, ArrowLeft,
  FileText, CheckCircle2, RefreshCw, Clock, Loader2
} from 'lucide-react';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';

const OTP_STORAGE_KEY = 'polisoccer_register_otp_v2';
const STEPS = [
  { id: 1, label: 'Email' },
  { id: 2, label: 'Kode' },
  { id: 3, label: 'Data' },
  { id: 4, label: 'Sandi' }
];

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
  return `${mins}m ${rem}d`;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register } = useAuth();

  const queryParams = new URLSearchParams(location.search);
  const redirectUrl = queryParams.get('redirect') || null;
  const initialCategory = queryParams.get('tier') || queryParams.get('category') || 'mahasiswa';

  // Wizard Step: 1 = Email | 2 = 6-Box OTP | 3 = Data Diri | 4 = Buat Sandi
  const [step, setStep] = useState(1);

  // Step 1: Email
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(
    ['mahasiswa', 'karyawan'].includes(initialCategory) ? initialCategory : 'mahasiswa'
  );

  // Step 2: 6-Box OTP
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpSuccessFlash, setOtpSuccessFlash] = useState(false);
  const [cooldownUntilMs, setCooldownUntilMs] = useState(0);
  const [expiresAtMs, setExpiresAtMs] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [emailVerificationToken, setEmailVerificationToken] = useState('');
  const otpInputRefs = useRef([]);
  const verifyingLockRef = useRef(false);

  // Step 3: Data Diri
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [identityNumber, setIdentityNumber] = useState('');

  // Step 4: Kata Sandi
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);

  // Global feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const cleanEmail = (email || '').trim().toLowerCase();
  const isStudentEmail = /^[^\s@]+@student\.polinela\.ac\.id$/.test(cleanEmail);
  const isStaffEmail = /^[^\s@]+@polinela\.ac\.id$/.test(cleanEmail) && !isStudentEmail;
  const isCampusEmailValid = isStudentEmail || isStaffEmail;

  const otpCooldown = cooldownUntilMs > nowTick ? Math.ceil((cooldownUntilMs - nowTick) / 1000) : 0;
  const otpExpiresLeft = expiresAtMs > nowTick ? Math.ceil((expiresAtMs - nowTick) / 1000) : 0;
  const isOtpExpired = step === 2 && expiresAtMs > 0 && otpExpiresLeft === 0;

  const clearStoredSession = () => {
    try {
      sessionStorage.removeItem(OTP_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const saveStoredSession = (payload) => {
    try {
      sessionStorage.setItem(OTP_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore
    }
  };

  // Restore OTP session if mobile browser reloads while switching to email app
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(OTP_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved?.email) return;
      const now = Date.now();
      const hasValidTimer =
        (saved.expiresAtMs && saved.expiresAtMs > now) ||
        (saved.cooldownUntilMs && saved.cooldownUntilMs > now);
      if (!hasValidTimer) {
        clearStoredSession();
        return;
      }

      setEmail(saved.email);
      if (saved.email.endsWith('@student.polinela.ac.id')) {
        setCategory('mahasiswa');
        const prefix = saved.email.split('@')[0];
        if (/^[0-9]{8,12}$/.test(prefix)) setIdentityNumber((prev) => prev || prefix);
      } else if (saved.email.endsWith('@polinela.ac.id')) {
        setCategory('karyawan');
      }
      setCooldownUntilMs(Number(saved.cooldownUntilMs) || 0);
      setExpiresAtMs(Number(saved.expiresAtMs) || 0);
      setStep(2);
    } catch {
      // Ignore
    }
  }, []);

  // Tick timer every second when on Step 2 with active countdown
  useEffect(() => {
    if (otpCooldown <= 0 && otpExpiresLeft <= 0) return;
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown > 0, otpExpiresLeft > 0]);

  // Auto-focus first OTP box on entering Step 2
  useEffect(() => {
    if (step === 2) {
      const t = setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 80);
      return () => clearTimeout(t);
    }
  }, [step]);

  const handleEmailChange = (val) => {
    setEmail(val);
    setError('');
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
  };

  // Request OTP (used both on Step 1 "Lanjut" and Step 2 "Kirim Ulang")
  const requestOtp = async (isResend = false) => {
    setError('');
    if (!isCampusEmailValid) {
      setError('Gunakan email kampus @student.polinela.ac.id atau @polinela.ac.id.');
      return;
    }

    setOtpSending(true);
    try {
      const res = await apiClient.auth.sendRegisterOtp(cleanEmail);
      const now = Date.now();
      const cooldownSec = Number(res?.data?.cooldown_seconds) || 60;
      const expiresSec = Number(res?.data?.expires_in_seconds) || 600;
      const nextCooldownUntil = now + cooldownSec * 1000;
      const nextExpiresAt = res?.data?.expires_at
        ? new Date(res.data.expires_at).getTime()
        : now + expiresSec * 1000;

      setNowTick(now);
      setCooldownUntilMs(nextCooldownUntil);
      setExpiresAtMs(nextExpiresAt);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpSuccessFlash(false);

      if (isStudentEmail) {
        setCategory('mahasiswa');
        const prefix = cleanEmail.split('@')[0];
        if (/^[0-9]{8,12}$/.test(prefix) && !identityNumber) {
          setIdentityNumber(prefix);
        }
      } else {
        setCategory('karyawan');
      }

      saveStoredSession({
        email: cleanEmail,
        cooldownUntilMs: nextCooldownUntil,
        expiresAtMs: nextExpiresAt
      });

      setStep(2);
      if (isResend) {
        setTimeout(() => otpInputRefs.current[0]?.focus(), 60);
      }
    } catch (err) {
      const errData = err?.response?.data;
      const retrySec = Number(errData?.retry_after_seconds || 0);
      if (retrySec > 0) {
        const now = Date.now();
        const nextCooldownUntil = now + retrySec * 1000;
        setNowTick(now);
        setCooldownUntilMs(nextCooldownUntil);
        if (errData?.code === 'OTP_COOLDOWN' && step === 1) {
          // Existing OTP still valid — let user go directly to Step 2
          setStep(2);
        }
      }
      setError(getErrorMessage(err));
    } finally {
      setOtpSending(false);
    }
  };

  const handleStep1Submit = (e) => {
    e.preventDefault();
    requestOtp(false);
  };

  // Auto-verify when all 6 boxes are filled
  const verifyOtpString = async (codeStr) => {
    if (verifyingLockRef.current || codeStr.length !== 6) return;
    if (isOtpExpired) {
      setError('Kode sudah kedaluwarsa. Klik Kirim Ulang Kode.');
      return;
    }

    verifyingLockRef.current = true;
    setOtpVerifying(true);
    setError('');

    try {
      const res = await apiClient.auth.verifyRegisterOtp(cleanEmail, codeStr);
      const token = res?.data?.email_verification_token;
      if (token) {
        setEmailVerificationToken(token);
        setOtpSuccessFlash(true);
        clearStoredSession();
        setTimeout(() => {
          setOtpSuccessFlash(false);
          setStep(3);
        }, 450);
      }
    } catch (err) {
      setError(getErrorMessage(err));
      setOtpDigits(['', '', '', '', '', '']);
      setTimeout(() => otpInputRefs.current[0]?.focus(), 50);
    } finally {
      setOtpVerifying(false);
      verifyingLockRef.current = false;
    }
  };

  const handleOtpInputChange = (index, rawValue) => {
    if (otpVerifying || otpSuccessFlash || isOtpExpired) return;
    const onlyDigits = String(rawValue || '').replace(/\D/g, '');
    setError('');

    if (!onlyDigits) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    // Handle paste or OS autofill into a single box
    if (onlyDigits.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6; i++) {
        if (i >= index && onlyDigits[i - index]) {
          next[i] = onlyDigits[i - index];
        } else if (index === 0 && onlyDigits[i]) {
          next[i] = onlyDigits[i];
        }
      }
      setOtpDigits(next);
      const lastFilled = Math.min(5, index + onlyDigits.length - 1);
      otpInputRefs.current[lastFilled]?.focus();
      const joined = next.join('');
      if (joined.length === 6) {
        verifyOtpString(joined);
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = onlyDigits;
    setOtpDigits(next);

    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }

    const joined = next.join('');
    if (joined.length === 6) {
      verifyOtpString(joined);
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (!otpDigits[index] && index > 0) {
        e.preventDefault();
        const next = [...otpDigits];
        next[index - 1] = '';
        setOtpDigits(next);
        otpInputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    if (otpVerifying || otpSuccessFlash || isOtpExpired) return;
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    setError('');
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    const focusIdx = Math.min(5, pasted.length - 1);
    otpInputRefs.current[focusIdx]?.focus();
    if (pasted.length === 6) {
      verifyOtpString(pasted);
    }
  };

  const handleBackToEmail = () => {
    setError('');
    setOtpDigits(['', '', '', '', '', '']);
    setEmailVerificationToken('');
    setCooldownUntilMs(0);
    setExpiresAtMs(0);
    clearStoredSession();
    setStep(1);
  };

  // Step 3 -> Step 4 validation
  const handleStep3Submit = (e) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }

    const cleanPhone = (whatsapp || '').replace(/\D/g, '');
    if (!/^(08|628)[0-9]{8,12}$/.test(cleanPhone)) {
      setError('Nomor WhatsApp tidak valid (contoh: 081234567890).');
      return;
    }

    const cleanId = (identityNumber || '').trim();
    if (category === 'mahasiswa' && !/^[0-9]{8,12}$/.test(cleanId)) {
      setError('NPM harus berupa 8–12 digit angka.');
      return;
    }
    if (category === 'karyawan' && !/^[A-Za-z0-9.\-\s]{6,20}$/.test(cleanId)) {
      setError('NIP / ID Pegawai harus berupa 6–20 karakter.');
      return;
    }

    setStep(4);
  };

  // Step 4 -> Final Register
  const handleFinalSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Kata sandi minimal 8 karakter.');
      return;
    }
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError('Kata sandi harus mengandung huruf dan angka.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    if (!agreeTerms) {
      setError('Centang persetujuan ketentuan terlebih dahulu.');
      return;
    }
    if (!emailVerificationToken) {
      setError('Sesi verifikasi email habis. Ulangi dari awal.');
      setStep(1);
      return;
    }

    setLoading(true);
    try {
      const cleanPhone = (whatsapp || '').replace(/\D/g, '');
      const formData = new FormData();
      formData.append('name', name.trim());
      formData.append('username', cleanEmail.split('@')[0]);
      formData.append('email', cleanEmail);
      formData.append('whatsapp', cleanPhone);
      formData.append('category', category);
      formData.append('identity_number', identityNumber.trim());
      formData.append('password', password);
      formData.append('email_verification_token', emailVerificationToken);

      await register(formData);
      clearStoredSession();

      if (redirectUrl) {
        navigate(redirectUrl);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      const code = err?.response?.data?.code;
      setError(getErrorMessage(err));
      if (code && code.startsWith('EMAIL_VERIFICATION')) {
        setStep(1);
      }
    } finally {
      setLoading(false);
    }
  };

  const hasMinLength = password.length >= 8;
  const hasLetterAndDigit = /[A-Za-z]/.test(password) && /[0-9]/.test(password);

  const headerMeta = {
    1: {
      title: 'Daftar Akun',
      subtitle: 'Masukkan email kampus Polinela Anda'
    },
    2: {
      title: 'Verifikasi Kode',
      subtitle: 'Masukkan 6 digit kode dari email Anda'
    },
    3: {
      title: 'Data Diri',
      subtitle: 'Lengkapi identitas akun Anda'
    },
    4: {
      title: 'Buat Kata Sandi',
      subtitle: 'Langkah terakhir untuk membuat akun'
    }
  }[step];

  return (
    <AuthLayout
      title={headerMeta.title}
      subtitle={headerMeta.subtitle}
      badge={`LANGKAH ${step} DARI 4`}
      className="max-w-[460px]"
    >
      {/* Clean 4-Step Progress Bar */}
      <div className="mb-5">
        <div className="grid grid-cols-4 gap-1.5">
          {STEPS.map((s) => {
            const isDone = step > s.id;
            const isActive = step === s.id;
            return (
              <div key={s.id} className="space-y-1">
                <div
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    isDone
                      ? 'bg-[#12A150]'
                      : isActive
                        ? 'bg-[#0F7D55]'
                        : 'bg-slate-200'
                  }`}
                />
                <div
                  className={`text-[10px] font-mono uppercase tracking-wider text-center font-bold ${
                    isActive
                      ? 'text-[#0F7D55]'
                      : isDone
                        ? 'text-emerald-700'
                        : 'text-slate-400'
                  }`}
                >
                  {s.label}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-[12px] bg-rose-50 border border-rose-200 text-[var(--danger)] text-xs font-medium flex items-start gap-2 animate-in fade-in duration-150">
          <span className="text-sm leading-none shrink-0">⚠</span>
          <span>{error}</span>
        </div>
      )}

      {/* ==================== STEP 1: EMAIL KAMPUS ==================== */}
      {step === 1 && (
        <form onSubmit={handleStep1Submit} className="space-y-4 animate-in fade-in duration-200">
          <div className="px-3.5 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-900">
              Masyarakat Umum? Pesan tanpa akun.
            </span>
            <Link
              to="/booking"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0F7D55] hover:bg-[#0B6644] text-white font-bold text-xs shrink-0 transition-colors"
            >
              <span>Booking Umum</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <Input
            label="Email Kampus Polinela"
            type="email"
            required
            autoFocus
            placeholder="npm@student.polinela.ac.id"
            icon={Mail}
            value={email}
            onChange={(e) => handleEmailChange(e.target.value)}
            hint="Gunakan @student.polinela.ac.id atau @polinela.ac.id"
          />

          {isCampusEmailValid && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Terdeteksi sebagai {isStudentEmail ? 'Mahasiswa Polinela' : 'Karyawan / Dosen Polinela'}</span>
            </div>
          )}

          <Button
            type="submit"
            variant="accent"
            size="lg"
            block
            loading={otpSending}
            disabled={!isCampusEmailValid || otpSending}
            iconRight={<ArrowRight className="w-4 h-4" />}
          >
            Lanjut
          </Button>

          <div className="pt-4 text-center border-t border-[var(--line)]">
            <p className="text-xs text-[var(--ink-2)]">
              Sudah punya akun?{' '}
              <Link
                to="/login"
                className="font-bold text-[var(--accent-strong)] hover:underline"
              >
                Masuk
              </Link>
            </p>
          </div>
        </form>
      )}

      {/* ==================== STEP 2: KODE OTP 6 KOTAK (FULL FOCUS) ==================== */}
      {step === 2 && (
        <div className="space-y-5 animate-in fade-in duration-200">
          <div className="text-center space-y-1">
            <p className="text-xs text-[var(--ink-2)]">
              Kode 6 digit telah dikirim ke
            </p>
            <div className="font-mono text-sm font-bold text-[var(--ink)] break-all">
              {cleanEmail}
            </div>
          </div>

          {/* 6 Separate OTP Boxes */}
          <div className="space-y-3">
            <div
              className="flex items-center justify-center gap-2 sm:gap-2.5"
              onPaste={handleOtpPaste}
            >
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={1}
                  disabled={otpVerifying || otpSuccessFlash || isOtpExpired}
                  value={digit}
                  onChange={(e) => handleOtpInputChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  aria-label={`Digit kode ${idx + 1}`}
                  className={`w-11 h-12 sm:w-12 sm:h-14 rounded-2xl border-2 text-center font-mono text-xl sm:text-2xl font-extrabold outline-none transition-all duration-150 ${
                    otpSuccessFlash
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                      : isOtpExpired
                        ? 'border-rose-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                        : digit
                          ? 'border-[#12A150] bg-emerald-50/40 text-[var(--ink)] shadow-xs'
                          : 'border-[var(--line-strong)] bg-white text-[var(--ink)] focus:border-[#12A150] focus:ring-4 focus:ring-emerald-500/15'
                  }`}
                />
              ))}
            </div>

            {/* Auto-Verify Status */}
            {otpVerifying && (
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#0F7D55]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memverifikasi kode...</span>
              </div>
            )}

            {otpSuccessFlash && (
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                <span>Kode benar! Melanjutkan...</span>
              </div>
            )}

            {/* Validity Countdown Pill */}
            {!otpSuccessFlash && expiresAtMs > 0 && (
              <div className="flex justify-center">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-[11px] font-bold border ${
                    isOtpExpired
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : otpExpiresLeft <= 120
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{isOtpExpired ? 'Kode kedaluwarsa' : `Berlaku ${formatClock(otpExpiresLeft)}`}</span>
                </span>
              </div>
            )}
          </div>

          {/* Resend Control */}
          <div className="p-3.5 rounded-2xl bg-[var(--paper-2)] border border-[var(--line)] text-center space-y-2">
            <p className="text-[11px] text-[var(--ink-3)]">
              Belum masuk? Cek folder <strong>Spam</strong> di email Anda.
            </p>
            {otpCooldown > 0 ? (
              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-slate-600">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>Kirim ulang dalam {formatWaitLabel(otpCooldown)}</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={otpSending}
                onClick={() => requestOtp(true)}
                className="inline-flex items-center gap-1.5 font-bold text-xs text-[#0F7D55] hover:text-[#0A5C3E] hover:underline disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${otpSending ? 'animate-spin' : ''}`} />
                <span>{otpSending ? 'Mengirim ulang...' : 'Kirim Ulang Kode'}</span>
              </button>
            )}
          </div>

          <div className="text-center pt-1">
            <button
              type="button"
              onClick={handleBackToEmail}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Ubah email</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== STEP 3: DATA DIRI ==================== */}
      {step === 3 && (
        <form onSubmit={handleStep3Submit} className="space-y-4 animate-in fade-in duration-200">
          <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">{cleanEmail}</span>
          </div>

          <Input
            label="Nama Lengkap"
            type="text"
            required
            autoFocus
            placeholder="Nama lengkap sesuai identitas"
            icon={User}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
          />

          <Input
            label="Nomor WhatsApp"
            type="tel"
            required
            placeholder="081234567890"
            icon={Phone}
            value={whatsapp}
            onChange={(e) => {
              setWhatsapp(e.target.value.replace(/\D/g, ''));
              setError('');
            }}
          />

          {isStaffEmail && (
            <Select
              label="Kategori"
              required
              options={[
                { value: 'karyawan', label: 'Karyawan / Dosen Polinela' },
                { value: 'mahasiswa', label: 'Mahasiswa Polinela' }
              ]}
              value={category}
              onChange={(val) => setCategory(val)}
            />
          )}

          <Input
            label={category === 'mahasiswa' ? 'NPM' : 'NIP / ID Pegawai'}
            type="text"
            required
            placeholder={category === 'mahasiswa' ? 'Contoh: 21753000' : 'Contoh: 198805120001'}
            icon={FileText}
            value={identityNumber}
            onChange={(e) => {
              setIdentityNumber(e.target.value);
              setError('');
            }}
          />

          <Button
            type="submit"
            variant="accent"
            size="lg"
            block
            iconRight={<ArrowRight className="w-4 h-4" />}
          >
            Lanjut Buat Sandi
          </Button>
        </form>
      )}

      {/* ==================== STEP 4: BUAT KATA SANDI ==================== */}
      {step === 4 && (
        <form onSubmit={handleFinalSubmit} className="space-y-4 animate-in fade-in duration-200">
          <Input
            label="Kata Sandi"
            type={showPassword ? 'text' : 'password'}
            required
            autoFocus
            placeholder="Minimal 8 karakter"
            icon={Lock}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError('');
            }}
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

          <Input
            label="Konfirmasi Kata Sandi"
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="Ulangi kata sandi"
            icon={Lock}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              setError('');
            }}
          />

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className={`px-2.5 py-1 rounded-full border ${hasMinLength ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
              {hasMinLength ? '✓' : '•'} Min. 8 karakter
            </span>
            <span className={`px-2.5 py-1 rounded-full border ${hasLetterAndDigit ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
              {hasLetterAndDigit ? '✓' : '•'} Kombinasi huruf &amp; angka
            </span>
          </div>

          <div className="pt-1 flex items-start gap-2.5">
            <input
              type="checkbox"
              id="agreeTerms"
              checked={agreeTerms}
              onChange={(e) => setAgreeTerms(e.target.checked)}
              className="mt-0.5 rounded border-[var(--line-strong)] text-[var(--accent-strong)] focus:ring-[var(--accent-strong)]"
            />
            <label htmlFor="agreeTerms" className="text-xs text-[var(--ink-2)] leading-relaxed cursor-pointer select-none">
              Saya menyetujui ketentuan layanan Mini Soccer Politeknik Negeri Lampung.
            </label>
          </div>

          <Button
            type="submit"
            variant="accent"
            size="lg"
            block
            loading={loading}
            iconRight={<ArrowRight className="w-4 h-4" />}
          >
            Buat Akun
          </Button>

          <div className="text-center pt-1">
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep(3);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Data Diri</span>
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}

export default RegisterPage;
