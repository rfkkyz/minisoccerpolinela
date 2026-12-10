import React, { useState, useEffect, useRef } from 'react';
import { Clock } from 'lucide-react';

export function Countdown({
  targetDate,
  targetTime,
  onExpire,
  onTick,
  className = '',
  label = 'Sisa Waktu:'
}) {
  const effectiveTarget = targetDate || targetTime;
  const [timeLeft, setTimeLeft] = useState(() => {
    if (!effectiveTarget) return 0;
    return Math.max(0, Math.floor((new Date(effectiveTarget).getTime() - Date.now()) / 1000));
  });

  const expiredFiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  const onTickRef = useRef(onTick);
  onExpireRef.current = onExpire;
  onTickRef.current = onTick;

  useEffect(() => {
    if (!effectiveTarget) return;
    expiredFiredRef.current = false;

    const calculate = () => {
      const diff = Math.max(0, Math.floor((new Date(effectiveTarget).getTime() - Date.now()) / 1000));
      setTimeLeft(diff);
      if (onTickRef.current) onTickRef.current(diff);
      if (diff === 0 && !expiredFiredRef.current) {
        expiredFiredRef.current = true;
        if (onExpireRef.current) onExpireRef.current();
      }
    };

    calculate();
    const interval = setInterval(calculate, 1000);
    return () => clearInterval(interval);
  }, [effectiveTarget]);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const isUrgent = timeLeft <= 60 && timeLeft > 0;

  return (
    <div
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 font-mono px-3 py-1 rounded-lg border text-xs select-none ${
        isUrgent
          ? 'bg-rose-100 text-rose-800 border-rose-300 animate-pulse'
          : 'bg-emerald-100 text-emerald-900 border-emerald-300'
      } ${className}`}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" />
      {label && <span>{label}</span>}
      <span className="font-extrabold text-sm tabular-nums">
        {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
      </span>
    </div>
  );
}

export default Countdown;

