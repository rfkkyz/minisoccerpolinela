import React, { useState } from 'react';
import { Bot, X, Send, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import apiClient from '../api';

export function AiAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Halo! Saya Asisten AI Mini Soccer Polinela. Tanyakan tarif resmi, cek jadwal slot kosong (mis. "jadwal kosong 2026-12-20"), atau cek status kode booking Anda.',
      meta: null
    }
  ]);

  const sendMessage = async (e) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || sending) return;
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setInput('');
    setSending(true);

    try {
      const res = await apiClient.ai.chat(q);
      const data = res?.data || {};
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.answer || 'Tidak ada jawaban tersedia.',
          meta: {
            tool: data.tool_used,
            masked: data.redacted_pii_count,
            approval: data.approval_queued,
            quota: data.quota
          }
        }
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err?.response?.data?.message || 'Layanan asisten sedang sibuk. Silakan coba kembali.',
          meta: null
        }
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 font-sans print:hidden">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 bg-[#12A150] hover:bg-[#0E8540] text-white px-4 py-3 rounded-full shadow-lg border border-emerald-400/40 transition-all cursor-pointer"
          title="Buka Asisten AI Polinela"
        >
          <Bot className="w-5 h-5" />
          <span className="text-xs font-bold tracking-wide hidden sm:inline">Asisten AI</span>
        </button>
      ) : (
        <div className="w-[340px] sm:w-[380px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[540px]">
          <div className="bg-[#0E2A20] text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-emerald-300" />
              </div>
              <div>
                <div className="text-sm font-bold leading-tight">Asisten AI Polinela</div>
                <div className="text-[10px] text-emerald-300 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Penyamaran PII Aktif & Baca-Saja
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 text-slate-300 hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50 min-h-[260px]">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#12A150] text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm shadow-2xs'
                  }`}
                >
                  {m.text}
                </div>
                {m.meta && (
                  <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] text-slate-500">
                    {m.meta.tool && (
                      <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded">
                        <Wrench className="w-2.5 h-2.5" /> Tool: {m.meta.tool}
                      </span>
                    )}
                    {m.meta.masked > 0 && (
                      <span className="bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded">
                        {m.meta.masked} data pribadi disamarkan
                      </span>
                    )}
                    {m.meta.approval && (
                      <span className="bg-purple-50 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded">
                        Antrean Persetujuan Pengelola
                      </span>
                    )}
                    {m.meta.quota && (
                      <span className="text-slate-400">
                        Sisa kuota: {m.meta.quota.remaining}/{m.meta.quota.limit}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="text-xs text-slate-500 italic">Menyusun jawaban dari data sistem...</div>
            )}
          </div>

          <form onSubmit={sendMessage} className="p-2.5 bg-white border-t border-slate-200 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tanya tarif, jadwal kosong, atau status..."
              className="flex-1 text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={sending}
              className="px-3 py-2 rounded-xl bg-[#12A150] hover:bg-[#0E8540] text-white disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default AiAssistantWidget;
