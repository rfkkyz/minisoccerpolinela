import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { PageHeader } from '../../components/layout/PageHeader';
import { userMenuItems } from './userMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatRupiah, formatDate, formatDateIndo } from '../../utils/format';
import { getErrorMessage } from '../../utils/errorMessage';
import { shareOrDownloadReceiptPhoto } from '../../utils/receiptImage';
import {
  Calendar as CalendarIcon, Clock, Lock, ShieldCheck, ArrowRight,
  ArrowLeft, CheckCircle2, AlertCircle, Copy, Check, ChevronLeft, ChevronRight,
  Sun, Moon, Sparkles, MapPin, Check as CheckIcon, Info, MessageCircle, Send, QrCode,
  Users, UserPlus, X, Search, Bookmark, Share2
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

  const todayStr = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    } catch {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
  }, []);

  // Parse query params
  const queryParams = new URLSearchParams(location.search);
  const initialFieldId = queryParams.get('field_id') ? Number(queryParams.get('field_id')) : 1;
  const queryDate = queryParams.get('date') || '';
  const queryStartHour = queryParams.get('start_hour') ? Number(queryParams.get('start_hour')) : null;
  const queryDuration = queryParams.get('duration') ? Math.min(3, Math.max(1, Number(queryParams.get('duration')))) : 1;

  // Wizard Step: 1 | 2 | 3
  const [currentStep, setCurrentStep] = useState(1);

  // Form State — date starts empty unless passed via ?date= so user picks date first
  const [fields, setFields] = useState([]);
  const [selectedFieldId, setSelectedFieldId] = useState(initialFieldId);
  const [selectedDate, setSelectedDate] = useState(queryDate);

  // Calendar Month & Year
  const refDateParts = (queryDate || todayStr).split('-').map(Number);
  const [currentYear, setCurrentYear] = useState(refDateParts[0] || new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = useState(refDateParts[1] || (new Date().getMonth() + 1));

  const [monthStatus, setMonthStatus] = useState({});
  const [daySlots, setDaySlots] = useState([]);
  const [loadingDay, setLoadingDay] = useState(false);

  // Selected hour slots (empty until user picks a date & clicks slots, unless URL has both date & start_hour)
  const [selectedHours, setSelectedHours] = useState(() => {
    if (queryDate && queryStartHour !== null && !Number.isNaN(queryStartHour)) {
      return Array.from({ length: queryDuration }, (_, i) => queryStartHour + i);
    }
    return [];
  });

  // Selected Tariff Tier (defaults to user's category; guests always 'umum')
  const userCategory = user?.category || 'umum';
  const [tariffTier, setTariffTier] = useState(isGuest ? 'umum' : userCategory);
  const [customerName, setCustomerName] = useState(user?.full_name || user?.name || '');
  const [customerWhatsapp, setCustomerWhatsapp] = useState(user?.phone || user?.whatsapp || '');
  const requestedTier = queryParams.get('tier');
  const showTierNotice = requestedTier && user?.category && requestedTier.toLowerCase() !== user.category.toLowerCase();

  // 4 Manual Polinela Teammates (Nama + NPM/NIP — Total 5 Civitas termasuk pemesan)
  const isCampusTier = !isGuest && (tariffTier === 'mahasiswa' || tariffTier === 'karyawan');
  const createEmptyMembers = () =>
    Array.from({ length: 4 }, () => ({ full_name: '', identity_number: '' }));
  const [teamMembers, setTeamMembers] = useState(createEmptyMembers);
  const [savedTeamCount, setSavedTeamCount] = useState(0);

  const filledMembersCount = useMemo(
    () => teamMembers.filter((m) => m.full_name.trim().length >= 2 && m.identity_number.trim().length >= 4).length,
    [teamMembers]
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`polisoccer_fav_team_v2_${user?.id || 'anon'}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 4) setSavedTeamCount(4);
      }
    } catch { }
  }, [user?.id]);

  const handleMemberChange = (idx, field, value) => {
    setTeamMembers((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const handleSaveFavoriteTeam = () => {
    if (filledMembersCount < 4) return;
    try {
      localStorage.setItem(`polisoccer_fav_team_v2_${user?.id || 'anon'}`, JSON.stringify(teamMembers));
      setSavedTeamCount(4);
    } catch { }
  };

  const handleLoadFavoriteTeam = () => {
    try {
      const raw = localStorage.getItem(`polisoccer_fav_team_v2_${user?.id || 'anon'}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 4) {
          setTeamMembers(
            parsed.slice(0, 4).map((m) => ({
              full_name: String(m?.full_name || ''),
              identity_number: String(m?.identity_number || ''),
            }))
          );
        }
      }
    } catch { }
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
  const [lockSecondsLeft, setLockSecondsLeft] = useState(300);
  const [hasExtendedLock, setHasExtendedLock] = useState(false);
  const [extendingLock, setExtendingLock] = useState(false);
  const [createdBookingData, setCreatedBookingData] = useState(null);

  // Payment Option State
  const queryPay = queryParams.get('pay');
  const [paymentType, setPaymentType] = useState(queryPay === 'full_100' ? 'full_100' : 'dp_50'); // 'dp_50' | 'full_100'
  const [proofFile, setProofFile] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Auto-lock & jump straight to Step 2 (QRIS Payment) when arriving with ?autolock=1 from Landing flow
  const cameFromSchedule =
    queryParams.get('autolock') === '1' &&
    Boolean(queryDate) &&
    queryStartHour !== null &&
    !Number.isNaN(queryStartHour);
  const hasAutoLockedRef = useRef(false);
  const [autoLocking, setAutoLocking] = useState(() => cameFromSchedule);
  useEffect(() => {
    if (!autoLocking || hasAutoLockedRef.current) return;

    hasAutoLockedRef.current = true;
    const initHours = Array.from({ length: queryDuration }, (_, i) => queryStartHour + i);
    setLoading(true);
    setError('');

    apiClient.bookings.lock({
      field_id: initialFieldId,
      date: queryDate,
      start_hour: queryStartHour,
      duration: initHours.length,
      hours: initHours,
    })
      .then((res) => {
        if (res.data?.expires_at) {
          setLockExpiresAt(res.data.expires_at);
          setIsLocked(true);
          setLockedHours(initHours);
          setSelectedHours(initHours);
          setCurrentStep(2);
        }
      })
      .catch((err) => {
        setError(getErrorMessage(err));
      })
      .finally(() => {
        setLoading(false);
        setAutoLocking(false);
      });
  }, []);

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
      .catch(() => { });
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
      .catch(() => { });
  }, [selectedFieldId, currentYear, currentMonth]);

  // 3. Fetch Day Slots when selectedDate or field changes
  useEffect(() => {
    if (!selectedFieldId || !selectedDate) {
      setDaySlots([]);
      return;
    }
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
        // Keep only still-available selected hours (do NOT auto-pick a random hour)
        if (currentStep === 1 && !isLocked) {
          setSelectedHours((prev) => {
            const avail = slots.filter((s) => s.status === 'available').map((s) => s.hour);
            return prev.filter((h) => avail.includes(h));
          });
        }
      })
      .catch(() => {
        setDaySlots([]);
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
  const adminWaNumber = (activeField?.admin_whatsapp || '6285832303702').replace(/\D/g, '').replace(/^0/, '62');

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
    const activeHours = selectedHours;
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

  // Handle selecting a date on calendar
  const handleSelectDate = (dateKey) => {
    setError('');
    if (dateKey !== selectedDate) {
      setSelectedDate(dateKey);
      setSelectedHours([]);
      setTimeout(() => {
        const el = document.getElementById('booking-time-slots');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
    }
  };

  // Handle Hour toggle (consecutive up to 3 hours max)
  const toggleHour = (hour, status) => {
    if (status !== 'available') return;
    setError('');
    if (selectedHours.includes(hour)) {
      if (selectedHours.length === 1) {
        setSelectedHours([]);
      } else {
        const min = Math.min(...selectedHours);
        const max = Math.max(...selectedHours);
        if (hour === min || hour === max) {
          setSelectedHours(selectedHours.filter((h) => h !== hour));
        } else {
          setSelectedHours([hour]);
        }
      }
    } else if (selectedHours.length === 0) {
      setSelectedHours([hour]);
    } else {
      const min = Math.min(...selectedHours);
      const max = Math.max(...selectedHours);
      if (hour === min - 1 && selectedHours.length < 3) {
        setSelectedHours([hour, ...selectedHours].sort((a, b) => a - b));
      } else if (hour === max + 1 && selectedHours.length < 3) {
        setSelectedHours([...selectedHours, hour].sort((a, b) => a - b));
      } else {
        setSelectedHours([hour]);
      }
    }
  };

  // Lanjut ke Pembayaran & Mengunci Slot Otomatis
  const handleProceedToPayment = async () => {
    if (!selectedDate) {
      setError('Pilih tanggal main terlebih dahulu.');
      return;
    }
    if (!selectedHours || selectedHours.length === 0) {
      setError('Pilih minimal 1 jam main.');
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
        setHasExtendedLock(false);
        setCurrentStep(2);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // Perpanjang kunci slot +3 menit (maks 1x per sesi pembayaran) agar tidak terputus saat proses scan QRIS
  const handleExtendLock = async () => {
    if (hasExtendedLock || extendingLock) return;
    const hoursToExtend = lockedHours.length > 0 ? lockedHours : selectedHours;
    if (!selectedDate || hoursToExtend.length === 0) return;

    setExtendingLock(true);
    setError('');
    try {
      const res = await apiClient.bookings.extendLock({
        field_id: selectedFieldId,
        date: selectedDate,
        hours: hoursToExtend,
      });
      if (res.data?.expires_at) {
        setLockExpiresAt(res.data.expires_at);
        setHasExtendedLock(true);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setExtendingLock(false);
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
    } catch (_) { }
    setIsLocked(false);
    setLockExpiresAt(null);
    setLockedHours([]);
    setHasExtendedLock(false);
    if (cameFromSchedule) {
      navigate('/#jadwal');
      return;
    }
    setCurrentStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

    const cleanedMembers = isCampusTier
      ? teamMembers.map((m) => ({
        full_name: m.full_name.trim(),
        identity_number: m.identity_number.trim(),
      }))
      : [];

    if (isCampusTier) {
      const idLabel = tariffTier === 'mahasiswa' ? 'NPM' : 'NIP / ID Karyawan';
      const roleLabel = tariffTier === 'mahasiswa' ? 'Mahasiswa' : 'Karyawan';
      for (let i = 0; i < 4; i++) {
        if (!cleanedMembers[i]?.full_name || cleanedMembers[i].full_name.length < 2) {
          setError(`Nama ${roleLabel} ke-${i + 1} wajib diisi.`);
          return;
        }
        if (!cleanedMembers[i]?.identity_number || cleanedMembers[i].identity_number.length < 4) {
          setError(`${idLabel} untuk ${cleanedMembers[i].full_name} wajib diisi (min. 4 karakter).`);
          return;
        }
      }
      const idSet = new Set();
      if (user?.identity_number) idSet.add(String(user.identity_number).trim().toLowerCase());
      for (const m of cleanedMembers) {
        const norm = m.identity_number.toLowerCase();
        if (idSet.has(norm)) {
          setError(`${idLabel} "${m.identity_number}" tercatat ganda. Setiap anggota wajib memiliki ${idLabel} berbeda.`);
          return;
        }
        idSet.add(norm);
      }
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
        formData.append('members', JSON.stringify(cleanedMembers));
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
        pay_now: finalPaidAmount,
        paid_amount: finalPaidAmount,
        payment_status: bookingResult.payment_status || 'pending_hold',
        payment_type: paymentType,
        members: isCampusTier
          ? [
            { id: user.id, full_name: finalCustomerName, identity_number: user.identity_number || '-', role_in_team: 'leader' },
            ...cleanedMembers.map((m, idx) => ({ id: `m-${idx}`, ...m, role_in_team: 'member' })),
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
      } catch (_) { }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const stepsList = cameFromSchedule
    ? [
      { id: 1, label: 'Bayar QRIS' },
      { id: 2, label: 'Konfirmasi' },
    ]
    : [
      { id: 1, label: 'Jadwal' },
      { id: 2, label: 'Bayar QRIS' },
      { id: 3, label: 'Konfirmasi' },
    ];
  const displayStep = cameFromSchedule ? Math.max(1, currentStep - 1) : currentStep;

  const wizardContent = (
    <>
      <PageHeader
        title={currentStep === 2 ? 'Pembayaran QRIS' : isGuest ? 'Booking Umum' : 'Pesan Lapangan'}
        highlightWord={currentStep === 2 ? 'QRIS' : isGuest ? 'Umum' : 'Lapangan'}
        subtitle={
          currentStep === 2
            ? 'Lengkapi data, bayar QRIS, lalu unggah bukti bayar.'
            : isGuest
              ? 'Tarif Umum tanpa akun.'
              : 'Pilih tanggal, jam, lalu bayar QRIS.'
        }
        breadcrumbs={
          isGuest
            ? [{ label: 'BERANDA', path: '/' }, { label: currentStep === 2 ? 'PEMBAYARAN' : 'BOOKING' }]
            : [
              { label: 'BERANDA', path: '/' },
              { label: 'DASHBOARD', path: '/dashboard' },
              { label: currentStep === 2 ? 'PEMBAYARAN' : 'PESAN' },
            ]
        }
      />

      <div className="-mt-4 sm:-mt-6 space-y-3.5 sm:space-y-5 pb-10">
        {/* Maintenance Mode / Field Closed Notice */}
        {(activeField?.maintenance_mode || (activeField?.status && activeField.status !== 'active')) && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-2.5 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Pemesanan online sedang ditutup sementara untuk pemeliharaan sistem/lapangan. Silakan hubungi pengelola melalui WhatsApp untuk informasi jadwal.
              </span>
            </div>
            <a
              href={`https://wa.me/${(activeField?.admin_whatsapp || '6285832303702').replace(/\D/g, '').replace(/^0/, '62')}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#12A150] hover:bg-[#0D8741] text-white font-bold text-xs shrink-0"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Hubungi Admin</span>
            </a>
          </div>
        )}

        {/* Staff Notice if Admin/Superadmin visits /booking */}
        {user && ['admin', 'superadmin'].includes(user.role) && (
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-900 text-white flex items-center justify-between gap-2 shadow-xs">
            <span className="text-[11px] sm:text-xs font-medium">
              Anda masuk sebagai Pengelola. Untuk mencatat tamu langsung di lapangan, gunakan menu Booking Langsung.
            </span>
            <Link
              to="/admin/booking-langsung"
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-[11px] shrink-0 transition-colors"
            >
              <span>Booking Langsung</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        )}

        {/* Guest Mode Banner with Civitas Polinela Login Shortcut */}
        {isGuest && currentStep === 1 && !cameFromSchedule && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#0E3A32] text-white flex items-center justify-between gap-2 shadow-xs">
            <span className="text-[11px] sm:text-xs font-medium">
              Civitas Polinela? Login untuk tarif kampus.
            </span>
            <Link
              to={`/login?redirect=${encodeURIComponent(`/dashboard/booking${location.search}`)}`}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white text-[#0E3A32] hover:bg-emerald-50 font-bold text-[11px] shrink-0 transition-colors"
            >
              <span>Login</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        )}
        {/* Stepper Wizard Indicator */}
        <div className="bg-white/95 backdrop-blur-md p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-xs">
          <Stepper
            steps={stepsList}
            currentStep={displayStep}
            onStepClick={(step) => {
              if (!cameFromSchedule && step < currentStep && !isLocked) setCurrentStep(step);
            }}
          />
        </div>

        {/* Payment Timer Banner when in payment step */}
        {isLocked && lockExpiresAt && currentStep === 2 && (
          <div
            className={`px-3.5 py-2.5 sm:p-4 rounded-2xl border shadow-xs space-y-2 ${
              lockSecondsLeft > 0 && lockSecondsLeft <= 60
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : 'bg-emerald-50/90 border-emerald-300 text-emerald-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className={`w-4 h-4 shrink-0 ${lockSecondsLeft > 0 && lockSecondsLeft <= 60 ? 'text-rose-600' : 'text-[#12A150]'}`} />
                <span className="text-[11px] sm:text-xs font-bold">
                  Batas waktu bayar QRIS
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {lockSecondsLeft > 0 && lockSecondsLeft <= 90 && !hasExtendedLock && (
                  <button
                    type="button"
                    disabled={extendingLock}
                    onClick={handleExtendLock}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {extendingLock ? 'Memperpanjang...' : 'Perpanjang +3 Menit'}
                  </button>
                )}

                <Countdown
                  targetDate={lockExpiresAt}
                  label=""
                  onTick={setLockSecondsLeft}
                  onExpire={() => {
                    setError('Waktu pembayaran habis dan kunci jadwal telah dilepas. Silakan pilih jadwal ulang.');
                    setIsLocked(false);
                    setLockExpiresAt(null);
                    setLockedHours([]);
                    setHasExtendedLock(false);
                    setCurrentStep(1);
                  }}
                />
              </div>
            </div>

            {lockSecondsLeft > 0 && lockSecondsLeft <= 60 && (
              <p className="text-[11px] font-semibold text-rose-700 leading-snug">
                {hasExtendedLock
                  ? 'Perhatian: Sisa waktu kurang dari 1 menit. Jangan lakukan transfer QRIS jika belum sempat mengunggah bukti agar dana tidak terpotong saat kunci habis.'
                  : 'Waktu hampir habis! Klik "Perpanjang +3 Menit" sebelum melakukan transfer QRIS.'}
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {showTierNotice && (
          <div className="p-3 rounded-xl bg-blue-50/90 border border-blue-200 text-blue-900 text-[11px] sm:text-xs font-medium flex items-center justify-between gap-2">
            <span>Tarif otomatis mengikuti kategori akun: <strong>{user?.category?.toUpperCase()}</strong>.</span>
          </div>
        )}

        {/* Main Step View */}
        {currentStep === 3 && createdBookingData ? (
          <div className="bg-white/95 backdrop-blur-md p-4 sm:p-7 rounded-2xl sm:rounded-[24px] border border-emerald-500/20 shadow-sm space-y-5 animate-in fade-in duration-200">
            {/* Header Konfirmasi */}
            <div className="text-center max-w-md mx-auto space-y-2">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#12A150] to-[#0A803E] text-white mx-auto flex items-center justify-center shadow-sm">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>Pembayaran Menunggu Verifikasi</span>
              </div>
              <h2 className="font-extrabold text-lg sm:text-2xl text-[var(--ink)] tracking-tight font-sans">
                Pembayaran Berhasil Dikirim!
              </h2>
              <p className="text-xs text-slate-600 font-sans">
                Pembayaran <strong>{createdBookingData.payment_type === 'full_100' ? 'Lunas 100%' : 'DP 50%'}</strong> Anda sedang menunggu verifikasi. Hubungi admin lewat WhatsApp agar jadwal segera dikonfirmasi.
              </p>
            </div>

            {/* WhatsApp Verification Card */}
            {(() => {
              const displayPaid = createdBookingData.pay_now || createdBookingData.paid_amount || createdBookingData.total_price;
              const adminVerifyLink = `${window.location.origin}/admin/verifikasi-scan/${createdBookingData.booking_code}`;
              const plainWaText =
                `Halo Admin PoliSoccer Polinela, konfirmasi booking:\n\n` +
                `• Kode: #${createdBookingData.booking_code}\n` +
                `• Nama: ${createdBookingData.customer_name}\n` +
                `• Tanggal: ${formatDateIndo(createdBookingData.booking_date)}\n` +
                `• Jam: ${createdBookingData.start_hour}:00 - ${createdBookingData.end_hour}:00 WIB (${createdBookingData.hours_count} Jam)\n` +
                `• Bayar (${createdBookingData.payment_type === 'full_100' ? 'Lunas 100%' : 'DP 50%'}): ${formatRupiah(displayPaid)}\n` +
                `• Link Admin: ${adminVerifyLink}`;
              const waText = encodeURIComponent(plainWaText);
              const waUrl = `https://wa.me/${adminWaNumber}?text=${waText}`;

              return (
                <div className="max-w-xl mx-auto space-y-4">
                  {/* WhatsApp Action Box */}
                  <div className="p-4 sm:p-6 rounded-2xl bg-gradient-to-br from-emerald-500 via-[#12A150] to-[#0B7A3B] text-white shadow-md text-center space-y-3">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#0B7A3B] hover:bg-emerald-50 font-extrabold text-xs uppercase tracking-wide shadow-sm transition-all"
                      >
                        <MessageCircle className="w-4 h-4 fill-[#0B7A3B]" />
                        <span>Konfirmasi ke WhatsApp</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => shareOrDownloadReceiptPhoto(createdBookingData, plainWaText)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/30 font-bold text-xs transition-all cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>Bagikan / Unduh Struk QR</span>
                      </button>
                    </div>

                    <div className="text-[11px] text-emerald-100 font-medium">
                      WA Admin: +{adminWaNumber} · Di HP bisa langsung bagikan foto struk QR ke WhatsApp
                    </div>
                  </div>

                  {/* Summary Details Card */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-sans space-y-2.5">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                      <span className="font-bold text-slate-500 text-[11px] uppercase">KODE</span>
                      <span className="font-mono font-extrabold text-sm text-[#0B7A3B] bg-emerald-100/80 px-2 py-0.5 rounded-md border border-emerald-300">
                        #{createdBookingData.booking_code}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">PEMESAN</span>
                        <span className="font-bold text-slate-800 truncate block">{createdBookingData.customer_name}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">TANGGAL</span>
                        <span className="font-bold text-slate-800 truncate block">{formatDateIndo(createdBookingData.booking_date)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">JAM</span>
                        <span className="font-bold text-slate-800 block">
                          {createdBookingData.start_hour}:00 - {createdBookingData.end_hour}:00 ({createdBookingData.hours_count}j)
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">DIBAYAR ({createdBookingData.payment_type === 'full_100' ? 'LUNAS' : 'DP 50%'})</span>
                        <span className="font-bold text-emerald-700 block">{formatRupiah(displayPaid)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : (
          <div className={currentStep === 2 ? 'max-w-2xl mx-auto' : 'grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start'}>

            {/* ESTIMASI BIAYA CARD — only shown on Step 1 (hidden during Step 2 payment so payment is 1 clean card) */}
            {currentStep === 1 && !cameFromSchedule && (
              <div className="order-2 lg:order-1 lg:col-span-4 lg:sticky lg:top-24">
                <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-emerald-500/20 shadow-xs space-y-3.5">

                  {/* Card Header */}
                  <div className="pb-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-sans font-bold text-sm sm:text-base text-[var(--ink)] truncate">
                        {activeField.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-[#12A150] shrink-0" />
                        <span className="truncate">Polinela, Bandar Lampung</span>
                      </p>
                    </div>
                    <Chip tier={quote.tariffTier} />
                  </div>

                  {/* Price Details */}
                  <div className="space-y-1.5 text-xs font-sans">
                    <div className="flex justify-between items-center py-0.5">
                      <span className="text-slate-500">Siang ({String(dayStartHour).padStart(2, '0')}-{String(nightStartHour).padStart(2, '0')})</span>
                      <span className="font-bold text-[var(--ink)]">{formatRupiah(quote.dayRate)}/j</span>
                    </div>
                    <div className="flex justify-between items-center py-0.5">
                      <span className="text-slate-500">Malam ({String(nightStartHour).padStart(2, '0')}-{String(closeHour).padStart(2, '0')})</span>
                      <span className="font-bold text-indigo-700">{formatRupiah(quote.nightRate)}/j</span>
                    </div>
                    {quote.discountSaved > 0 && (
                      <div className="flex justify-between items-center py-0.5 text-rose-600 font-bold">
                        <span>Diskon ({activeField?.discount_label || 'Promo'})</span>
                        <span>-{formatRupiah(quote.discountSaved)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center py-1 border-t border-slate-100 mt-1">
                      <span className="text-slate-500">Tanggal</span>
                      <span className="font-bold text-[var(--ink)]">{selectedDate ? formatDateIndo(selectedDate) : 'Belum dipilih'}</span>
                    </div>
                    <div className="flex justify-between items-center py-0.5">
                      <span className="text-slate-500">Jam</span>
                      <span className="font-bold text-[var(--ink)] text-right">
                        {selectedHours.length > 0
                          ? `${Math.min(...selectedHours)}:00 - ${Math.max(...selectedHours) + 1}:00 (${quote.hours}j)`
                          : 'Belum dipilih'}
                      </span>
                    </div>
                  </div>

                  {/* Total & Payment Summary */}
                  <div className="pt-2.5 border-t border-slate-100 space-y-2">
                    <div className="flex justify-between items-baseline">
                      <span className="text-[11px] font-sans font-bold text-slate-500 uppercase">Total</span>
                      <span className="font-sans font-extrabold text-lg sm:text-xl text-[var(--ink)] tracking-tight">
                        {formatRupiah(quote.totalPrice)}
                      </span>
                    </div>

                    {quote.totalPrice > 0 && (
                      <div className="p-2.5 sm:p-3 rounded-xl bg-emerald-50/80 border border-emerald-200/80 space-y-1">
                        <div className="flex justify-between items-center text-xs text-[#0B7A3B] font-bold">
                          <span>{paymentType === 'dp_50' ? 'DP 50%' : 'Lunas 100%'}</span>
                          <span className="font-sans text-sm font-extrabold text-[#0B7A3B]">
                            {formatRupiah(quote.payNow)}
                          </span>
                        </div>
                        {quote.remainingAmount > 0 && (
                          <div className="flex justify-between items-center text-[11px] text-slate-500">
                            <span>Sisa di lapangan</span>
                            <span className="font-semibold text-slate-700">{formatRupiah(quote.remainingAmount)}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Step Navigation Action */}
                  <div>
                    {currentStep === 1 ? (
                      <button
                        type="button"
                        disabled={!selectedDate || selectedHours.length === 0 || loading || Boolean(activeField?.maintenance_mode) || (activeField?.status && activeField.status !== 'active')}
                        onClick={handleProceedToPayment}
                        className="w-full h-10 sm:h-11 rounded-xl bg-gradient-to-b from-[#18B85C] to-[#0A803E] hover:from-[#1FCA67] hover:to-[#0B9247] text-white font-sans font-bold text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                      >
                        <span>
                          {(activeField?.maintenance_mode || (activeField?.status && activeField.status !== 'active'))
                            ? 'Booking Ditutup Sementara'
                            : loading ? 'Memproses...' : 'Lanjut Bayar'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleBackToSchedule}
                        className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-sans font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Ubah Jadwal</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* RIGHT COLUMN: Schedule on Step 1 OR Single Payment Card on Step 2 */}
            <div className={currentStep === 2 ? 'w-full space-y-4' : cameFromSchedule ? 'lg:col-span-12 space-y-4' : 'order-1 lg:order-2 lg:col-span-8 space-y-3.5 sm:space-y-5'}>

              {/* Auto-locking transition state when arriving directly from Landing Page */}
              {currentStep === 1 && autoLocking && (
                <div className="bg-white/95 rounded-2xl p-8 border border-emerald-500/20 shadow-xs text-center space-y-2 max-w-md mx-auto">
                  <div className="w-7 h-7 border-2 border-[#12A150] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs sm:text-sm font-bold text-[#0E2A20]">Menyiapkan pembayaran QRIS...</p>
                </div>
              )}

              {/* If autolock failed when coming from Landing Page, show clean retry/back CTA without duplicate calendar */}
              {currentStep === 1 && !autoLocking && cameFromSchedule && (
                <div className="bg-white/95 rounded-2xl p-6 border border-rose-200 shadow-xs text-center space-y-3 max-w-md mx-auto">
                  <AlertCircle className="w-7 h-7 text-rose-500 mx-auto" />
                  <p className="text-xs sm:text-sm font-bold text-[#0E2A20]">
                    {error || 'Slot tidak tersedia. Silakan pilih jadwal lain.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/#jadwal')}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0F7D55] hover:bg-[#0B6644] text-white font-bold text-xs cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Pilih Jadwal Lain</span>
                  </button>
                </div>
              )}

              {/* STEP 1: Calendar first, then Hourly Slots only after date selected (only when entering /booking directly) */}
              {currentStep === 1 && !autoLocking && !cameFromSchedule && (
                <div className="space-y-3.5 sm:space-y-5">

                  {/* 1. Monthly Calendar Card */}
                  <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-5 border border-emerald-500/20 shadow-xs space-y-3 sm:space-y-4">
                    {/* Calendar Month Header */}
                    <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <CalendarIcon className="w-4 h-4 text-[#12A150] shrink-0" />
                        <span className="font-sans font-bold text-sm sm:text-lg text-[var(--ink)]">
                          {monthNames[currentMonth - 1]} {currentYear}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handlePrevMonth}
                          aria-label="Bulan sebelumnya"
                          className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:border-[#12A150] text-[var(--ink)] flex items-center justify-center cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextMonth}
                          aria-label="Bulan berikutnya"
                          className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:border-[#12A150] text-[var(--ink)] flex items-center justify-center cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Days of week */}
                    <div className="grid grid-cols-7 text-center font-sans text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase">
                      {['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'].map(d => (
                        <div key={d} className="py-1">{d}</div>
                      ))}
                    </div>

                    {/* Calendar Days */}
                    <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
                      {Array.from({ length: firstDayIndex }).map((_, i) => (
                        <div key={`empty-${i}`} className="h-9 sm:h-11" />
                      ))}

                      {Array.from({ length: daysInMonth }).map((_, i) => {
                        const dayNum = i + 1;
                        const dateKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                        const isSelected = selectedDate === dateKey;
                        const isPast = dateKey < todayStr;
                        const isToday = dateKey === todayStr;

                        const dayInfo = monthStatus[dateKey];
                        const availableCount = dayInfo ? dayInfo.available_slots : 14;

                        let dotColor = 'bg-emerald-500';
                        if (isPast) dotColor = 'bg-slate-300';
                        else if (availableCount === 0) dotColor = 'bg-rose-500';
                        else if (availableCount <= 5) dotColor = 'bg-amber-400';

                        return (
                          <button
                            key={dateKey}
                            type="button"
                            disabled={isPast}
                            onClick={() => handleSelectDate(dateKey)}
                            className={`relative h-9 sm:h-11 rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer ${isSelected
                              ? 'bg-[#12A150] text-white font-extrabold shadow-sm ring-2 ring-emerald-300'
                              : isPast
                                ? 'text-slate-300 cursor-not-allowed'
                                : isToday
                                  ? 'bg-emerald-50 text-[#12A150] font-extrabold border border-[#12A150]'
                                  : 'bg-slate-50/70 text-[var(--ink)] font-semibold hover:bg-emerald-50 border border-slate-200/70'
                              }`}
                          >
                            <span className="font-sans text-xs sm:text-sm leading-none">{dayNum}</span>
                            <span className={`w-1.5 h-1.5 rounded-full mt-1 ${isSelected ? 'bg-white' : dotColor}`} />
                          </button>
                        );
                      })}
                    </div>

                    {/* Compact Legend */}
                    <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] text-slate-500">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" />Tersedia</span>
                        <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" />Hampir Penuh</span>
                        <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500" />Penuh</span>
                      </div>
                      <span className="font-semibold text-[#0B7A3B]">
                        {String(dayStartHour).padStart(2, '0')}:00 - {String(closeHour).padStart(2, '0')}:00 WIB
                      </span>
                    </div>
                  </div>

                  {/* 2. Hourly Slots Grid Card — ONLY shown after user picks a date */}
                  <div id="booking-time-slots">
                    {!selectedDate ? (
                      <div className="bg-white/95 rounded-2xl p-5 sm:p-6 border border-dashed border-emerald-300 text-center space-y-1.5">
                        <Clock className="w-6 h-6 text-[#12A150] mx-auto opacity-80" />
                        <p className="text-xs sm:text-sm font-bold text-[var(--ink)]">
                          Pilih tanggal di kalender dulu
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Jam tersedia akan muncul setelah tanggal dipilih.
                        </p>
                      </div>
                    ) : (
                      <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-5 border border-emerald-500/20 shadow-xs space-y-3.5">

                        {/* Slot Header */}
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0B7A3B] block">
                              Pilih Jam (Maks. 3 Jam)
                            </span>
                            <h3 className="font-sans font-bold text-sm sm:text-lg text-[var(--ink)]">
                              {formatDate(selectedDate)}
                            </h3>
                          </div>
                          {selectedHours.length > 0 && (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-[#0B7A3B] font-bold text-[11px] shrink-0">
                              {selectedHours.length} Jam
                            </span>
                          )}
                        </div>

                        {loadingDay ? (
                          <div className="py-8 text-center text-xs text-slate-400">Memuat jadwal...</div>
                        ) : (
                          <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
                            {(Array.isArray(daySlots) ? daySlots : [])
                              .filter((slot) => Number(slot.hour) >= dayStartHour && Number(slot.hour) < closeHour)
                              .map((slot) => {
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
                                    className={`p-2 sm:p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between min-h-[60px] sm:min-h-[76px] ${isSelected && isAvailable
                                      ? 'bg-[#12A150] border-[#12A150] text-white shadow-sm cursor-pointer'
                                      : isAvailable
                                        ? 'bg-white border-slate-200 text-[var(--ink)] hover:border-[#12A150] hover:bg-emerald-50/40 cursor-pointer'
                                        : status === 'pending_hold'
                                          ? 'bg-amber-50/70 border-amber-200 text-amber-800 cursor-not-allowed'
                                          : 'bg-slate-50 border-slate-200/60 text-slate-400 cursor-not-allowed opacity-60'
                                      }`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className={`font-sans font-bold text-xs sm:text-sm ${isSelected && isAvailable ? 'text-white' : 'text-[var(--ink)]'}`}>
                                        {String(hour).padStart(2, '0')}:00
                                      </span>
                                      {isSelected && isAvailable ? (
                                        <CheckIcon className="w-3.5 h-3.5 text-white stroke-[3] shrink-0" />
                                      ) : isNight ? (
                                        <Moon className="w-3 h-3 text-indigo-500 shrink-0" />
                                      ) : (
                                        <Sun className="w-3 h-3 text-amber-500 shrink-0" />
                                      )}
                                    </div>

                                    <div className={`text-[10px] sm:text-[11px] font-mono font-bold mt-0.5 ${isSelected && isAvailable ? 'text-emerald-100' : isNight ? 'text-indigo-700' : 'text-slate-600'
                                      }`}>
                                      {formatRupiah(slotRate.final)}
                                    </div>

                                    <div className="mt-1">
                                      <span className={`text-[9px] font-bold ${isSelected && isAvailable
                                        ? 'text-white/90'
                                        : isAvailable
                                          ? 'text-emerald-700'
                                          : status === 'booked'
                                            ? 'text-rose-600'
                                            : status === 'pending_hold'
                                              ? 'text-amber-700'
                                              : 'text-slate-400'
                                        }`}>
                                        {isSelected && isAvailable
                                          ? 'Dipilih'
                                          : isAvailable
                                            ? 'Tersedia'
                                            : status === 'booked'
                                              ? 'Terisi'
                                              : status === 'pending_hold'
                                                ? 'Proses'
                                                : status === 'past'
                                                  ? 'Lewat'
                                                  : 'Tutup'}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                          </div>
                        )}

                        {/* Bottom Action Button */}
                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                          <div className="text-xs font-semibold text-slate-600">
                            {selectedHours.length > 0
                              ? `${Math.min(...selectedHours)}:00 - ${Math.max(...selectedHours) + 1}:00 WIB (${selectedHours.length} jam)`
                              : 'Klik jam untuk memilih'}
                          </div>

                          <button
                            type="button"
                            onClick={handleProceedToPayment}
                            disabled={selectedHours.length === 0 || loading || Boolean(activeField?.maintenance_mode) || (activeField?.status && activeField.status !== 'active')}
                            className="h-10 px-4 sm:px-6 rounded-xl bg-[#12A150] hover:bg-[#0D8741] text-white font-sans font-bold text-xs uppercase tracking-wide flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                          >
                            <span>
                              {(activeField?.maintenance_mode || (activeField?.status && activeField.status !== 'active'))
                                ? 'Ditutup'
                                : loading ? 'Proses...' : 'Lanjut Bayar'}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                </div>
              )}

              {/* STEP 2: Pembayaran Scan QRIS & Bukti Transaksi */}
              {currentStep === 2 && (
                <form onSubmit={handleFinalSubmit} className="bg-white/95 backdrop-blur-md p-4 sm:p-6 rounded-2xl border border-emerald-500/20 shadow-xs space-y-4 sm:space-y-5">
                  <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-sans font-bold text-sm sm:text-lg text-[var(--ink)] truncate">
                        {activeField.name}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {formatDateIndo(selectedDate)} ·{' '}
                        {(lockedHours.length > 0 ? lockedHours : selectedHours).length > 0
                          ? `${Math.min(...(lockedHours.length > 0 ? lockedHours : selectedHours))}:00–${Math.max(...(lockedHours.length > 0 ? lockedHours : selectedHours)) + 1}:00 WIB`
                          : '-'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Chip tier={quote.tariffTier} />
                      <span className="font-sans font-extrabold text-sm sm:text-base text-[#0B7A3B] tabular-nums">
                        {formatRupiah(quote.payNow)}
                      </span>
                    </div>
                  </div>

                  {/* Nama & Nomor WhatsApp Pemesan */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block font-sans text-[11px] font-bold uppercase text-slate-600">
                        Nama Pemesan / Tim *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Nama Anda / Tim"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white font-sans text-xs sm:text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block font-sans text-[11px] font-bold uppercase text-slate-600">
                        WhatsApp Aktif *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="08xxxxxxxxxx"
                        value={customerWhatsapp}
                        onChange={(e) => setCustomerWhatsapp(e.target.value.replace(/\D/g, ''))}
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white font-sans text-xs sm:text-sm text-[var(--ink)] focus:outline-none focus:border-[#12A150]"
                      />
                    </div>
                  </div>

                  {/* Input 4 Anggota Mahasiswa / Karyawan (Nama & NPM/NIP) */}
                  {isCampusTier && (
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-300/80 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="font-sans font-bold text-xs sm:text-sm text-[#0E2A20] flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-[#0F7D55]" />
                          <span>
                            Data 4 Anggota {tariffTier === 'mahasiswa' ? 'Mahasiswa' : 'Karyawan'} *
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${filledMembersCount >= 4
                              ? 'bg-[#0F7D55] text-white'
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                              }`}
                          >
                            {filledMembersCount + 1}/5
                          </span>
                          {savedTeamCount >= 4 && (
                            <button
                              type="button"
                              onClick={handleLoadFavoriteTeam}
                              className="px-2 py-0.5 rounded-lg bg-white border border-emerald-300 text-[#0F7D55] text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Bookmark className="w-3 h-3" />
                              <span>Pakai Tim</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Pemesan (Ketua - Orang ke-1) */}
                      <div className="px-2.5 py-1.5 rounded-lg bg-[#0E3A32] text-white text-[11px] font-semibold flex items-center justify-between gap-2">
                        <span className="truncate">1. {customerName || user?.full_name} (Anda · Ketua)</span>
                        <span className="font-mono text-[10px] text-emerald-200 shrink-0">
                          {user?.identity_number || 'Ketua'}
                        </span>
                      </div>

                      {/* 4 Manual Member Inputs: Nama + NPM/NIP */}
                      <div className="space-y-2">
                        {teamMembers.map((member, idx) => (
                          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-2">
                            <div className="sm:col-span-7">
                              <input
                                type="text"
                                required
                                value={member.full_name}
                                onChange={(e) => handleMemberChange(idx, 'full_name', e.target.value)}
                                placeholder={`Nama ${tariffTier === 'mahasiswa' ? 'Mahasiswa' : 'Karyawan'} ${idx + 2}`}
                                className="w-full h-9 px-2.5 rounded-lg border border-emerald-200 bg-white text-xs text-[#0E2A20] focus:outline-none focus:border-[#0F7D55]"
                              />
                            </div>
                            <div className="sm:col-span-5">
                              <input
                                type="text"
                                required
                                value={member.identity_number}
                                onChange={(e) => handleMemberChange(idx, 'identity_number', e.target.value)}
                                placeholder={tariffTier === 'mahasiswa' ? `NPM ${idx + 2}` : `NIP / ID ${idx + 2}`}
                                className="w-full h-9 px-2.5 rounded-lg border border-emerald-200 bg-white text-xs font-mono text-[#0E2A20] focus:outline-none focus:border-[#0F7D55]"
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      {filledMembersCount >= 4 && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleSaveFavoriteTeam}
                            className="text-[11px] font-bold text-[#0F7D55] hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Bookmark className="w-3 h-3" />
                            <span>Simpan Tim Favorit</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Payment Option Selector */}
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentType('dp_50')}
                      className={`p-3 sm:p-4 rounded-xl border-2 text-left cursor-pointer transition-all ${paymentType === 'dp_50'
                        ? 'border-[#12A150] bg-emerald-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="font-sans font-bold text-xs sm:text-sm text-[var(--ink)]">DP 50%</span>
                        <span className="text-[9px] text-[#0B7A3B] font-bold bg-emerald-100 px-1.5 py-0.5 rounded-full">POPULER</span>
                      </div>
                      <p className="text-[10px] sm:text-xs text-slate-500 mb-1.5">Sisa bayar di lapangan</p>
                      <div className="font-sans text-sm sm:text-base font-extrabold text-[var(--ink)]">
                        {formatRupiah(quote.dpAmount)}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentType('full_100')}
                      className={`p-3 sm:p-4 rounded-xl border-2 text-left cursor-pointer transition-all ${paymentType === 'full_100'
                        ? 'border-[#12A150] bg-emerald-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                    >
                      <div className="font-sans font-bold text-xs sm:text-sm text-[var(--ink)] mb-0.5">Lunas 100%</div>
                      <p className="text-[10px] sm:text-xs text-slate-500 mb-1.5">Langsung main tanpa sisa</p>
                      <div className="font-sans text-sm sm:text-base font-extrabold text-[var(--ink)]">
                        {formatRupiah(quote.totalPrice)}
                      </div>
                    </button>
                  </div>

                  {/* QRIS Official Card */}
                  <QRISCard
                    amount={paymentType === 'full_100' ? quote.totalPrice : quote.dpAmount}
                    bookingCode={`POLI-${(user?.username || 'RSV').toUpperCase().slice(0, 4)}`}
                    qrisImage={activeField?.qris_image_path || null}
                  />

                  {/* File Upload Dropzone */}
                  <div>
                    <label className="block font-sans text-[11px] font-bold uppercase text-slate-600 mb-1.5">
                      Unggah Bukti QRIS *
                    </label>
                    <FileUpload
                      accept="image/*,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                      maxSizeMB={5}
                      selectedFile={proofFile}
                      onFileSelected={(file) => setProofFile(file)}
                    />
                  </div>

                  {error && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="w-full sm:w-auto"
                      onClick={handleBackToSchedule}
                      icon={<ArrowLeft className="w-3.5 h-3.5" />}
                    >
                      Ubah Jadwal
                    </Button>

                    <Button
                      type="submit"
                      variant="accent"
                      size="md"
                      className="w-full sm:w-auto"
                      loading={loading}
                      disabled={!proofFile || (isCampusTier && filledMembersCount < 4)}
                      icon={<CheckCircle2 className="w-4 h-4" />}
                    >
                      Konfirmasi Pembayaran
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