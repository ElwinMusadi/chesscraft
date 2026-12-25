import { useEffect, useRef, useState } from 'react';
import { canSpeak, pause, pickSpeaker, say } from '../domain/voice';

/** Suara Indonesia di perangkat ini. `undefined` selama daftarnya belum datang, `null` kalau tidak ada. */
export function useSpeaker(): SpeechSynthesisVoice | null | undefined {
  const [speaker, setSpeaker] = useState<SpeechSynthesisVoice | null | undefined>(() =>
    canSpeak() ? (pickSpeaker(window.speechSynthesis.getVoices()) ?? undefined) : null,
  );
  useEffect(() => {
    if (!canSpeak()) return;
    const look = () => {
      const found = pickSpeaker(window.speechSynthesis.getVoices());
      // Daftarnya bisa datang berkali-kali dengan objek baru untuk suara yang sama.
      if (found) setSpeaker((now) => (now?.voiceURI === found.voiceURI ? now : found));
    };
    look();
    window.speechSynthesis.addEventListener('voiceschanged', look);
    const giveUp = setTimeout(() => setSpeaker((now) => now ?? null), 2000);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', look);
      clearTimeout(giveUp);
    };
  }, []);
  return speaker;
}

interface Narration {
  /** `null` berarti diam. */
  speaker: SpeechSynthesisVoice | null;
  /** Berganti setiap kali ada yang baru untuk disebut. */
  step: string;
  lines: readonly string[];
  /** Jeda sebelum maju sendiri, atau `null` kalau pemain yang memajukan. */
  gap: number | null;
  /** Pemain sedang menjawab, jadi beri waktu tambahan. */
  busy?: boolean;
  onStart?: () => void;
  onNext?: () => void;
  onFail?: () => void;
}

/** Menyebut kalimat untuk keadaan sekarang, lalu maju sendiri kalau diminta. Keadaan baru memotong yang lama. */
export function useNarration(now: Narration): void {
  const latest = useRef(now);
  latest.current = now;
  const { speaker, step } = now;
  const auto = now.gap !== null;
  useEffect(() => {
    if (!speaker) return;
    const run = new AbortController();
    void (async () => {
      const how = await say(latest.current.lines, speaker, run.signal, () => latest.current.onStart?.());
      if (run.signal.aborted) return;
      if (how === 'failed') return latest.current.onFail?.();
      if (latest.current.gap === null) return;
      await pause(latest.current.gap, run.signal);
      if (latest.current.busy) await pause(4000, run.signal);
      if (!run.signal.aborted) latest.current.onNext?.();
    })();
    return () => run.abort();
  }, [speaker, step, auto]);
}

/** Layar tetap menyala selama latihan berjalan sendiri. Kalau layar ponsel terkunci, suaranya ikut berhenti. */
export function useAwake(on: boolean): void {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const got = await navigator.wakeLock.request('screen');
        if (over) void got.release();
        else lock = got;
      } catch {
        // Ditolak, misalnya karena baterai hemat. Latihannya tetap jalan.
      }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, [on]);
}
