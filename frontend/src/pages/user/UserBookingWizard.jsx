import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { userMenuItems } from './userMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah, formatDate, formatDateIndo } from '../../utils/format';
import { getErrorMessage } from '../../utils/errorMessage';
import { downloadReceiptPhoto } from '../../utils/receiptImage';
import { 
  Calendar as CalendarIcon, Clock, Lock, ShieldCheck, ArrowRight, 
  ArrowLeft, CheckCircle2, AlertCircle, Copy, Check, ChevronLeft, ChevronRight,
  Sun, Moon, Sparkles, MapPin, Check as CheckIcon, Info, MessageCircle, Send, QrCode,
  Users, UserPlus, X, Search, Bookmark, ImageDown
} from 'lucide-react';
import { Countdown } from '../../components/ui/Countdown';
import { Stepper } from '../../components/ui/Stepper';
import { FileUpload } from '../../components/ui/FileUpload';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { TiltCard } from '../../components/ui/tilt-card';
import { QRISCard } from '../../components/ui/QRISCard';
import confetti from 'canvas-confetti';

export function UserBookingWizard({ guestMode = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const isGuest = !user || guestMode && !user;

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  // Parse query params
  const queryParams = new URLSearchParams(location.search);
  const initialFieldId = queryParams.get('field_id') ? Number(queryParams.get('field_id')) : 1;
  const initialDate = queryParams.get('date') || todayStr;
  const initialHour = queryParams.get('start_hour') ? Number(queryParams.get('start_hour')) : 8;
  const initialDuration = queryParams.get('duration') ? Number(queryParams.get('duration')) : 2;

  // Wizard Step: 1 | 2 | 3 | 4
  const [currentStep, setCurrentStep] = useState(1);

  // Form State
  const [fields, setFields] = useState([]);
  const [selectedFieldId, setSelectedFieldId] = useState(initialFieldId);
  const [selectedDate, setSelectedDate] = useState(initialDate);

  // Calendar Month & Year
  const initialParsedDate = new Date(initialDate);
  const [currentYear, setCurrentYear] = useState(!isNaN(initialParsedDate.getTime()) ? initialParsedDate.getFullYear() : today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(!isNaN(initialParsedDate.getTime()) ? initialParsedDate.getMonth() + 1 : today.getMonth() + 1);

  const [monthStatus, setMonthStatus] = useState({});
  const [daySlots, setDaySlots] = useState([]);
  const [loadingDay, setLoadingDay] = useState(false);

  // Selected hour slots
  const [selectedHours, setSelectedHours] = useState(() => {
    return Array.from({ length: initialDuration }, (_, i) => initialHour + i);
  });

  // Selected Tariff Tier (defaults to user's category; guests always 'umum')
  const userCategory = user?.category || 'umum';
  const [tariffTier, setTariffTier] = useState(isGuest ? 'umum' : userCategory);
  const [customerName, setCustomerName] = useState(user?.full_name || user?.name || '');
  const [customerWhatsapp, setCustomerWhatsapp] = useState(user?.phone || user?.whatsapp || '');
  const requestedTier = queryParams.get('tier');
  const showTierNotice = requestedTier && user?.category && requestedTier.toLowerCase() !== user.category.toLowerCase();

  // Invite 4 Polinela Teammates (Total 5 Civitas for mahasiswa/karyawan)
  const isCampusTier = !isGuest && (tariffTier === 'mahasiswa' || tariffTier === 'karyawan');
  const [invitedMembers, setInvitedMembers] = useState([]);
  const [civitasQuery, setCivitasQuery] = useState('');
  const [civitasResults, setCivitasResults] = useState([]);
  const [searchingCivitas, setSearchingCivitas] = useState(false);
  const [savedTeamCount, setSavedTeamCount] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`polisoccer_fav_team_${user?.id || 'anon'}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setSavedTeamCount(parsed.length);
      }
    } catch {}
  }, [user?.id]);

  useEffect(() => {
    if (!isCampusTier || currentStep !== 2) return;
    let active = true;
    const timer = setTimeout(() => {
      setSearchingCivitas(true);
      apiClient.bookings
        .searchCivitas(civitasQuery, tariffTier)
        .then((res) => {
          if (active) setCivitasResults(Array.isArray(res.data) ? res.data : []);
        })
        .catch(() => {
          if (active) setCivitasResults([]);
        })
        .finally(() => {
          if (active) setSearchingCivitas(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isCampusTier, currentStep, civitasQuery, tariffTier]);

  const handleAddMember = (member) => {
    if (invitedMembers.some((m) => m.id === member.id)) return;
    setInvitedMembers((prev) => [...prev, member]);
  };

  const handleRemoveMember = (memberId) => {
    setInvitedMembers((prev) => prev.filter((m) => m.id !== memberId));
  };

  const handleSaveFavoriteTeam = () => {
    if (invitedMembers.length < 4) return;
    try {
      localStorage.setItem(`polisoccer_fav_team_${user?.id || 'anon'}`, JSON.stringify(invitedMembers));
      setSavedTeamCount(invitedMembers.length);
    } catch {}
  };

  const handleLoadFavoriteTeam = () => {
    try {
      const raw = localStorage.getItem(`polisoccer_fav_team_${user?.id || 'anon'}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setInvitedMembers(parsed);
      }
    } catch {}
  };

  useEffect(() => {
    if (user?.category) {
      setTariffTier(user.category);
    } else if (isGuest) {
      setTariffTier('umum');
    }
    if (user && !customerName) {
      setCustomerName(user.full_name || user.name || '');
    }
    if (user && !customerWhatsapp) {
      setCustomerWhatsapp(user.phone || user.whatsapp || '');
    }
  }, [user, isGuest]);

  // Lock State
  const [lockExpiresAt, setLockExpiresAt] = useState(null);
  const [isLocked, setIsLocked] = useState(false);
  const [lockedHours, setLockedHours] = useState([]);
  const [createdBookingData, setCreatedBookingData] = useState(null);

  // Payment Option State
  const [paymentType, setPaymentType] = useState('dp_50'); // 'dp_50' | 'full_100'
  const [proofFile, setProofFile] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // 1. Fetch Fields on Mount
  useEffect(() => {
    apiClient.public.fields()
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.fields) ? res.data.fields : [];
        if (list.length > 0) {
          setFields(list);
          if (!selectedFieldId) setSelectedFieldId(list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  // 2. Fetch Month Availability
  useEffect(() => {
    if (!selectedFieldId) return;
    apiClient.public.monthAvailability(selectedFieldId, currentYear, currentMonth)
      .then((res) => {
        const daysArr = Array.isArray(res.data?.days) ? res.data.days : [];
        if (daysArr.length > 0) {
          const map = {};
          daysArr.forEach((d) => { map[d.date] = d; });
          setMonthStatus(map);
        } else if (res.data) {
          setMonthStatus(res.data);
        }
      })
      .catch(() => {});
  }, [selectedFieldId, currentYear, currentMonth]);

  // 3. Fetch Day Slots when selectedDate or field changes
  useEffect(() => {
    if (!selectedFieldId || !selectedDate) return;
    setLoadingDay(true);
    apiClient.public.availability(selectedFieldId, selectedDate)
      .then((res) => {
        let slots = [];
        if (res.data && Array.isArray(res.data.slots)) {
          slots = res.data.slots;
        } else if (Array.isArray(res.data)) {
          slots = res.data;
        } else {
          slots = Array.from({ length: 18 }, (_, i) => ({
            hour: i + 6,
            status: 'available',
            label: `${String(i + 6).padStart(2, '0')}:00 - ${String(i + 7).padStart(2, '0')}:00`,
          }));
        }
        setDaySlots(slots);
        // Only adjust selected hours on Step 1 when slots are not locked yet
        if (currentStep === 1 && !isLocked) {
          setSelectedHours(prev => {
            const avail = slots.filter(s => s.status === 'available').map(s => s.hour);
            const valid = prev.filter(h => avail.includes(h));
            if (valid.length > 0) return valid;
            return avail.length > 0 ? [avail[0]] : [];
          });
        }
      })
      .catch(() => {
        const fallback = Array.from({ length: 18 }, (_, i) => ({
          hour: i + 6,
          status: 'available',
          label: `${String(i + 6).padStart(2, '0')}:00 - ${String(i + 7).padStart(2, '0')}:00`,
        }));
        setDaySlots(fallback);
      })
      .finally(() => setLoadingDay(false));
  }, [selectedFieldId, selectedDate, currentStep, isLocked]);

  // Month navigation
  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const firstDayIndex = new Date(currentYear, currentMonth - 1, 1).getDay(); // 0 is Sunday

  const activeField = useMemo(() => {
    return fields.find(f => f.id === Number(selectedFieldId)) || fields[0] || {
      name: 'Lapangan Mini Soccer Polinela',
      price_umum: 150000,
      price_mahasiswa: 100000,
      price_karyawan: 120000,
      price_umum_malam: 200000,
      price_mahasiswa_malam: 135000,
      price_karyawan_malam: 160000,
      night_start_hour: 15,
      discount_active: false,
      discount_percent: 0,
      discount_amount: 0,
      discount_label: '',
      prices: { umum: 150000, mahasiswa: 100000, karyawan: 120000 },
      prices_malam: { umum: 200000, mahasiswa: 135000, karyawan: 160000 }
    };
  }, [fields, selectedFieldId]);

  const dayStartHour = Number(activeField?.day_start_hour || 6);
  const nightStartHour = Number(activeField?.night_start_hour || 15);
  const closeHour = Number(activeField?.close_hour || 24);
  const adminWaNumber = (activeField?.admin_whatsapp || '6282188997766').replace(/\D/g, '').replace(/^0/, '62');

  // Helper to get raw & discounted hourly rate for a specific hour
  const getHourlyRateForSlot = (hour, tierParam) => {
    const tier = tierParam || tariffTier || 'umum';
    const isNight = Number(hour) >= nightStartHour;

    let raw = 150000;
    if (isNight) {
      if (activeField?.prices_malam && activeField.prices_malam[tier]) {
        raw = Number(activeField.prices_malam[tier]);
      } else if (activeField?.[`price_${tier}_malam`]) {
        raw = Number(activeField[`price_${tier}_malam`]);
      } else {
        raw = tier === 'mahasiswa' ? 135000 : tier === 'karyawan' ? 160000 : 200000;
      }
    } else {
      if (activeField?.prices && activeField.prices[tier]) {
        raw = Number(activeField.prices[tier]);
      } else if (activeField?.[`price_${tier}`]) {
        raw = Number(activeField[`price_${tier}`]);
      } else {
        raw = tier === 'mahasiswa' ? 100000 : tier === 'karyawan' ? 120000 : 150000;
      }
    }

    let finalPrice = raw;
    if (activeField?.discount_active) {
      const pct = Math.max(0, Math.min(95, Number(activeField.discount_percent) || 0));
      const amt = Math.max(0, Math.round(Number(activeField.discount_amount) || 0));
      if (pct > 0) finalPrice = Math.round(finalPrice * (100 - pct) / 100);
      if (amt > 0) finalPrice = Math.max(0, finalPrice - amt);
    }

    return { raw, final: finalPrice, isNight };
  };

  // Pricing Calculation (Per-Hour Day vs Night + Active Discount)
  const quote = useMemo(() => {
    const activeHours = selectedHours.length > 0 ? selectedHours : [8];
    const hours = activeHours.length;
    const tier = tariffTier || 'umum';

    let originalTotalPrice = 0;
    let totalPrice = 0;
    let dayHoursCount = 0;
    let nightHoursCount = 0;

    activeHours.forEach((h) => {
      const rate = getHourlyRateForSlot(h, tier);
      originalTotalPrice += rate.raw;
      totalPrice += rate.final;
      if (rate.isNight) nightHoursCount++;
      else dayHoursCount++;
    });

    const discountSaved = Math.max(0, originalTotalPrice - totalPrice);
    const pricePerHour = hours > 0 ? Math.round(totalPrice / hours) : 0;
    const dayRate = getHourlyRateForSlot(8, tier).final;
    const nightRate = getHourlyRateForSlot(nightStartHour, tier).final;

    const dpAmount = Math.round(totalPrice * 0.5);
    const payNow = paymentType === 'dp_50' ? dpAmount : totalPrice;
    const remainingAmount = totalPrice - payNow;

    return {
      hours,
      dayHoursCount,
      nightHoursCount,
      dayRate,
      nightRate,
      tariffTier: tier,
      pricePerHour,
      originalTotalPrice,
      discountSaved,
      totalPrice,
      payNow,
      dpAmount,
      remainingAmount
    };
  }, [activeField, selectedHours, tariffTier, paymentType, nightStartHour]);

  // Handle Hour toggle (consecutive up to 3 hours max)
  const toggleHour = (hour, status) => {
    if (status !== 'available') return;
    if (selectedHours.includes(hour)) {
      if (selectedHours.length > 1) {
        const min = Math.min(...selectedHours);
        const max = Math.max(...selectedHours);
        if (hour === min || hour === max) {
          setSelectedHours(selectedHours.filter(h => h !== hour));
        } else {
          // Deselected middle hour: keep only clicked hour to avoid non-consecutive gap
          setSelectedHours([hour]);
        }
      }
    } else {
      const min = Math.min(...selectedHours);
      const max = Math.max(...selectedHours);
      if (hour === min - 1 && selectedHours.length < 3) {
        setSelectedHours([hour, ...selectedHours].sort((a, b) => a - b));
      } else if (hour === max + 1 && selectedHours.length < 3) {
        setSelectedHours([...selectedHours, hour].sort((a, b) => a - b));
      } else {
        // Non-adjacent or limit reached: switch selection to clicked slot
        setSelectedHours([hour]);
      }
    }
  };

  // Lanjut ke Pembayaran & Mengunci Slot Otomatis
  const handleProceedToPayment = async () => {
    if (!selectedHours || selectedHours.length === 0) {
      setError('Silakan pilih setidaknya 1 slot jam terlebih dahulu.');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const minHour = Math.min(...selectedHours);
      const duration = selectedHours.length;

      const res = await apiClient.bookings.lock({
        field_id: selectedFieldId,
        date: selectedDate,
        start_hour: minHour,
        duration: duration,
        hours: selectedHours,
      });

      if (res.data?.expires_at) {
        setLockExpiresAt(res.data.expires_at);
        setIsLocked(true);
        setLockedHours([...selectedHours]);
        setCurrentStep(2);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // Kembali Ubah Jadwal (Lepaskan Kunci Slot)
  const handleBackToSchedule = async () => {
    const hoursToRelease = lockedHours.length > 0 ? lockedHours : selectedHours;
    try {
      await apiClient.bookings.releaseLock({
        field_id: selectedFieldId,
        date: selectedDate,
        hours: hoursToRelease,
      });
    } catch (_) {}
    setIsLocked(false);
    setLockExpiresAt(null);
    setLockedHours([]);
    setCurrentStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Copy Bank Account
  const handleCopy = () => {
    navigator.clipboard.writeText(bankInfo.account_number.replace(/-/g, ''));
    setCopiedAccount(true);
    setTimeout(() => setCopiedAccount(false), 2000);
  };

  // Final Submit Booking
  const handleFinalSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const hoursToSubmit = lockedHours.length > 0 ? lockedHours : selectedHours;
    if (!hoursToSubmit || hoursToSubmit.length === 0) {
      setError('Jadwal jam pemesanan belum ditentukan. Silakan kembali ke Langkah 1 untuk memilih jam.');
      return;
    }
    if (!selectedDate) {
      setError('Tanggal pemesanan belum ditentukan.');
      return;
    }

    const finalCustomerNameInput = (customerName || user?.full_name || user?.name || user?.username || '').trim();
    if (!finalCustomerNameInput) {
      setError('Nama Pemesan / Nama Tim wajib diisi.');
      return;
    }

    const cleanPhone = (customerWhatsapp || user?.phone || user?.whatsapp || '').replace(/\D/g, '');
    if (!cleanPhone) {
      setError('Nomor WhatsApp aktif wajib diisi untuk verifikasi booking & konfirmasi lapangan.');
      return;
    }
    if (!/^(08|628)[0-9]{8,12}$/.test(cleanPhone)) {
      setError('Nomor WhatsApp tidak valid. Format: 08xx atau 628xx (10-14 digit angka).');
      return;
    }

    if (isCampusTier && invitedMembers.length < 4) {
      setError(
        `Tarif ${tariffTier === 'mahasiswa' ? 'Mahasiswa' : 'Karyawan'} wajib mengundang minimal 4 teman berakun Polinela (total 5 Civitas termasuk Anda). Saat ini baru ${invitedMembers.length + 1}/5 orang.`
      );
      return;
    }

    if (!proofFile) {
      setError('Harap unggah struk / bukti pembayaran QRIS terlebih dahulu.');
      return;
    }

    setLoading(true);

    try {
      const uniqueHours = [...new Set(hoursToSubmit)].sort((a, b) => a - b);
      const minHour = Math.min(...uniqueHours);
      const duration = uniqueHours.length;

      const formData = new FormData();
      formData.append('field_id', selectedFieldId);
      formData.append('booking_date', selectedDate);
      formData.append('start_hour', minHour);
      formData.append('end_hour', minHour + duration);
      uniqueHours.forEach(h => {
        formData.append('hours[]', h);
      });
      formData.append('customer_name', finalCustomerNameInput);
      formData.append('whatsapp', cleanPhone);
      formData.append('tariff_tier', isGuest ? 'umum' : tariffTier);
      formData.append('payment_type', paymentType);

      if (isCampusTier) {
        formData.append('member_ids', JSON.stringify(invitedMembers.map((m) => m.id)));
      }

      if (proofFile) {
        formData.append('proof_of_payment', proofFile);
      }

      const res = await apiClient.bookings.reserve(formData);
      const bookingResult = res.data?.data || res.data?.booking || res.data || {};
      const finalCode = bookingResult.booking_code || `POL-${selectedDate.replace(/-/g, '').slice(2)}-${Math.floor(1000 + Math.random() * 9000)}`;
      const finalFieldName = activeField?.name || 'Lapangan Mini Soccer Polinela';
      const finalCustomerName = finalCustomerNameInput;
      const finalPaidAmount = bookingResult.pay_now || quote.payNow;
      const finalTotalPrice = bookingResult.total || bookingResult.total_price || quote.totalPrice;

      const newBookingObj = {
        ...bookingResult,
        booking_code: finalCode,
        field_name: finalFieldName,
        booking_date: selectedDate,
        start_hour: minHour,
        end_hour: minHour + duration,
        hours_count: duration,
        customer_name: finalCustomerName,
        whatsapp: cleanPhone,
        tariff_tier: isGuest ? 'umum' : tariffTier,
        total_price: finalTotalPrice,
        paid_amount: 0,
        payment_status: bookingResult.payment_status || 'pending_hold',
        payment_type: paymentType,
        members: isCampusTier
          ? [
              { id: user.id, full_name: finalCustomerName, role_in_team: 'leader' },
              ...invitedMembers,
            ]
          : [],
      };

      setCreatedBookingData(newBookingObj);

      setIsLocked(false);
      setLockExpiresAt(null);
      setLockedHours([]);
      setCurrentStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.5 }
        });
      } catch (_) {}

      // Langsung arahkan ke WhatsApp Admin (dengan link verifikasi cepat untuk HP Admin)
      const adminVerifyLink = `${window.location.origin}/admin/verifikasi-scan/${finalCode}`;
      const waText = encodeURIComponent(
        `Halo Admin PoliSoccer Polinela, saya ingin konfirmasi & verifikasi booking lapangan setelah pembayaran ${paymentType === 'full_100' ? 'Lunas 100%' : 'DP 50%'}:\n\n` +
        `• Kode Booking: #${finalCode}\n` +
        `• Nama Pemesan: ${finalCustomerName}\n` +
        `• Kategori: ${(isGuest ? 'UMUM (Tanpa Login)' : tariffTier.toUpperCase())}${isCampusTier ? ` (${invitedMembers.length + 1} KTM/KTA Polinela)` : ''}\n` +
        `• Lapangan: ${finalFieldName}\n` +
        `• Tanggal Main: ${formatDateIndo(selectedDate)}\n` +
        `• Jam Main: ${minHour}:00 - ${minHour + duration}:00 WIB (${duration} Jam)\n` +
        `• Skema Pembayaran: ${paymentType === 'full_100' ? 'Lunas 100%' : 'DP 50%'}\n` +
        `• Nominal Dibayar (QRIS): ${formatRupiah(finalPaidAmount)}\n` +
        `• Link Verifikasi Cepat Admin: ${adminVerifyLink}\n\n` +
        `Bukti pembayaran QRIS sudah saya unggah di sistem. Mohon segera diverifikasi agar jadwal kami terkunci resmi. Terima kasih!`
      );
      window.open(`https://wa.me/${adminWaNumber}?text=${waText}`, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const stepsList = [
    { id: 1, label: 'Jadwal & Jam' },
    { id: 2, label: 'Pembayaran DP / QRIS' },
    { id: 3, label: 'Verifikasi WhatsApp' }
  ];

  const wizardContent = (
    <>
      <PageHeader
        title={isGuest ? 'Booking Umum' : 'Pesan Lapangan'}
        highlightWord={isGuest ? 'Umum' : 'Lapangan'}
        subtitle={
          isGuest
            ? 'Pesan langsung tanpa akun dengan Tarif Umum.'
            : 'Pilih tanggal, jam main, lalu bayar via QRIS.'
        }
        breadcrumbs={
          isGuest
            ? [{ label: 'BERANDA', path: '/' }, { label: 'BOOKING' }]
            : [
                { label: 'BERANDA', path: '/' },
                { label: 'DASHBOARD', path: '/dashboard' },
                { label: 'PESAN' },
              ]
        }
      />

      <div className="-mt-6 space-y-5 pb-12">
        {/* Guest Mode Banner with Civitas Polinela Login Shortcut */}
        {isGuest && (
          <div className="px-4 py-3 rounded-2xl bg-[#0E3A32] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-sm">
            <span className="text-xs sm:text-sm font-semibold">
              Civitas Polinela? Login pakai email kampus untuk tarif hemat.
            </span>
            <Link
              to={`/login?redirect=${encodeURIComponent(`/dashboard/booking${location.search}`)}`}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-[#0E3A32] hover:bg-emerald-50 font-bold text-xs shrink-0 transition-colors"
            >
              <span>Login Polinela</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
        {/* Stepper Wizard Indicator */}
        <div className="bg-white/95 backdrop-blur-md p-4 rounded-[24px] border border-slate-200/90 shadow-xs">
          <Stepper
            steps={stepsList}
            currentStep={currentStep}
            onStepClick={(step) => {
              if (step < currentStep && !isLocked) setCurrentStep(step);
            }}
          />
        </div>

        {/* Payment Timer Banner when in payment step */}
        {isLocked && lockExpiresAt && currentStep === 2 && (
          <div className="p-4 sm:p-5 rounded-[22px] bg-emerald-50/90 border border-emerald-300 text-emerald-900 flex items-center justify-between shadow-sm animate-in fade-in duration-200">
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-[#12A150] shrink-0" />
              <div>
                <span className="font-sans text-xs font-bold uppercase tracking-wider block">
                  BATAS WAKTU PENYELESAIAN PEMBAYARAN
                </span>
                <span className="text-xs text-emerald-800">
                  Selesaikan pembayaran QRIS dan unggah bukti pembayaran sebelum waktu habis.
                </span>
              </div>
            </div>
            <div className="font-sans text-base sm:text-xl font-bold text-emerald-900 shrink-0">
              <Countdown
                targetTime={lockExpiresAt}
                onExpire={() => {
                  alert('Waktu pembayaran habis. Jadwal telah dilepaskan kembali.');
                  setIsLocked(false);
                  setLockExpiresAt(null);
                  setCurrentStep(1);
                }}
              />
            </div>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-[18px] bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2 shadow-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {showTierNotice && (
          <div className="p-4 rounded-[18px] bg-blue-50/90 border border-blue-200 text-blue-900 text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5">
              <Info className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                Anda memilih tautan <strong>Tarif {requestedTier.toUpperCase()}</strong>, namun akun Anda terdaftar sebagai kategori <strong>{user?.category?.toUpperCase()}</strong>. Sistem otomatis menerapkan tarif sesuai kategori akun Anda ({user?.category?.toUpperCase()}).
              </span>
            </div>
            {user?.category === 'umum' && (
              <Link to="/dashboard/profil" className="shrink-0 text-blue-700 underline font-semibold text-[11px]">
                Verifikasi Berkas Kampus
              </Link>
            )}
          </div>
        )}

        {/* Main Step View */}
        {currentStep === 3 && createdBookingData ? (
          <div className="bg-white/95 backdrop-blur-md p-6 sm:p-10 rounded-[28px] border border-emerald-500/20 shadow-[0_12px_40px_rgba(14,42,32,0.08)] space-y-8 animate-in fade-in zoom-in-95 duration-200">
            {/* Header Konfirmasi */}
            <div className="text-center max-w-xl mx-auto space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#12A150] to-[#0A803E] text-white mx-auto flex items-center justify-center shadow-md">
                <MessageCircle className="w-8 h-8 fill-white" />
              </div>
              <h2 className="font-extrabold text-2xl sm:text-3xl text-[var(--ink)] tracking-tight font-sans">
                Lanjutkan Verifikasi Booking ke WhatsApp!
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-sans">
                Bukti pembayaran <strong>{createdBookingData.payment_type === 'full_100' ? 'Lunas 100%' : 'DP 50%'}</strong> QRIS Anda telah tercatat. <strong>Sistem tiketing ditiadakan</strong> — konfirmasi verifikasi bahwa lapangan sudah dibooking dilakukan <strong>langsung melalui WhatsApp Admin</strong>.
              </p>
            </div>

            {/* WhatsApp Verification Card */}
            {(() => {
              const waText = encodeURIComponent(
                `Halo Admin PoliSoccer Polinela, saya ingin konfirmasi & verifikasi booking lapangan setelah pembayaran ${createdBookingData.payment_type === 'full_100' ? 'Lunas 100%' : 'DP 50%'}:\n\n` +
                `• Kode Booking: #${createdBookingData.booking_code}\n` +
                `• Nama Pemesan: ${createdBookingData.customer_name}\n` +
                `• Lapangan: ${createdBookingData.field_name}\n` +
                `• Tanggal Main: ${formatDateIndo(createdBookingData.booking_date)}\n` +
                `• Jam Main: ${createdBookingData.start_hour}:00 - ${createdBookingData.end_hour}:00 WIB (${createdBookingData.hours_count} Jam)\n` +
                `• Skema Pembayaran: ${createdBookingData.payment_type === 'full_100' ? 'Lunas 100%' : 'DP 50%'}\n` +
                `• Nominal Dibayar (QRIS): ${formatRupiah(createdBookingData.paid_amount || createdBookingData.total_price)}\n\n` +
                `Bukti pembayaran QRIS sudah saya unggah di sistem. Mohon segera diverifikasi agar jadwal kami terkunci resmi. Terima kasih!`
              );
              const waUrl = `https://wa.me/${adminWaNumber}?text=${waText}`;

              return (
                <div className="max-w-2xl mx-auto space-y-5">
                  {/* WhatsApp Action Box */}
                  <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-emerald-500 via-[#12A150] to-[#0B7A3B] text-white shadow-[0_12px_35px_rgba(18,161,80,0.30)] text-center space-y-4">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-bold uppercase tracking-wider backdrop-blur-xs">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Wajib: Verifikasi Langsung ke WhatsApp</span>
                    </div>

                    <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                      Konfirmasi Verifikasi Booking via WhatsApp Admin
                    </h3>

                    <p className="text-xs sm:text-sm text-emerald-100 max-w-md mx-auto leading-relaxed">
                      Jika tab WhatsApp belum terbuka otomatis, klik tombol di bawah ini untuk langsung mengirim pesan konfirmasi verifikasi booking ke Admin PoliSoccer.
                    </p>

                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-2xl bg-white text-[#0B7A3B] hover:bg-emerald-50 font-extrabold text-xs sm:text-sm uppercase tracking-wide shadow-lg hover:shadow-xl active:scale-98 transition-all duration-200"
                      >
                        <MessageCircle className="w-5 h-5 fill-[#0B7A3B]" />
                        <span>KONFIRMASI KE WHATSAPP ADMIN</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => downloadReceiptPhoto(createdBookingData)}
                        className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/30 font-bold text-xs sm:text-sm transition-all cursor-pointer"
                      >
                        <ImageDown className="w-4 h-4" />
                        <span>Unduh Foto Struk (.PNG + QR)</span>
                      </button>
                    </div>

                    <div className="text-xs text-emerald-100 font-semibold pt-1">
                      WhatsApp Resmi Admin Polinela: +{adminWaNumber}
                    </div>
                  </div>

                  {/* Summary Details Card */}
                  <div className="p-5 sm:p-6 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-sans space-y-3">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                      <span className="font-bold text-slate-500 uppercase tracking-wider">KODE RESERVASI</span>
                      <span className="font-mono font-extrabold text-base text-[#0B7A3B] bg-emerald-100/80 px-2.5 py-0.5 rounded-lg border border-emerald-300">
                        #{createdBookingData.booking_code}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">PEMESAN</span>
                        <span className="font-bold text-slate-800 truncate block">{createdBookingData.customer_name}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">LAPANGAN</span>
                        <span className="font-bold text-slate-800 truncate block">{createdBookingData.field_name}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">TANGGAL MAIN</span>
                        <span className="font-bold text-slate-800 truncate block">{formatDateIndo(createdBookingData.booking_date)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">WAKTU SEWA</span>
                        <span className="font-bold text-slate-800 block">
                          {createdBookingData.start_hour}:00 - {createdBookingData.end_hour}:00 WIB ({createdBookingData.hours_count} Jam)
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">METODE BAYAR</span>
                        <span className="font-bold text-emerald-700 block">Scan QRIS ({createdBookingData.payment_type === 'full_100' ? 'Lunas 100%' : 'DP 50%'})</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">NOMINAL DIBAYAR</span>
                        <span className="font-bold text-slate-900 block">{formatRupiah(createdBookingData.paid_amount || createdBookingData.total_price)}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200 flex items-start gap-2 text-slate-600 text-[11px] leading-relaxed">
                      <ShieldCheck className="w-4 h-4 text-[#12A150] shrink-0 mt-0.5" />
                      <span>
                        <strong>Bukti Resmi Booking:</strong> Balasan konfirmasi dari WhatsApp Admin adalah bukti sah bahwa jadwal Anda sudah dibooking. Tunjukkan chat WhatsApp tersebut kepada petugas saat tiba di lapangan.
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-start">
          
          {/* ESTIMASI BIAYA CARD (order-2 on mobile, order-1 sticky on desktop) */}
          <div className="order-2 lg:order-1 lg:col-span-4 lg:sticky lg:top-24 space-y-4">
            <div className="bg-white/95 backdrop-blur-md rounded-[22px] sm:rounded-[28px] p-4 sm:p-7 border border-emerald-500/20 shadow-[0_8px_30px_rgba(14,42,32,0.06)] space-y-4 sm:space-y-6">
              
              {/* Card Header */}
              <div className="pb-3 sm:pb-4 border-b border-slate-100">
                <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B7A3B] text-[10px] sm:text-[11px] font-sans font-bold uppercase tracking-wide mb-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#12A150]" />
                  <span>Estimasi Biaya Sewa</span>
                </div>
                <h3 className="font-sans font-bold text-lg sm:text-xl text-[var(--ink)] tracking-tight">
                  {activeField.name}
                </h3>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#12A150] shrink-0" />
                  <span>Kampus Polinela, Rajabasa, Bandar Lampung</span>
                </p>
              </div>

              {/* Price Details */}
              <div className="space-y-2 sm:space-y-3 text-xs font-sans">
                <div className="flex justify-between items-center py-1 border-b border-slate-50">
                  <span className="text-slate-500 font-medium">Kategori Tarif:</span>
                  <Chip tier={quote.tariffTier} />
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-50">
                  <span className="text-slate-500 font-medium">Tarif Pagi-Siang ({String(dayStartHour).padStart(2, '0')}:00-{String(nightStartHour).padStart(2, '0')}:00):</span>
                  <span className="font-bold text-[var(--ink)]">{formatRupiah(quote.dayRate)} / jam</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-50">
                  <span className="text-slate-500 font-medium">Tarif Sore-Malam ({String(nightStartHour).padStart(2, '0')}:00-{String(closeHour).padStart(2, '0')}:00):</span>
                  <span className="font-bold text-indigo-700">{formatRupiah(quote.nightRate)} / jam</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-50">
                  <span className="text-slate-500 font-medium">Durasi Bermain:</span>
                  <span className="font-bold text-[#0B7A3B] bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    {quote.hours} Jam ({quote.dayHoursCount > 0 ? `${quote.dayHoursCount} Pagi/Siang` : ''}{quote.dayHoursCount > 0 && quote.nightHoursCount > 0 ? ', ' : ''}{quote.nightHoursCount > 0 ? `${quote.nightHoursCount} Sore/Malam` : ''})
                  </span>
                </div>
                {quote.discountSaved > 0 && (
                  <div className="flex justify-between items-center py-1 border-b border-slate-50 text-rose-600 font-bold">
                    <span>Diskon Promo ({activeField?.discount_label || 'Aktif'}):</span>
                    <span>-{formatRupiah(quote.discountSaved)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center py-1 border-b border-slate-50">
                  <span className="text-slate-500 font-medium">Tanggal Main:</span>
                  <span className="font-bold text-[var(--ink)]">{selectedDate ? formatDateIndo(selectedDate) : '-'}</span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-500 font-medium">Jam Main:</span>
                  <span className="font-bold text-[var(--ink)] text-right">
                    {selectedHours.length > 0
                      ? `${Math.min(...selectedHours)}:00 - ${Math.max(...selectedHours) + 1}:00 WIB`
                      : '-'}
                  </span>
                </div>
              </div>

              {/* Total & Payment Summary */}
              <div className="pt-3 sm:pt-4 border-t border-slate-100 space-y-2.5 sm:space-y-3">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-sans font-bold text-slate-500 uppercase tracking-wide">Total Biaya Sewa</span>
                  <span className="font-sans font-extrabold text-xl sm:text-2xl text-[var(--ink)] tracking-tight">
                    {formatRupiah(quote.totalPrice)}
                  </span>
                </div>

                <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-200/80 space-y-2">
                  <div className="flex justify-between items-center text-xs text-[#0B7A3B] font-bold">
                    <span>Bayar Sekarang ({paymentType === 'dp_50' ? 'DP 50%' : 'Lunas 100%'}):</span>
                    <span className="font-sans text-sm sm:text-base font-extrabold text-[#0B7A3B]">
                      {formatRupiah(quote.payNow)}
                    </span>
                  </div>
                  {quote.remainingAmount > 0 && (
                    <div className="flex justify-between items-center text-[10px] sm:text-[11px] text-slate-500 pt-1.5 border-t border-emerald-200/50">
                      <span>Sisa Pembayaran di Lapangan:</span>
                      <span className="font-semibold text-slate-700">{formatRupiah(quote.remainingAmount)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Step Navigation Action on Left Panel */}
              <div className="pt-1 sm:pt-2">
                {currentStep === 1 ? (
                  <button
                    type="button"
                    disabled={selectedHours.length === 0 || loading}
                    onClick={handleProceedToPayment}
                    className="relative w-full h-11 sm:h-[52px] rounded-xl sm:rounded-2xl bg-gradient-to-b from-[#18B85C]/95 via-[#12A150]/95 to-[#0A803E] text-white font-sans font-bold text-xs sm:text-sm tracking-wide uppercase flex items-center justify-center gap-2 border border-white/40 shadow-[0_10px_28px_rgba(18,161,80,0.38),inset_0_1.5px_2px_rgba(255,255,255,0.7),inset_0_-1.5px_1px_rgba(0,0,0,0.2)] hover:from-[#1FCA67] hover:to-[#0B9247] hover:shadow-[0_14px_36px_rgba(18,161,80,0.5),inset_0_1.5px_2.5px_rgba(255,255,255,0.9)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 cursor-pointer disabled:opacity-40 disabled:pointer-events-none backdrop-blur-xl overflow-hidden"
                  >
                    <div className="pointer-events-none absolute top-0 inset-x-0 h-[45%] bg-gradient-to-b from-white/30 to-transparent rounded-t-xl sm:rounded-t-2xl opacity-85" />
                    <span className="relative z-10">{loading ? 'Menyiapkan...' : 'Lanjut ke Pembayaran'}</span>
                    <ArrowRight className="relative z-10 w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleBackToSchedule}
                    className="relative w-full h-10 sm:h-11 rounded-xl bg-white/80 hover:bg-white text-slate-700 hover:text-[var(--ink)] font-sans font-semibold text-xs border border-white/80 shadow-[0_4px_16px_rgba(0,0,0,0.04),inset_0_1px_1.5px_rgba(255,255,255,0.9)] hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 flex items-center justify-center gap-1.5 cursor-pointer backdrop-blur-md overflow-hidden"
                  >
                    <ArrowLeft className="relative z-10 w-3.5 h-3.5" />
                    <span className="relative z-10">Ubah Jadwal</span>
                  </button>
                )}
              </div>

              {/* Anti Double-Booking Note */}
              <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] text-slate-500 justify-center">
                <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#12A150] shrink-0" />
                <span>Sistem reservasi resmi &amp; anti-bentrok</span>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Big Calendar & Big Slots (order-1 on mobile, order-2 on desktop) */}
          <div className="order-1 lg:order-2 lg:col-span-8 space-y-4 sm:space-y-6">
            
            {/* STEP 1: Big Calendar & Big Slots */}
            {currentStep === 1 && (
              <div className="space-y-4 sm:space-y-6">
                
                {/* Status Indicator Legend */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-6 text-[11px] sm:text-xs font-sans font-medium text-slate-600 bg-white/95 backdrop-blur-md p-3 sm:p-4 rounded-[18px] sm:rounded-[24px] border border-emerald-500/20 shadow-xs">
                  <div className="flex items-center gap-1.5 text-[var(--ink)] font-bold uppercase tracking-wider text-[10px] sm:text-[11px]">
                    <span className="w-1.5 h-3 sm:h-3.5 rounded-full bg-[#12A150] shrink-0" />
                    <span>Indikator Status:</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-emerald-500" />
                    <span>Tersedia</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-amber-400" />
                    <span>Dalam Proses Pembayaran</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-rose-500" />
                    <span>Terisi</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-slate-400" />
                    <span>Terkunci</span>
                  </div>
                </div>

                {/* 1. Monthly Calendar Card */}
                <div className="bg-white/95 backdrop-blur-md rounded-[22px] sm:rounded-[28px] p-4 sm:p-7 border border-emerald-500/20 shadow-[0_8px_30px_rgba(14,42,32,0.06)] space-y-4 sm:space-y-6">
                  {/* Calendar Month Header */}
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[#12A150] flex items-center justify-center shrink-0 shadow-xs">
                        <CalendarIcon className="w-4 h-4 stroke-[2]" />
                      </div>
                      <span className="font-sans font-bold text-base sm:text-2xl text-[var(--ink)] tracking-tight">
                        {monthNames[currentMonth - 1]} {currentYear}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handlePrevMonth}
                        aria-label="Bulan sebelumnya"
                        className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white border border-slate-200 hover:border-[#12A150] hover:bg-emerald-50 text-[var(--ink)] hover:text-[#12A150] flex items-center justify-center transition-all duration-200 shadow-xs active:scale-95 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextMonth}
                        aria-label="Bulan berikutnya"
                        className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white border border-slate-200 hover:border-[#12A150] hover:bg-emerald-50 text-[var(--ink)] hover:text-[#12A150] flex items-center justify-center transition-all duration-200 shadow-xs active:scale-95 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>

                  {/* Days of week */}
                  <div className="grid grid-cols-7 text-center font-sans text-[11px] font-bold text-slate-400 uppercase tracking-wider pb-2 border-b border-slate-100">
                    {['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'].map(d => (
                      <div key={d} className="py-1">{d}</div>
                    ))}
                  </div>

                  {/* Calendar Days */}
                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center">
                    {/* Empty padding before day 1 */}
                    {Array.from({ length: firstDayIndex }).map((_, i) => (
                      <div key={`empty-${i}`} className="p-2 text-transparent select-none">-</div>
                    ))}

                    {/* Days in month */}
                    {Array.from({ length: daysInMonth }).map((_, i) => {
                      const dayNum = i + 1;
                      const dateKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                      const isSelected = selectedDate === dateKey;
                      const isPast = dateKey < todayStr;
                      const isToday = dateKey === todayStr;

                      // Month availability status for this day
                      const dayInfo = monthStatus[dateKey];
                      const availableCount = dayInfo ? dayInfo.available_slots : 14;

                      // Color code for indicator dot
                      let dotColor = 'bg-emerald-500';
                      if (isPast) dotColor = 'bg-slate-300';
                      else if (availableCount === 0) dotColor = 'bg-rose-500';
                      else if (availableCount <= 5) dotColor = 'bg-amber-400';

                      return (
                        <button
                          key={dateKey}
                          type="button"
                          disabled={isPast}
                          onClick={() => setSelectedDate(dateKey)}
                          className={`relative h-11 sm:h-12 p-1 rounded-[14px] sm:rounded-[16px] flex flex-col items-center justify-center transition-all duration-200 cursor-pointer ${
                            isSelected
                              ? 'bg-gradient-to-br from-[#12A150] to-[#0A803E] text-white font-extrabold shadow-[0_8px_20px_rgba(18,161,80,0.35)] scale-[1.04] ring-2 ring-emerald-400/50'
                              : isPast
                              ? 'text-slate-300 cursor-not-allowed bg-transparent'
                              : isToday
                              ? 'bg-emerald-50 text-[#12A150] font-extrabold border-2 border-[#12A150] hover:bg-emerald-100 shadow-xs'
                              : 'bg-slate-50/70 text-[var(--ink)] font-bold text-xs sm:text-sm hover:bg-emerald-50 hover:border-emerald-300 border border-slate-200/70 hover:scale-105 hover:shadow-xs'
                          }`}
                        >
                          <span className="font-sans text-xs sm:text-sm leading-none">{dayNum}</span>
                          <span className={`w-1.5 h-1.5 rounded-full mt-1.5 ${isSelected ? 'bg-white shadow-[0_0_4px_rgba(255,255,255,0.8)]' : dotColor}`} />
                        </button>
                      );
                    })}
                  </div>

                  {/* Calendar Footer Info */}
                  <div className="pt-4 border-t border-slate-100 text-xs font-sans flex flex-col sm:flex-row items-center justify-between gap-2 text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <span>Hari Ini: <strong className="text-[var(--ink)]">{formatDate(todayStr)}</strong></span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#0B7A3B] font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Jam Operasional: 06:00 - 24:00 WIB</span>
                    </div>
                  </div>
                </div>

                {/* 2. Hourly Slots Grid Card */}
                <div className="bg-white/95 backdrop-blur-md rounded-[22px] sm:rounded-[28px] p-4 sm:p-7 border border-emerald-500/20 shadow-[0_8px_30px_rgba(14,42,32,0.06)] space-y-4 sm:space-y-6">
                  
                  {/* Slot Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 pb-3 sm:pb-4 border-b border-slate-100">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-sans font-bold uppercase tracking-wider text-[#0B7A3B] mb-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#12A150]" />
                        Tanggal Terpilih
                      </span>
                      <h3 className="font-sans font-bold text-lg sm:text-3xl text-[var(--ink)] tracking-tight">
                        {formatDate(selectedDate)}
                      </h3>
                    </div>
                    <div className="text-[11px] sm:text-xs font-sans font-semibold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/80 self-start sm:self-center">
                      Pilih satu atau beberapa slot jam:
                    </div>
                  </div>

                  {/* Hour Cards Grid (3 Columns on mobile & desktop) */}
                  <div className="grid grid-cols-3 sm:grid-cols-3 gap-2 sm:gap-3">
                    {(Array.isArray(daySlots) ? daySlots : []).map((slot) => {
                      const hour = slot.hour;
                      const status = slot.status || 'available';
                      const isAvailable = status === 'available';
                      const isSelected = selectedHours.includes(hour);
                      const isNight = hour >= nightStartHour;
                      const slotRate = getHourlyRateForSlot(hour, tariffTier);

                      return (
                        <button
                          key={hour}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => toggleHour(hour, status)}
                          className={`p-2 sm:p-4 rounded-[14px] sm:rounded-[20px] border-2 text-left transition-all duration-200 relative flex flex-col justify-between min-h-[68px] sm:min-h-[104px] ${
                            isSelected && isAvailable
                              ? 'bg-gradient-to-br from-[#12A150] to-[#0A803E] border-[#12A150] text-white shadow-[0_8px_20px_rgba(18,161,80,0.30)] scale-[1.02] ring-2 ring-emerald-400/40 cursor-pointer'
                              : isAvailable
                              ? 'bg-white border-slate-200/90 text-[var(--ink)] hover:border-[#12A150] hover:bg-emerald-50/40 hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer'
                              : status === 'pending_hold'
                              ? 'bg-amber-50/70 border-amber-200 text-amber-900 cursor-not-allowed'
                              : 'bg-slate-50/70 border-slate-200/60 text-slate-400 cursor-not-allowed opacity-60'
                          }`}
                        >
                          {/* Top Row: Time & Period Icon */}
                          <div className="flex items-center justify-between">
                            <span className={`font-sans font-bold text-xs sm:text-base tracking-wide ${isSelected && isAvailable ? 'text-white' : 'text-[var(--ink)]'}`}>
                              {String(hour).padStart(2, '0')}:00{' '}
                              <span className={`font-sans text-[8px] sm:text-[11px] font-bold ${isSelected && isAvailable ? 'text-emerald-100' : 'text-slate-400'}`}>
                                WIB
                              </span>
                            </span>

                            {isSelected && isAvailable ? (
                              <span className="w-3.5 h-3.5 sm:w-5 sm:h-5 rounded-full bg-white text-[#12A150] flex items-center justify-center shrink-0 shadow-xs">
                                <CheckIcon className="w-2 sm:w-3 h-2 sm:h-3 stroke-[3]" />
                              </span>
                            ) : isNight ? (
                              <span className="w-3.5 h-3.5 sm:w-5 sm:h-5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 flex items-center justify-center shrink-0" title="Sesi Sore - Malam">
                                <Moon className="w-2 sm:w-3 h-2 sm:h-3" />
                              </span>
                            ) : (
                              <span className="w-3.5 h-3.5 sm:w-5 sm:h-5 rounded-md bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center shrink-0" title="Sesi Pagi - Siang">
                                <Sun className="w-2 sm:w-3 h-2 sm:h-3" />
                              </span>
                            )}
                          </div>

                          {/* Middle Row: Session & Dynamic Tariff */}
                          <div className={`text-[9px] sm:text-[11px] font-mono font-bold mt-1 ${
                            isSelected && isAvailable
                              ? 'text-emerald-100'
                              : isNight
                              ? 'text-indigo-700'
                              : 'text-slate-600'
                          }`}>
                            {formatRupiah(slotRate.final)}
                            <span className="hidden sm:inline text-[9px] font-sans font-normal opacity-80 ml-1">
                              ({isNight ? 'Sore/Malam' : 'Pagi/Siang'})
                            </span>
                          </div>

                          {/* Bottom Row: Status Badge */}
                          <div className="mt-1 sm:mt-2.5">
                            {isSelected && isAvailable ? (
                              <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-0.5 rounded-full text-[8px] sm:text-[10px] font-sans font-bold bg-white/20 text-white backdrop-blur-sm">
                                Terpilih
                              </span>
                            ) : isAvailable ? (
                              <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full text-[8px] sm:text-[10px] font-sans font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Tersedia
                              </span>
                            ) : status === 'booked' ? (
                              <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1 sm:px-2 py-0.5 rounded-full text-[8px] sm:text-[10px] font-sans font-medium bg-rose-50 text-rose-600 border border-rose-200">
                                <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-rose-500" />
                                Terisi
                              </span>
                            ) : status === 'pending_hold' ? (
                              <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1 sm:px-2 py-0.5 rounded-full text-[8px] sm:text-[10px] font-sans font-medium bg-amber-100 text-amber-800 border border-amber-300">
                                <Clock className="w-2 sm:w-2.5 h-2 sm:h-2.5 animate-spin" />
                                Proses
                              </span>
                            ) : status === 'past' ? (
                              <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1 sm:px-2 py-0.5 rounded-full text-[8px] sm:text-[10px] font-sans font-medium bg-slate-100 text-slate-400 border border-slate-200">
                                Waktu Lewat
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1 sm:px-2 py-0.5 rounded-full text-[8px] sm:text-[10px] font-sans font-medium bg-slate-200 text-slate-600">
                                Perawatan
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Bottom Summary Bar & Action Button */}
                  <div className="pt-4 sm:pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-emerald-100/80 border border-emerald-300 text-[#0B7A3B] font-sans font-bold text-[11px] sm:text-xs uppercase tracking-wide">
                        <Sparkles className="w-3 sm:w-3.5 h-3 sm:h-3.5 text-[#12A150]" />
                        <span>Total {selectedHours.length} Jam Dipilih</span>
                        <span className="text-emerald-800 font-semibold normal-case">
                          ({selectedHours.map(h => `${String(h).padStart(2, '0')}:00`).join(', ')})
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] sm:text-xs font-sans text-slate-500">
                        <ShieldCheck className="w-3 sm:w-3.5 h-3 sm:h-3.5 text-[#12A150] shrink-0" />
                        <span>Jadwal dilindungi otomatis saat Anda lanjut ke pembayaran.</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleProceedToPayment}
                      disabled={selectedHours.length === 0 || loading}
                      className="group h-11 sm:h-[52px] px-5 sm:px-8 rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#12A150] to-[#0A803E] hover:from-[#0D8741] hover:to-[#086732] text-white font-sans font-bold text-xs sm:text-sm tracking-wide uppercase flex items-center justify-center gap-2 shadow-[0_10px_25px_rgba(18,161,80,0.30)] hover:shadow-[0_14px_32px_rgba(18,161,80,0.40)] active:scale-[0.98] transition-all duration-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                    >
                      <span>{loading ? 'MEMPROSES...' : 'LANJUT KE PEMBAYARAN'}</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200" />
                    </button>
                  </div>

                </div>

              </div>
            )}

            {/* STEP 2: Pembayaran Scan QRIS & Bukti Transaksi */}
            {currentStep === 2 && (
              <form onSubmit={handleFinalSubmit} className="bg-white/95 backdrop-blur-md p-6 sm:p-8 rounded-[28px] border border-emerald-500/20 shadow-[0_8px_30px_rgba(14,42,32,0.06)] space-y-6">
                <div className="border-b border-slate-100 pb-3.5 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-sans font-bold text-lg sm:text-xl text-[var(--ink)] tracking-tight">
                      Pembayaran QRIS
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Lengkapi data, scan QRIS, lalu unggah bukti bayar.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B7A3B] text-[11px] font-bold uppercase shrink-0">
                    Langkah 2/3
                  </span>
                </div>

                {/* Detail Pemesanan Ringkas */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 p-3.5 sm:p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-xs font-sans">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">PEMESAN</span>
                    <span className="font-bold text-xs sm:text-sm text-[var(--ink)] truncate block">
                      {user?.full_name || user?.name || user?.username || 'Pemesan'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">TANGGAL &amp; ARENA</span>
                    <span className="font-bold text-xs sm:text-sm text-[var(--ink)] truncate block">
                      {formatDateIndo(selectedDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">JAM MAIN</span>
                    <span className="font-bold text-xs sm:text-sm text-[#0B7A3B] truncate block">
                      {(lockedHours.length > 0 ? lockedHours : selectedHours).length > 0
                        ? `${Math.min(...(lockedHours.length > 0 ? lockedHours : selectedHours))}:00 - ${Math.max(...(lockedHours.length > 0 ? lockedHours : selectedHours)) + 1}:00 WIB (${(lockedHours.length > 0 ? lockedHours : selectedHours).length} Jam)`
                        : 'Belum dipilih'}
                    </span>
                  </div>
                </div>

                {/* Nama & Nomor WhatsApp Pemesan */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50/60 border border-slate-200/80">
                  <div className="space-y-1.5">
                    <label className="block font-sans text-xs font-bold uppercase tracking-wider text-slate-700">
                      Nama Pemesan / Nama Tim *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Tim Futsal Rajabasa"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-sans text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150] focus:ring-1 focus:ring-[#12A150] transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block font-sans text-xs font-bold uppercase tracking-wider text-slate-700">
                        Nomor WhatsApp Aktif *
                      </label>
                      <span className="text-[10px] font-sans font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Wajib
                      </span>
                    </div>
                    <input
                      type="tel"
                      required
                      placeholder="Contoh: 081234567890"
                      value={customerWhatsapp}
                      onChange={(e) => setCustomerWhatsapp(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-sans text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150] focus:ring-1 focus:ring-[#12A150] transition-colors"
                    />
                  </div>
                </div>

                {/* Invite 4 Teman Polinela (Total 5 KTM/KTA) — Khusus Tarif Mahasiswa & Karyawan */}
                {isCampusTier && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/70 border border-emerald-300/80 space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-sans font-bold text-sm text-[#0E2A20] flex items-center gap-2">
                          <Users className="w-4 h-4 text-[#0F7D55]" />
                          <span>Undang 4 Teman Polinela (Total 5 {tariffTier === 'mahasiswa' ? 'KTM' : 'KTA'}) *</span>
                        </div>
                        <p className="text-[11px] text-emerald-900/75 mt-0.5">
                          Pilih 4 teman yang sudah punya akun email kampus Polinela.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                            invitedMembers.length >= 4
                              ? 'bg-[#0F7D55] text-white'
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}
                        >
                          {invitedMembers.length + 1} / 5 Civitas
                        </span>
                        {savedTeamCount >= 4 && (
                          <button
                            type="button"
                            onClick={handleLoadFavoriteTeam}
                            className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-[#0F7D55] hover:bg-emerald-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Bookmark className="w-3 h-3" />
                            <span>Pakai Tim ({savedTeamCount})</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Selected Members Chips */}
                    <div className="flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0E3A32] text-white text-xs font-bold">
                        <span>1. {customerName || user?.full_name} (Anda · Ketua)</span>
                      </span>
                      {invitedMembers.map((m, idx) => (
                        <span
                          key={m.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-[#0E2A20] text-xs font-semibold shadow-2xs"
                        >
                          <span>
                            {idx + 2}. {m.full_name}{' '}
                            <span className="text-slate-400 font-mono text-[10px]">({m.identity_number || m.email})</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m.id)}
                            className="w-4 h-4 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                            aria-label="Hapus teman"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>

                    {invitedMembers.length >= 4 && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleSaveFavoriteTeam}
                          className="text-[11px] font-bold text-[#0F7D55] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Bookmark className="w-3 h-3" />
                          <span>Simpan 4 teman ini sebagai Tim Favorit</span>
                        </button>
                      </div>
                    )}

                    {/* Search Polinela Teammates */}
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={civitasQuery}
                          onChange={(e) => setCivitasQuery(e.target.value)}
                          placeholder="Cari teman berdasarkan Nama, NPM/NIP, atau Email Polinela..."
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs sm:text-sm focus:outline-none focus:border-[#0F7D55]"
                        />
                      </div>

                      <div className="max-h-40 overflow-y-auto rounded-xl border border-emerald-200/80 bg-white divide-y divide-slate-100">
                        {searchingCivitas ? (
                          <div className="p-3 text-center text-xs text-slate-400">Mencari akun Polinela...</div>
                        ) : civitasResults.filter((u) => !invitedMembers.some((m) => m.id === u.id)).length === 0 ? (
                          <div className="p-3 text-center text-xs text-slate-400">
                            Tidak ada akun Polinela lain yang cocok. Pastikan teman Anda sudah mendaftar dengan email kampus.
                          </div>
                        ) : (
                          civitasResults
                            .filter((u) => !invitedMembers.some((m) => m.id === u.id))
                            .map((u) => (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => handleAddMember(u)}
                                className="w-full px-3 py-2 text-left hover:bg-emerald-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#0E2A20] truncate">{u.full_name}</div>
                                  <div className="text-[11px] text-slate-500 font-mono truncate">
                                    {u.email} · {u.identity_number || u.category}
                                  </div>
                                </div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-[#0F7D55] text-[11px] font-bold shrink-0">
                                  <UserPlus className="w-3 h-3" />
                                  <span>Undang</span>
                                </span>
                              </button>
                            ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Payment Option Selector with TiltCard animation */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <TiltCard
                    tiltLimit={8}
                    scale={1.02}
                    perspective={1000}
                    effect="gravitate"
                    spotlight={true}
                    onClick={() => setPaymentType('dp_50')}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      paymentType === 'dp_50'
                        ? 'border-[#12A150] bg-emerald-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-sans font-bold text-sm text-[var(--ink)]">Uang Muka (DP 50%)</span>
                      <span className="font-sans text-[11px] text-[#0B7A3B] font-bold bg-emerald-100/80 px-2 py-0.5 rounded-full">REKOMENDASI</span>
                    </div>
                    <p className="text-xs text-slate-500 mb-2">
                      Bayar 50% via QRIS, sisanya di lapangan.
                    </p>
                    <div className="font-sans text-lg font-bold text-[var(--ink)]">
                      {formatRupiah(quote.dpAmount)}
                    </div>
                  </TiltCard>

                  <TiltCard
                    tiltLimit={8}
                    scale={1.02}
                    perspective={1000}
                    effect="gravitate"
                    spotlight={true}
                    onClick={() => setPaymentType('full_100')}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      paymentType === 'full_100'
                        ? 'border-[#12A150] bg-emerald-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-sans font-bold text-sm text-[var(--ink)]">Lunas 100%</span>
                    </div>
                    <p className="text-xs text-slate-500 mb-2">
                      Bayar penuh sekarang, langsung main tanpa sisa.
                    </p>
                    <div className="font-sans text-lg font-bold text-[var(--ink)]">
                      {formatRupiah(quote.totalPrice)}
                    </div>
                  </TiltCard>
                </div>

                {/* QRIS Official Card */}
                <QRISCard
                  amount={paymentType === 'full_100' ? quote.totalPrice : quote.dpAmount}
                  bookingCode={`POLI-${(user?.username || 'RSV').toUpperCase().slice(0, 4)}`}
                  qrisImage={activeField?.qris_image_path || null}
                />

                {/* File Upload Dropzone */}
                <div>
                  <label className="block font-sans text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                    Bukti Pembayaran QRIS *
                  </label>
                  <FileUpload
                    accept="image/*,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                    maxSizeMB={5}
                    selectedFile={proofFile}
                    onFileSelected={(file) => setProofFile(file)}
                  />
                </div>

                {error && (
                  <div className="p-3.5 sm:p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2 shadow-xs">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100">
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    className="w-full sm:w-auto"
                    onClick={handleBackToSchedule}
                    icon={<ArrowLeft className="w-4 h-4" />}
                  >
                    Kembali Ubah Jadwal
                  </Button>

                  <Button
                    type="submit"
                    variant="accent"
                    size="lg"
                    className="w-full sm:w-auto"
                    loading={loading}
                    disabled={!proofFile || (isCampusTier && invitedMembers.length < 4)}
                    icon={<MessageCircle className="w-5 h-5 fill-white" />}
                  >
                    Kirim Pembayaran &amp; Verifikasi ke WhatsApp
                  </Button>
                </div>
              </form>
            )}

          </div>

        </div>
        )}
      </div>
    </>
  );

  if (isGuest) {
    return (
      <PublicLayout>
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-6 pb-12">
          {wizardContent}
        </div>
      </PublicLayout>
    );
  }

  return (
    <DashboardLayout role="user" menuItems={userMenuItems}>
      {wizardContent}
    </DashboardLayout>
  );
}

export default UserBookingWizard;