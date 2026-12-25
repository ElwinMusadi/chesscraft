import { useEffect, useState } from 'react';
import { dayKey } from '../domain/schedule';

/** Tanggal hari ini. Ikut berganti kalau tab dibiarkan terbuka melewati tengah malam. */
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey(new Date()));
  useEffect(() => {
    const check = () => setToday(dayKey(new Date()));
    const timer = setInterval(check, 60_000);
    // Penghitung waktu tab yang tersembunyi bisa tertahan, jadi diperiksa lagi saat tab dibuka.
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}
