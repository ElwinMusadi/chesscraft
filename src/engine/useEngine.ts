import { useCallback, useEffect, useRef } from 'react';
import type { SearchOptions, SearchResult } from './search';

/** Satu Web Worker per halaman. Permintaan yang tertinggal saat halaman ditutup tidak pernah dijawab. */
export function useEngine(): (fen: string, options?: SearchOptions) => Promise<SearchResult> {
  const worker = useRef<Worker | null>(null);
  const waiting = useRef(new Map<number, (result: SearchResult) => void>());
  const nextId = useRef(0);

  useEffect(() => {
    const active = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const queue = waiting.current;
    active.onmessage = (event: MessageEvent<SearchResult & { id: number }>) => {
      const { id, ...result } = event.data;
      queue.get(id)?.(result);
      queue.delete(id);
    };
    worker.current = active;
    return () => {
      active.terminate();
      queue.clear();
      worker.current = null;
    };
  }, []);

  return useCallback(
    (fen, options) =>
      new Promise((resolve) => {
        const id = ++nextId.current;
        waiting.current.set(id, resolve);
        worker.current?.postMessage({ id, fen, options });
      }),
    [],
  );
}
