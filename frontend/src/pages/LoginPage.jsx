import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../utils/errorMessage';
import { Mail, Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const queryParams = new URLSearchParams(location.search);
  const redirectUrl = queryParams.get('redirect') || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await login({
        emailOrUsername: identifier,
        password,
      });

      const user = res?.user || res?.data?.user;
      const userRole = user?.role;
      const mustChangePwd = Boolean(res?.must_change_password || user?.must_change_password);

      if (mustChangePwd) {
        if (userRole === 'admin' || userRole === 'superadmin') {
          navigate('/admin/profil', { replace: true });
        } else {
          navigate('/dashboard/profil?tab=security', { replace: true });
        }
        return;
      }

      // Validate redirectUrl to avoid landing on 404
      const isValidRedirect = redirectUrl && 
        redirectUrl.startsWith('/') && 
        !redirectUrl.startsWith('/login') && 
        !redirectUrl.startsWith('/daftar') &&
        redirectUrl !== '/undefined' &&
        redirectUrl !== '/null';

      if (isValidRedirect) {
        navigate(redirectUrl);
      } else if (userRole === 'superadmin') {
        navigate('/superadmin');
      } else if (userRole === 'admin') {
        navigate('/admin');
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
      title="Masuk ke Akun"
      subtitle="Masuk dengan akun Polinela Anda"
      badge="PORTAL MASUK"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3.5 rounded-[12px] bg-rose-50 border border-rose-200 text-[var(--danger)] text-xs font-medium flex items-start gap-2">
            <span className="text-sm leading-none shrink-0">⚠</span>
            <span>{error}</span>
          </div>
        )}

        <Input
          label="Email, Username, atau NPM/NIP"
          type="text"
          required
          placeholder="Contoh: npm@student.polinela.ac.id"
          icon={Mail}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />

        <Input
          label="Kata Sandi"
          type={showPassword ? 'text' : 'password'}
          required
          placeholder="••••••••"
          icon={Lock}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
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

        <div className="flex items-center justify-end -mt-1">
          <Link
            to="/lupa-password"
            className="text-xs font-semibold text-[var(--accent-strong)] hover:underline"
          >
            Lupa kata sandi?
          </Link>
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
            Masuk Sekarang
          </Button>
        </div>

        <div className="pt-4 text-center border-t border-[var(--line)]">
          <p className="text-xs text-[var(--ink-2)]">
            Belum memiliki akun?{' '}
            <Link
              to="/daftar"
              className="font-bold text-[var(--accent-strong)] hover:underline"
            >
              Daftar di sini
            </Link>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}
