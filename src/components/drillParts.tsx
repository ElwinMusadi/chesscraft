import { useEffect, useRef } from 'react';

/** Baris atas setiap latihan soal: nomor, jumlah benar, dan jalan keluar. */
export function Count({ now, total, right, onQuit }: { now: number; total: number; right: number; onQuit: () => void }) {
  return (
    <div className="drill-count">
      <span>
        Soal {now} dari {total}
      </span>
      <span>{right} benar</span>
      <button type="button" className="link-button" onClick={onQuit}>
        Berhenti
      </button>
    </div>
  );
}

/** Tombol huruf dan angka dari papan ketik, tanpa mengganggu pintasan peramban. */
export function useKeys(onKey: (char: string) => void) {
  const latest = useRef(onKey);
  latest.current = onKey;
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
      latest.current(event.key.toLowerCase());
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);
}
