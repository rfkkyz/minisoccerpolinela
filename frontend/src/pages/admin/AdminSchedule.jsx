import React, { useState, useEffect } from 'react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { adminMenuItems } from './adminMenu';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../api';
import { formatDate, formatHourRange } from '../../utils/format';
import { getErrorMessage } from '../../utils/errorMessage';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { 
  Calendar, ShieldAlert, PlusCircle, Unlock, 
  ChevronLeft, ChevronRight, Lock, CheckCircle2, AlertCircle 
} from 'lucide-react';

export function AdminSchedule() {
  const { user } = useAuth();
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const [fields, setFields] = useState([]);
  const [selectedFieldId, setSelectedFieldId] = useState(1);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [slots, setSlots] = useState([]);
  const [blockedSlots, setBlockedSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Block Modal State
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [blockForm, setBlockForm] = useState({
    start_hour: 8,
    end_hour: 12,
    reason: 'Kegiatan Internal Kampus / Pemeliharaan',
  });
  const [blockError, setBlockError] = useState('');
  const [blockLoading, setBlockLoading] = useState(false);

  const activeField = fields.find((f) => Number(f.id) === Number(selectedFieldId)) || fields[0] || {
    day_start_hour: 6,
    close_hour: 24,
  };
  const openHour = Math.max(0, Math.min(22, Number(activeField.day_start_hour || 6)));
  const closeHour = Math.max(openHour + 1, Math.min(24, Number(activeField.close_hour || 24)));
  const operationalHours = Array.from({ length: closeHour - openHour }, (_, i) => i + openHour);
  const endHourOptions = Array.from({ length: closeHour - openHour }, (_, i) => i + openHour + 1);

  const fetchSchedule = () => {
    setLoading(true);
    Promise.all([
      apiClient.public.fields(),
      apiClient.admin.getSchedule(selectedFieldId, selectedDate),
    ])
      .then(([fieldsRes, scheduleRes]) => {
        if (fieldsRes?.data) {
          const fList = Array.isArray(fieldsRes.data) ? fieldsRes.data : Array.isArray(fieldsRes.data?.fields) ? fieldsRes.data.fields : [];
          setFields(fList);
        }
        if (scheduleRes?.data) {
          const sList = Array.isArray(scheduleRes.data?.slots) ? scheduleRes.data.slots : [];
          const bList = Array.isArray(scheduleRes.data?.blocked_slots) ? scheduleRes.data.blocked_slots : [];
          setSlots(sList);
          setBlockedSlots(bList);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchSchedule();
  }, [selectedFieldId, selectedDate]);

  const openBlockModal = () => {
    setBlockError('');
    setErrorMsg('');
    const defaultStart = Math.max(openHour, Math.min(closeHour - 1, 8));
    const defaultEnd = Math.min(closeHour, defaultStart + 2);
    setBlockForm((prev) => ({
      ...prev,
      start_hour: defaultStart,
      end_hour: defaultEnd,
    }));
    setBlockModalOpen(true);
  };

  const handleBlockSubmit = async (e) => {
    e.preventDefault();
    setBlockError('');
    setFeedbackMsg('');
    setErrorMsg('');

    if (selectedDate < todayStr) {
      setBlockError('Tidak dapat memblokir jadwal pada tanggal yang sudah lewat.');
      return;
    }
    const s = Number(blockForm.start_hour);
    const en = Number(blockForm.end_hour);
    if (en <= s) {
      setBlockError('Jam selesai harus lebih besar dari jam mulai.');
      return;
    }

    setBlockLoading(true);
    try {
      const res = await apiClient.admin.blockSlot({
        field_id: selectedFieldId,
        date: selectedDate,
        start_hour: s,
        end_hour: en,
        reason: blockForm.reason
      });
      setBlockModalOpen(false);
      setFeedbackMsg(res?.message || 'Slot jadwal berhasil diblokir.');
      setTimeout(() => setFeedbackMsg(''), 4000);
      fetchSchedule();
    } catch (err) {
      setBlockError(getErrorMessage(err));
    } finally {
      setBlockLoading(false);
    }
  };

  const handleUnblock = async (blockedId) => {
    if (!window.confirm('Buka kunci slot yang diblokir ini?')) return;
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      await apiClient.admin.unblockSlot(blockedId);
      setFeedbackMsg('Blokir slot berhasil dibuka kembali.');
      setTimeout(() => setFeedbackMsg(''), 3500);
      fetchSchedule();
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    }
  };

  return (
    <DashboardLayout
      role={user?.role === 'superadmin' ? 'superadmin' : 'admin'}
      menuItems={adminMenuItems}
      title="Jadwal & Blokir Slot"
      user={user}
    >
      <PageHeader
        title="Pengaturan Jadwal & Blokir Slot"
        highlightWord="Jadwal"
        subtitle="Kelola jam operasional harian, agenda khusus kampus Polinela, dan jadwal pemeliharaan rumput"
        breadcrumbs={[
          { label: 'BERANDA', path: '/' },
          { label: 'ADMINISTRATOR', path: '/admin' },
          { label: 'JADWAL & BLOKIR' }
        ]}
        actions={
          <Button
            variant="accent"
            size="md"
            icon={<ShieldAlert className="w-4 h-4" />}
            onClick={openBlockModal}
          >
            Blokir Slot Internal
          </Button>
        }
      />

      <div className="-mt-6 space-y-6">
        {feedbackMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Field & Date Control Bar */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {fields.map((f) => (
              <button
                key={f.id}
                onClick={() => setSelectedFieldId(f.id)}
                className={`px-4 py-2 rounded-xl text-xs font-mono font-bold uppercase transition-colors cursor-pointer ${
                  selectedFieldId === f.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-500 uppercase">TANGGAL:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>
        </div>

        {/* Blocked Slots Active on This Day */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
          <h3 className="text-sm font-mono uppercase font-bold text-slate-700 flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-600" />
            <span>DAFTAR SLOT TERBLOKIR (INTERNAL KAMPUS / MAINTENANCE)</span>
          </h3>

          {blockedSlots.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {blockedSlots.map((b) => {
                const startH = b.start_hour ?? b.hour ?? 0;
                const endH = b.end_hour ?? (Number(startH) + 1);
                return (
                <div key={b.id} className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between font-mono text-xs">
                  <div>
                    <div className="font-bold text-amber-900">{b.reason || 'Kegiatan Internal Kampus'}</div>
                    <div className="text-[11px] text-amber-700 mt-0.5">
                      {formatDate(b.booking_date || b.date || selectedDate)}, Jam {String(startH).padStart(2, '0')}:00 - {String(endH).padStart(2, '0')}:00 WIB
                    </div>
                  </div>

                  <button
                    onClick={() => handleUnblock(b.id)}
                    className="py-1.5 px-3 rounded-xl bg-white border border-amber-300 text-amber-800 hover:bg-amber-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Buka Blokir</span>
                  </button>
                </div>
                );
              })}
            </div>
          ) : (
            <div className="py-6 text-center text-xs font-mono text-slate-400">
              Tidak ada jam yang diblokir untuk tanggal ini.
            </div>
          )}
        </div>

        {/* Hourly Matrix for Day */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
          <h3 className="text-sm font-mono uppercase font-bold text-slate-700">
            KETERSEDIAAN SLOT ({String(openHour).padStart(2, '0')}:00 - {String(closeHour).padStart(2, '0')}:00 WIB)
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 font-mono text-xs">
            {operationalHours.map((hr) => {
              const safeSlots = Array.isArray(slots) ? slots : [];
              const safeBlocked = Array.isArray(blockedSlots) ? blockedSlots : [];
              const slot = safeSlots.find((s) => Number(s.hour) === hr);
              const blockedItem = safeBlocked.find((b) => Number(b.hour) === hr);
              const status = blockedItem ? 'blocked' : (slot?.booking?.payment_status || slot?.status || 'available');
              const customerName = slot?.booking?.customer_name || slot?.customer_name || (blockedItem ? blockedItem.reason : '');

              let color = 'bg-emerald-50 border-emerald-200 text-emerald-800';
              let label = 'Tersedia';

              if (status === 'booked' || status === 'fully_paid') {
                color = 'bg-rose-50 border-rose-200 text-rose-800';
                label = 'Lunas';
              } else if (status === 'dp_paid_50') {
                color = 'bg-blue-50 border-blue-200 text-blue-800';
                label = 'DP 50%';
              } else if (status === 'pending_hold' || status === 'pending_payment' || status === 'pending_verification') {
                color = 'bg-amber-50 border-amber-200 text-amber-800';
                label = 'Dalam Proses';
              } else if (status === 'blocked') {
                color = 'bg-slate-200 border-slate-300 text-slate-700';
                label = 'Diblokir';
              }

              return (
                <div key={hr} className={`p-3 rounded-2xl border ${color} text-center`}>
                  <div className="font-bold text-sm">{String(hr).padStart(2, '0')}:00</div>
                  <div className="text-[10px] uppercase font-semibold mt-1">{label}</div>
                  {customerName && (
                    <div className="text-[9px] truncate mt-1 opacity-75" title={customerName}>{customerName}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* Block Slot Modal */}
      {blockModalOpen && (
        <Modal
          isOpen={blockModalOpen}
          onClose={() => setBlockModalOpen(false)}
          title="Blokir Slot Jadwal Internal Kampus"
        >
          <form onSubmit={handleBlockSubmit} className="space-y-4 font-mono text-xs">
            {blockError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-sans font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{blockError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-slate-500 uppercase font-semibold">Alasan Pemblokiran</label>
              <input
                type="text"
                required
                value={blockForm.reason}
                onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })}
                placeholder="Contoh: Turnamen Rektor Cup / Pemeliharaan Rumput"
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-slate-500 uppercase font-semibold">Jam Mulai</label>
                <select
                  value={blockForm.start_hour}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    setBlockForm((prev) => ({
                      ...prev,
                      start_hour: nextStart,
                      end_hour: prev.end_hour <= nextStart ? Math.min(closeHour, nextStart + 1) : prev.end_hour,
                    }));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                >
                  {operationalHours.map((h) => (
                    <option key={h} value={h}>{String(h).padStart(2, '0')}:00 WIB</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-slate-500 uppercase font-semibold">Jam Selesai</label>
                <select
                  value={blockForm.end_hour}
                  onChange={(e) => setBlockForm({ ...blockForm, end_hour: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                >
                  {endHourOptions.filter((h) => h > Number(blockForm.start_hour)).map((h) => (
                    <option key={h} value={h}>{String(h).padStart(2, '0')}:00 WIB</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBlockModalOpen(false)}
                className="py-2 px-4 rounded-xl border border-slate-200"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={blockLoading}
                className="py-2 px-5 rounded-xl bg-amber-600 text-white font-bold uppercase"
              >
                {blockLoading ? 'Memblokir...' : 'Tutup Slot'}
              </button>
            </div>
          </form>
        </Modal>
      )}

    </DashboardLayout>
  );
}

export default AdminSchedule;

