/** Suara dari peramban atau sistem operasi. Tidak ada berkas suara yang diunduh. */

export type VoiceMode = 'off' | 'read' | 'auto';
export type Tempo = 'slow' | 'medium' | 'fast';

/** Jeda dalam milidetik setelah satu langkah, dan waktu berpikir setelah satu soal. */
export const TEMPOS: Record<Tempo, { move: number; think: number }> = {
  slow: { move: 4000, think: 10000 },
  medium: { move: 2200, think: 7000 },
  fast: { move: 1000, think: 4500 },
};

export type Heard = 'done' | 'stopped' | 'failed';

/** Suara Indonesia, yang terpasang di perangkat didahulukan karena tidak butuh internet. Android lama menulis kodenya "in". */
export function pickSpeaker<T extends Pick<SpeechSynthesisVoice, 'lang' | 'localService'>>(voices: readonly T[]): T | null {
  const local = voices.filter((voice) => /^(id|in)([-_]|$)/i.test(voice.lang));
  return local.find((voice) => voice.localService) ?? local[0] ?? null;
}

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** iPhone hanya mengizinkan suara yang pertama kali diminta langsung oleh sentuhan. */
export function unlockVoice(): void {
  if (!canSpeak()) return;
  const blank = new SpeechSynthesisUtterance(' ');
  blank.volume = 0;
  window.speechSynthesis.speak(blank);
}

export const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const end = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', end);
      resolve();
    };
    const timer = setTimeout(end, ms);
    signal.addEventListener('abort', end);
  });

// Chrome membuang kalimat yang tidak dipegang siapa pun, dan kabar selesainya ikut hilang.
let held: SpeechSynthesisUtterance | null = null;

function sayOne(text: string, speaker: SpeechSynthesisVoice, signal: AbortSignal, onStart?: () => void): Promise<Heard> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve('stopped');
    const synth = window.speechSynthesis;
    const line = new SpeechSynthesisUtterance(text);
    line.voice = speaker;
    line.lang = speaker.lang;
    line.rate = 0.95;
    let started = false;
    const askedAt = Date.now();
    const begin = () => {
      if (!started) onStart?.();
      started = true;
    };
    const end = (how: Heard) => {
      clearTimeout(limit);
      signal.removeEventListener('abort', stop);
      if (held === line) held = null;
      resolve(how);
    };
    const stop = () => {
      synth.cancel();
      end('stopped');
    };
    // Sebagian peramban tidak pernah mengabarkan selesai. Tanpa batas ini, latihan yang berjalan sendiri akan macet.
    const limit = setTimeout(() => {
      synth.cancel();
      end(started ? 'done' : 'failed');
    }, 5000 + text.length * 160);
    line.onstart = begin;
    // Peramban yang membisukan suara langsung mengabarkan selesai tanpa pernah mulai.
    line.onend = () => {
      if (!started && Date.now() - askedAt <= 150) return end('failed');
      begin();
      end('done');
    };
    line.onerror = (event) => end(event.error === 'interrupted' || event.error === 'canceled' ? 'stopped' : 'failed');
    signal.addEventListener('abort', stop);
    held = line;
    synth.speak(line);
  });
}

/** Menyebut beberapa kalimat berurutan. Dipecah karena suara daring sering memutus kalimat yang panjang. */
export async function say(
  lines: readonly string[],
  speaker: SpeechSynthesisVoice,
  signal: AbortSignal,
  /** Dipanggil saat suara pertama benar-benar keluar. */
  onStart?: () => void,
): Promise<Heard> {
  // Kalimat yang datang tepat setelah pembatalan bisa hilang di beberapa peramban.
  await pause(60, signal);
  for (const [index, line] of lines.entries()) {
    const how = await sayOne(line, speaker, signal, index === 0 ? onStart : undefined);
    if (how !== 'done') return how;
  }
  return signal.aborted ? 'stopped' : 'done';
}
