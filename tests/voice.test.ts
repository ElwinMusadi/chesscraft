import { Chess } from 'chess.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPENINGS } from '../src/data';
import { checkpoints, makeAsk, type Ask } from '../src/domain/blind';
import { AREAS, SQUARES } from '../src/domain/coords';
import { compileOpening } from '../src/domain/course';
import { notationPool } from '../src/domain/notation';
import { buildPlies } from '../src/domain/pgn';
import {
  aloud,
  answerWords,
  CALL_NAMES,
  correctionWords,
  hearWords,
  moveWords,
  plyWords,
  recapWords,
  scoreWords,
  soundsAlike,
  verdictWords,
} from '../src/domain/spoken';
import { sanitizeState } from '../src/domain/store';
import { pause, pickSpeaker, say, TEMPOS } from '../src/domain/voice';

const lines = OPENINGS.flatMap((opening) => compileOpening(opening).lines);
const plies = (text: string) => buildPlies(text.split(' ').map((san) => ({ san })));
/** Yang tidak boleh sampai ke mesin suara: petak berangka (termasuk di dalam "Nbd7"), tanda skak, dan rokade. */
const RAW = /[a-h][1-8]|O-O|[+#=]|\d\.|undefined/;

function seeded(seed: number) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}

describe('kalimat untuk telinga', () => {
  it('petak, lajur, dan baris menjadi kata', () => {
    expect(aloud('Putih, kuda ke f3.')).toBe('Putih, kuda ke F tiga.');
    expect(aloud('Kuda dari lajur b ke d7, skak.')).toBe('Kuda dari lajur B ke D tujuh, skak.');
    expect(aloud('Benteng dari baris 1 ke e1.')).toBe('Benteng dari baris satu ke E satu.');
    expect(aloud('Gajah ke b4.', true)).toBe('Gajah ke Bella empat.');
    expect(aloud('Pion dari lajur e mengambil di d4.', true)).toBe('Pion dari lajur Eva mengambil di David empat.');
    expect(Object.entries(CALL_NAMES).every(([file, name]) => name[0].toLowerCase() === file)).toBe(true);
  });

  it('semua langkah di semua varian terucap tanpa notasi mentah', () => {
    for (const line of lines) {
      for (const ply of line.plies) {
        const words = aloud(plyWords(ply));
        expect(words, `${line.id} ${ply.san}`).not.toMatch(RAW);
        expect(words, `${line.id} ${ply.san}`).toMatch(ply.color === 'w' ? /^Putih, [a-z]/ : /^Hitam, [a-z]/);
      }
      const recap = recapWords(line.plies, line.plies.length).map((row) => aloud(row));
      expect(recap).toHaveLength(Math.ceil(line.plies.length / 2));
      for (const row of recap) expect(row.replace(/^Langkah \d+\./, '')).not.toMatch(RAW);
    }
  });

  it('semua soal, jawaban, dan jejaknya juga', () => {
    const random = seeded(23);
    for (const line of lines) {
      const asked = new Set<string>();
      checkpoints(line.plies.length).forEach((count, turn) => {
        const ask: Ask = makeAsk(line.plies, count, turn, asked, random);
        asked.add(ask.key);
        for (const text of [ask.text, ...verdictWords(ask, 'right'), ...verdictWords(ask, 'wrong'), ...verdictWords(ask, 'skipped')]) {
          expect(aloud(text), `${line.id} ${count}`).not.toMatch(RAW);
        }
        // Jejak yang didengar berakhir di petak yang sama dengan jawabannya.
        if (ask.kind === 'where' && ask.answer !== 'taken') expect(ask.said).toMatch(new RegExp(`ke ${ask.answer}\\.$`));
        if (ask.kind === 'where' && ask.answer === 'taken') expect(ask.said).toMatch(/[Dd]iambil di/);
      });
    }
  });

  it('jejak bidak dan ringkasan langkah enak didengar', () => {
    const moves = plies('e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6');
    const random = seeded(2);
    const said = new Set(Array.from({ length: 200 }, () => makeAsk(moves, 8, 0, new Set(), random).said));
    expect(said).toContain('Dari g1 ke f3, lalu ke d4.');
    expect(said).toContain('Dari d2 ke d4, dan diambil di sana.');
    expect(recapWords(moves, 3)).toEqual(['Langkah 1. Pion ke e4. Pion ke e5.', 'Langkah 2. Kuda ke f3.']);
    expect(answerWords({ kind: 'what', answer: 'bn' })).toBe('kuda Hitam');
  });
});

