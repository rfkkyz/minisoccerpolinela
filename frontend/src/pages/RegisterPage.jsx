import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../utils/errorMessage';
import { 
  User, Mail, Phone, Lock, Eye, EyeOff, ArrowRight, 
  FileText, CheckCircle2 
} from 'lucide-react';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';
import { FileUpload } from '../components/ui/FileUpload';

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
  const [identityFile, setIdentityFile] = useState(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const categoryOptions = [
    { value: 'mahasiswa', label: 'Mahasiswa Polinela (@student.polinela.ac.id)' },
    { value: 'karyawan', label: 'Karyawan / Dosen Polinela (@polinela.ac.id)' }
  ];

  const handleEmailChange = (val) => {
    setEmail(val);
    const lower = val.trim().toLowerCase();
    if (lower.endsWith('@student.polinela.ac.id')) {
      setCategory('mahasiswa');
    } else if (lower.endsWith('@polinela.ac.id')) {
      setCategory('karyawan');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const lowerEmail = (email || '').trim().toLowerCase();
    const isCampusEmail =
      lowerEmail.endsWith('@student.polinela.ac.id') || lowerEmail.endsWith('@polinela.ac.id');
    if (!isCampusEmail) {
      setError(
        'Pendaftaran akun khusus Civitas Polinela menggunakan email kampus (@student.polinela.ac.id atau @polinela.ac.id). Untuk masyarakat Umum, silakan klik tombol "Booking Langsung Tanpa Akun" di atas.'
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
      if (!cleanId || !identityFile) {
        setError(`Kategori ${category === 'mahasiswa' ? 'Mahasiswa' : 'Karyawan'} wajib mengisi nomor identitas (NPM/NIP) dan mengunggah kartu.`);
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
      formData.append('email', email);
      formData.append('whatsapp', cleanPhone);
      formData.append('category', category);
      formData.append('password', password);

      if (category !== 'umum') {
        formData.append('identity_number', identityNumber.trim());
        if (identityFile) {
          formData.append('identity_card', identityFile);
        }
      }

      await register(formData);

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
      subtitle="Khusus email kampus @student.polinela.ac.id / @polinela.ac.id"
      badge="CIVITAS POLINELA"
      className="max-w-[540px]"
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

        <Input
          label="Nama Lengkap"
          type="text"
          required
          placeholder="Rifki Rangga Saputra"
          icon={User}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Email Kampus Polinela"
            type="email"
            required
            placeholder="npm@student.polinela.ac.id"
            icon={Mail}
            value={email}
            onChange={(e) => handleEmailChange(e.target.value)}
            hint="Wajib @student.polinela.ac.id atau @polinela.ac.id"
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

        <Select
          label="Kategori Akun"
          required
          options={categoryOptions}
          value={category}
          onChange={(val) => setCategory(val)}
        />

        {category !== 'umum' && (
          <div className="p-4 rounded-[16px] bg-[var(--surface-tint)] border border-[var(--line-strong)] space-y-3 animate-in fade-in duration-200">
            <div className="text-xs font-mono font-semibold text-[var(--accent-strong)] uppercase">
              Verifikasi {category === 'mahasiswa' ? 'Mahasiswa (KTM / NPM)' : 'Karyawan (ID Card / NIP)'}
            </div>

            <Input
              label={category === 'mahasiswa' ? 'NPM (Nomor Pokok Mahasiswa)' : 'NIP / NIK Karyawan'}
              type="text"
              required
              placeholder="Contoh: 21753000"
              icon={FileText}
              value={identityNumber}
              onChange={(e) => setIdentityNumber(e.target.value)}
            />

            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)] mb-1.5">
                Unggah Foto Kartu Identitas (KTM / Kartu Pegawai) *
              </label>
              <FileUpload
                accept="image/*,application/pdf"
                maxSizeMB={3}
                selectedFile={identityFile}
                onFileSelected={(file) => setIdentityFile(file)}
              />
            </div>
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
