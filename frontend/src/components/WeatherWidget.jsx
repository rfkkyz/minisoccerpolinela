import React, { useEffect, useState } from 'react';
import { CloudSun, Wind, MapPin, RefreshCw } from 'lucide-react';
import apiClient from '../api';

export function WeatherWidget() {
  const [weather, setWeather] = useState(null);
  const [source, setSource] = useState('');
  const [loading, setLoading] = useState(true);

  const loadWeather = () => {
    setLoading(true);
    apiClient.enterprise.getWeather()
      .then((res) => {
        if (res?.data) {
          setWeather(res.data);
          setSource(res.source || 'cache');
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadWeather();
  }, []);

  if (loading && !weather) return null;
  if (!weather) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-6">
      <div className="bg-white border border-emerald-200/80 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#12A150] shrink-0">
            <CloudSun className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Info Cuaca Lapangan Real-Time
              </span>
              <span className="text-[11px] text-slate-500">
                Sumber: {source === 'db_cache' ? 'Cache Basis Data (30m)' : 'Open-Meteo Live'}
              </span>
            </div>
            <div className="text-sm sm:text-base font-bold text-[#0E2A20] mt-1">
              {weather.condition} ({weather.temperature_c}°C)
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-3 mt-0.5 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                {weather.location}
              </span>
              <span className="inline-flex items-center gap-1">
                <Wind className="w-3.5 h-3.5 text-emerald-600" />
                Angin {weather.windspeed_kmh} km/jam
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={loadWeather}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors self-start sm:self-center cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang Cuaca
        </button>
      </div>
    </section>
  );
}

export default WeatherWidget;