describe('petak yang didengar', () => {
  it('semua petak, lajur, dan baris terucap sebagai kata, dan tidak ada dua yang sama', () => {
    for (const callNames of [false, true]) {
      const words = new Set<string>();
      for (const item of [...AREAS[0].items, ...AREAS[1].items, ...SQUARES]) {
        const [said] = hearWords(item).map((text) => aloud(text, callNames));
        expect(said, item).not.toMatch(RAW);
        expect(said, item).not.toMatch(/\d/);
        words.add(said);
      }
      expect(words.size).toBe(80);
    }
    expect(aloud(hearWords('b4')[0])).toBe('B empat.');
    expect(aloud(hearWords('b')[0], true)).toBe('lajur Bella.');
    expect(hearWords('b4', 'd4').map((text) => aloud(text))).toEqual(['Itu D empat.', 'Yang diminta B empat.']);
    expect(aloud(hearWords('3', '5')[0])).toBe('Itu baris lima.');
  });

  it('mirip di telinga hanya kalau hurufnya B, D, E, atau G dan angkanya sama', () => {
    expect(soundsAlike('d4', 'e4')).toBe(true);
    expect(soundsAlike('b', 'g')).toBe(true);
    expect(soundsAlike('d4', 'e5')).toBe(false);
    expect(soundsAlike('a4', 'b4')).toBe(false);
    expect(soundsAlike('3', '4')).toBe(false);
    expect(soundsAlike('d4', 'd4')).toBe(false);
  });
});

describe('langkah yang didengar', () => {
  const pool = [...notationPool(OPENINGS.flatMap((opening) => compileOpening(opening).lines)).values()].flat();

  it('semua soal terucap sebagai kata, dan petak asalnya disebut tepat sekali kalau diminta', () => {
    for (const item of pool) {
      for (const origin of [false, true]) {
        const said = aloud(moveWords(item, origin));
        expect(said, item.san).not.toMatch(RAW);
        expect(said, item.san).not.toMatch(/\d/);
      }
      if (item.topic === 'rokade') continue;
      const full = moveWords(item, true);
      expect(full, item.san).toMatch(new RegExp(`^\\S+ ${item.from} (?:ke|mengambil di) ${item.to}\\b`));
      expect(full, item.san).not.toContain('dari');
    }
  });

  it('kalimatnya hanya cocok dengan satu langkah sah di papan itu', () => {
    // Satu posisi dari setiap 12 soal, ditambah semua soal pembeda yang paling mudah rancu.
    for (const item of pool.filter((entry, index) => index % 12 === 0 || entry.topic === 'pembeda')) {
      const moves = new Chess(item.fen).moves({ verbose: true });
      for (const origin of [false, true]) {
        const same = moves.filter((move) => moveWords(move, origin) === moveWords(item, origin));
        expect(same.map((move) => move.san), `${item.fen} ${item.san}`).toEqual([item.san]);
      }
    }
  });

  it('menyebut contoh dengan dan tanpa petak asal', () => {
    const say = (san: string, from: string) => [false, true].map((origin) => moveWords({ san, from }, origin));
    expect(say('Nc3', 'b1')).toEqual(['Kuda ke c3.', 'Kuda b1 ke c3.']);
    expect(say('Nbd7', 'b8')).toEqual(['Kuda dari lajur b ke d7.', 'Kuda b8 ke d7.']);
    expect(say('R1d3', 'd1')).toEqual(['Benteng dari baris 1 ke d3.', 'Benteng d1 ke d3.']);
    expect(say('exd5', 'e4')).toEqual(['Pion dari lajur e mengambil di d5.', 'Pion e4 mengambil di d5.']);
    expect(say('bxa1=Q', 'b2')[1]).toBe('Pion b2 mengambil di a1, menjadi menteri.');
    expect(say('Qxf7#', 'h5')[1]).toBe('Menteri h5 mengambil di f7, mat.');
    expect(say('O-O', 'e1')).toEqual(['Rokade pendek.', 'Rokade pendek.']);
  });

  it('koreksinya selalu dua kalimat yang berbeda, juga untuk langkah yang tidak sah', () => {
    const start = { fen: new Chess().fen(), san: 'Nc3', from: 'b1' };
    expect(correctionWords(start, { from: 'g1', to: 'f3', san: 'Nf3' }, false)).toEqual(['Kuda ke f3.', 'Kuda ke c3.']);
    expect(correctionWords(start, { from: 'b1', to: 'e3' }, false)).toEqual(['Kuda ke e3.', 'Kuda ke c3.']);
    expect(correctionWords(start, { from: 'b1', to: 'e3' }, true)).toEqual(['Kuda b1 ke e3.', 'Kuda b1 ke c3.']);
    expect(correctionWords(start, { from: 'g1', to: 'c3' }, false)).toEqual(['Kuda g1 ke c3.', 'Kuda b1 ke c3.']);
  });
});

describe('hasil yang disebut', () => {
  it('soal yang dijawab dalam hati tidak dihitung salah', () => {
    expect(scoreWords(3, 5, 0)).toBe('3 benar dari 5');
    expect(scoreWords(1, 5, 3)).toBe('1 benar dari 2 yang dijawab di layar');
    expect(scoreWords(0, 5, 5)).toBe('5 soal didengarkan sampai akhir');
  });
});

