import { useEffect, useState } from 'react';
import type { Tables } from './table';

let pending: Promise<Tables> | null = null;

/** Tabel dihitung sekali per kunjungan, di luar utas utama, sekitar satu detik. */
function loadTables(): Promise<Tables> {
  pending ??= new Promise<Tables>((resolve, reject) => {
    const worker = new Worker(new URL('./tableWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<Tables>) => {
      resolve(event.data);
      worker.terminate();
    };
    worker.onerror = () => {
      pending = null;
      worker.terminate();
      reject(new Error('Tabel endgame gagal dihitung'));
    };
  });
  return pending;
}

export function useTables(): { tables: Tables | null; failed: boolean } {
  const [tables, setTables] = useState<Tables | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stale = false;
    loadTables().then(
      (ready) => !stale && setTables(ready),
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, []);
  return { tables, failed };
}
