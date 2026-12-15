import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail, Lock, Eye, EyeOff, ArrowRight, ArrowLeft,
  CheckCircle2, AlertCircle, RefreshCw, Clock, Loader2, MessageSquare
} from 'lucide-react';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { apiClient } from '../api';
import { getErrorMessage } from '../utils/errorMessage';

const RESET_STEPS = [
  { id: 1, label: 'Akun' },
  { id: 2, label: 'Kode' },
  { id: 3, label: 'Sandi Baru' }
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

export default function ForgotPasswordPage() {
  const navigate = useNavigate();

  // Steps: 1 = Identifier, 2 = 6-Box OTP, 3 = New Password, 4 = Success
  const [step, setStep] = useState(1);

  const [identifier, setIdentifier] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');

  // Step 2: 6-Box OTP
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpSuccessFlash, setOtpSuccessFlash] = useState(false);
  const [cooldownUntilMs, setCooldownUntilMs] = useState(0);
  const [expiresAtMs, setExpiresAtMs] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const otpInputRefs = useRef([]);
  const verifyingLockRef = useRef(false);

  // Step 3: New Password
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [adminWa, setAdminWa] = useState('6285832303702');

  const otpCooldown = cooldownUntilMs > nowTick ? Math.ceil((cooldownUntilMs - nowTick) / 1000) : 0;
  const otpExpiresLeft = expiresAtMs > nowTick ? Math.ceil((expiresAtMs - nowTick) / 1000) : 0;
  const isOtpExpired = step === 2 && expiresAtMs > 0 && otpExpiresLeft === 0;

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

  useEffect(() => {
    if (otpCooldown <= 0 && otpExpiresLeft <= 0) return;
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [otpCooldown > 0, otpExpiresLeft > 0]);

  useEffect(() => {
    if (step === 2) {
      const t = setTimeout(() => otpInputRefs.current[0]?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [step]);

  const requestResetOtp = async (isResend = false) => {
    setError('');
    const cleanId = identifier.trim();
    if (!cleanId) {
      setError('Masukkan email kampus atau NPM/NIP Anda.');
      return;
    }

    setOtpSending(true);
    try {
      const res = await apiClient.auth.forgotPassword({ identifier: cleanId });
      const now = Date.now();
      const cooldownSec = Number(res?.data?.cooldown_seconds) || 60;
      const expiresSec = Number(res?.data?.expires_in_seconds) || 600;
      setNowTick(now);
      setMaskedEmail(res?.data?.masked_email || cleanId);
      setCooldownUntilMs(now + cooldownSec * 1000);
      setExpiresAtMs(
        res?.data?.expires_at ? new Date(res.data.expires_at).getTime() : now + expiresSec * 1000
      );
      setOtpDigits(['', '', '', '', '', '']);
      setOtpSuccessFlash(false);
      setStep(2);
      if (isResend) {
        setTimeout(() => otpInputRefs.current[0]?.focus(), 60);
      }
    } catch (err) {
      const errData = err?.response?.data;
      const retrySec = Number(errData?.retry_after_seconds || 0);
      if (retrySec > 0) {
        const now = Date.now();
        setNowTick(now);
        setCooldownUntilMs(now + retrySec * 1000);
        if (errData?.masked_email) setMaskedEmail(errData.masked_email);
        if (errData?.code === 'OTP_COOLDOWN' && step === 1) setStep(2);
      }
      setError(getErrorMessage(err));
    } finally {
      setOtpSending(false);
    }
  };

  const handleStep1Submit = (e) => {
    e.preventDefault();
    requestResetOtp(false);
  };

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
      const res = await apiClient.auth.verifyForgotPasswordOtp({
        identifier: identifier.trim(),
        otp: codeStr
      });
      if (res?.reset_token) {
        setResetToken(res.reset_token);
        setOtpSuccessFlash(true);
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

    if (onlyDigits.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6; i++) {
        if (i >= index && onlyDigits[i - index]) next[i] = onlyDigits[i - index];
        else if (index === 0 && onlyDigits[i]) next[i] = onlyDigits[i];
      }
      setOtpDigits(next);
      otpInputRefs.current[Math.min(5, index + onlyDigits.length - 1)]?.focus();
      const joined = next.join('');
      if (joined.length === 6) verifyOtpString(joined);
      return;
    }

    const next = [...otpDigits];
    next[index] = onlyDigits;
    setOtpDigits(next);
    if (index < 5) otpInputRefs.current[index + 1]?.focus();

    const joined = next.join('');
    if (joined.length === 6) verifyOtpString(joined);
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      e.preventDefault();
      const next = [...otpDigits];
      next[index - 1] = '';
      setOtpDigits(next);
      otpInputRefs.current[index - 1]?.focus();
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
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setOtpDigits(next);
    otpInputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
    if (pasted.length === 6) verifyOtpString(pasted);
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');

    if (newPassword.length < 8) {
      setError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError('Kata sandi harus mengandung huruf dan angka.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      await apiClient.auth.resetPassword({
        reset_token: resetToken,
        new_password: newPassword
      });
      setStep(4);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const waHelpMessage = encodeURIComponent(
    `Halo Pengelola PoliSoccer Polinela, saya butuh bantuan reset sandi akun (${identifier || '-'}).`
  );

  const hasMinLength = newPassword.length >= 8;
  const hasLetterAndDigit = /[A-Za-z]/.test(newPassword) && /[0-9]/.test(newPassword);

  const headerMeta = {
    1: { title: 'Lupa Kata Sandi', subtitle: 'Masukkan email kampus atau NPM/NIP Anda' },
    2: { title: 'Verifikasi Kode', subtitle: 'Masukkan 6 digit kode dari email Anda' },
    3: { title: 'Kata Sandi Baru', subtitle: 'Buat kata sandi baru untuk akun Anda' },
    4: { title: 'Sandi Diperbarui', subtitle: 'Anda sudah dapat masuk dengan sandi baru' }
  }[step];

  return (
    <AuthLayout
      title={headerMeta.title}
      subtitle={headerMeta.subtitle}
      badge={step <= 3 ? `LANGKAH ${step} DARI 3` : 'SELESAI'}
      className="max-w-[460px]"
    >
      {step <= 3 && (
        <div className="mb-5 grid grid-cols-3 gap-1.5">
          {RESET_STEPS.map((s) => (
            <div key={s.id} className="space-y-1">
              <div
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  step > s.id ? 'bg-[#12A150]' : step === s.id ? 'bg-[#0F7D55]' : 'bg-slate-200'
                }`}
              />
              <div
                className={`text-[10px] font-mono uppercase tracking-wider text-center font-bold ${
                  step === s.id ? 'text-[#0F7D55]' : step > s.id ? 'text-emerald-700' : 'text-slate-400'
                }`}
              >
                {s.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 rounded-[12px] bg-rose-50 border border-rose-200 text-[var(--danger)] text-xs font-medium flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: IDENTIFIER */}
      {step === 1 && (
        <form onSubmit={handleStep1Submit} className="space-y-4 animate-in fade-in duration-200">
          <Input
            label="Email Kampus, NPM/NIP, atau Email Super Admin"
            type="text"
            required
            autoFocus
            placeholder="npm@student.polinela.ac.id / ali@minsoc.polinela"
            icon={Mail}
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              setError('');
            }}
            hint="Civitas: OTP dikirim ke email kampus. Super Admin: OTP dikirim ke email pemulihan resmi. Admin: hubungi Super Admin."
          />

          <Button
            type="submit"
            variant="accent"
            size="lg"
            block
            loading={otpSending}
            disabled={!identifier.trim() || otpSending}
            iconRight={<ArrowRight className="w-4 h-4" />}
          >
            Kirim Kode
          </Button>

          <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between gap-2 text-xs">
            <Link
              to="/login"
              className="inline-flex items-center gap-1 font-semibold text-[var(--ink-2)] hover:text-[var(--ink)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali masuk</span>
            </Link>
            <a
              href={`https://wa.me/${adminWa}?text=${waHelpMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-[#0F7D55] hover:underline"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Bantuan WA</span>
            </a>
          </div>
        </form>
      )}

      {/* STEP 2: 6-BOX OTP */}
      {step === 2 && (
        <div className="space-y-5 animate-in fade-in duration-200">
          <div className="text-center space-y-1">
            <p className="text-xs text-[var(--ink-2)]">Kode 6 digit telah dikirim ke</p>
            <div className="font-mono text-sm font-bold text-[var(--ink)] break-all">
              {maskedEmail}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-center gap-2 sm:gap-2.5" onPaste={handleOtpPaste}>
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
                          ? 'border-[#12A150] bg-emerald-50/40 text-[var(--ink)]'
                          : 'border-[var(--line-strong)] bg-white text-[var(--ink)] focus:border-[#12A150] focus:ring-4 focus:ring-emerald-500/15'
                  }`}
                />
              ))}
            </div>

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
                onClick={() => requestResetOtp(true)}
                className="inline-flex items-center gap-1.5 font-bold text-xs text-[#0F7D55] hover:underline disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${otpSending ? 'animate-spin' : ''}`} />
                <span>{otpSending ? 'Mengirim ulang...' : 'Kirim Ulang Kode'}</span>
              </button>
            )}
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                setError('');
                setOtpDigits(['', '', '', '', '', '']);
                setStep(1);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Ganti akun</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: NEW PASSWORD */}
      {step === 3 && (
        <form onSubmit={handleResetPassword} className="space-y-4 animate-in fade-in duration-200">
          <Input
            label="Kata Sandi Baru"
            type={showPassword ? 'text' : 'password'}
            required
            autoFocus
            placeholder="Minimal 8 karakter"
            icon={Lock}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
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
            label="Konfirmasi Kata Sandi Baru"
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="Ulangi kata sandi baru"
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

          <Button
            type="submit"
            variant="accent"
            size="lg"
            block
            loading={loading}
            iconRight={<ArrowRight className="w-4 h-4" />}
          >
            Simpan Sandi Baru
          </Button>
        </form>
      )}

      {/* STEP 4: SUCCESS */}
      {step === 4 && (
        <div className="text-center space-y-5 py-2 animate-in fade-in duration-200">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <p className="text-xs text-[var(--ink-2)] leading-relaxed">
            Kata sandi akun Anda berhasil diperbarui. Silakan masuk kembali menggunakan kata sandi baru.
          </p>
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
      )}
    </AuthLayout>
  );
}