describe('memilih suara', () => {
  it('mengenali kode Indonesia lama dan baru, dan mendahulukan yang terpasang', () => {
    const voice = (lang: string, localService: boolean) => ({ lang, localService });
    expect(pickSpeaker([voice('en-US', true), voice('it-IT', true), voice('is-IS', true)])).toBeNull();
    expect(pickSpeaker([voice('id-ID', false), voice('id-ID', true)])?.localService).toBe(true);
    expect(pickSpeaker([voice('en-US', true), voice('in_ID', false)])?.lang).toBe('in_ID');
  });

  it('pilihan yang rusak kembali ke bawaan', () => {
    const settings = sanitizeState({ version: 1, settings: { voice: 'teriak', tempo: 9, callNames: 'ya' } })!.settings;
    expect(settings).toMatchObject({ voice: 'off', tempo: 'medium', callNames: false, sayOrigin: true });
    expect(sanitizeState({ version: 1, settings: { sayOrigin: false } })!.settings.sayOrigin).toBe(false);
    expect(sanitizeState({ version: 1, settings: { voice: 'auto', tempo: 'slow', callNames: true } })!.settings).toMatchObject({
      voice: 'auto',
      tempo: 'slow',
      callNames: true,
    });
    expect(TEMPOS.slow.think).toBeGreaterThan(TEMPOS.fast.think);
  });
});

describe('pembaca suara', () => {
  interface Fake {
    text: string;
    onstart?: () => void;
    onend?: () => void;
    onerror?: (event: { error: string }) => void;
  }
  const speaker = { lang: 'id-ID' } as SpeechSynthesisVoice;
  let spoken: Fake[] = [];
  let cancelled = 0;

  beforeEach(() => {
    vi.useFakeTimers();
    spoken = [];
    cancelled = 0;
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    vi.stubGlobal('window', { speechSynthesis: { speak: (line: Fake) => spoken.push(line), cancel: () => cancelled++ } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('kalimat berikutnya menunggu yang sebelumnya selesai', async () => {
    const heard = say(['satu', 'dua'], speaker, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(100);
    expect(spoken.map(({ text }) => text)).toEqual(['satu']);
    spoken[0].onstart!();
    spoken[0].onend!();
    await vi.advanceTimersByTimeAsync(1);
    expect(spoken.map(({ text }) => text)).toEqual(['satu', 'dua']);
    spoken[1].onstart!();
    spoken[1].onend!();
    expect(await heard).toBe('done');
  });

  it('selesai seketika tanpa pernah mulai berarti suaranya tidak keluar', async () => {
    const heard = say(['satu', 'dua'], speaker, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(100);
    spoken[0].onend!();
    expect(await heard).toBe('failed');
    expect(spoken).toHaveLength(1);
  });

  it('dibatalkan sebelum bicara berarti tidak ada suara sama sekali', async () => {
    const run = new AbortController();
    const heard = say(['satu'], speaker, run.signal);
    run.abort();
    await vi.advanceTimersByTimeAsync(100);
    expect(await heard).toBe('stopped');
    expect(spoken).toEqual([]);
  });

  it('dibatalkan di tengah kalimat memotong suaranya', async () => {
    const run = new AbortController();
    const heard = say(['satu', 'dua'], speaker, run.signal);
    await vi.advanceTimersByTimeAsync(100);
    run.abort();
    expect(await heard).toBe('stopped');
    expect(cancelled).toBe(1);
    expect(spoken).toHaveLength(1);
  });

  it('tidak macet saat peramban lupa mengabarkan selesai, dan melapor kalau tidak pernah mulai', async () => {
    const forgot = say(['satu'], speaker, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(100);
    spoken[0].onstart!();
    await vi.advanceTimersByTimeAsync(10000);
    expect(await forgot).toBe('done');
    const mute = say(['dua'], speaker, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(10000);
    expect(await mute).toBe('failed');
    const refused = say(['tiga'], speaker, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(100);
    spoken[2].onerror!({ error: 'not-allowed' });
    expect(await refused).toBe('failed');
  });

  it('mengabarkan kapan suara pertama keluar, juga kalau peramban lupa mengabarkan mulai', async () => {
    let starts = 0;
    const heard = say(['satu', 'dua'], speaker, new AbortController().signal, () => starts++);
    await vi.advanceTimersByTimeAsync(400);
    expect(starts).toBe(0);
    spoken[0].onstart!();
    expect(starts).toBe(1);
    spoken[0].onend!();
    await vi.advanceTimersByTimeAsync(1);
    spoken[1].onstart!();
    spoken[1].onend!();
    expect(await heard).toBe('done');
    expect(starts).toBe(1);
    const quiet = say(['tiga'], speaker, new AbortController().signal, () => starts++);
    await vi.advanceTimersByTimeAsync(900);
    spoken[2].onend!();
    expect(await quiet).toBe('done');
    expect(starts).toBe(2);
  });

  it('jeda berhenti begitu dibatalkan', async () => {
    const run = new AbortController();
    let over = false;
    void pause(5000, run.signal).then(() => (over = true));
    await vi.advanceTimersByTimeAsync(1000);
    expect(over).toBe(false);
    run.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(over).toBe(true);
  });
});
