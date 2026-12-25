import type { Side } from './types';

export const FILES = 'abcdefgh';
export const RANKS = '12345678';
export const SQUARES: string[] = [...RANKS].flatMap((rank) => [...FILES].map((file) => file + rank));

/** Cari: nama ke petak. Sebut: petak ke nama. Dengar: suara ke petak. Warna: nama ke terang atau gelap, tanpa papan. */
export type Drill = 'find' | 'name' | 'hear' | 'color';
export const DRILLS: readonly Drill[] = ['find', 'name', 'hear', 'color'];

export const DRILL_NAMES: Record<Drill, string> = {
  find: 'Cari petak',
  name: 'Sebut petak',
  hear: 'Dengar petak',
  color: 'Warna petak',
};

export interface Area {
  id: string;
  name: string;
  items: string[];
}

const block = (files: string, ranks: string) => [...ranks].flatMap((rank) => [...files].map((file) => file + rank));

/** Urutannya adalah urutan belajar: garis dulu, lalu pusat, lalu seperempat papan, baru semuanya. */
export const AREAS: Area[] = [
  { id: 'lajur', name: 'Lajur a sampai h', items: [...FILES] },
  { id: 'baris', name: 'Baris 1 sampai 8', items: [...RANKS] },
  { id: 'pusat', name: 'Pusat, c3 sampai f6', items: block('cdef', '3456') },
  { id: 'a1', name: 'a1 sampai d4', items: block('abcd', '1234') },
  { id: 'e1', name: 'e1 sampai h4', items: block('efgh', '1234') },
  { id: 'a5', name: 'a5 sampai d8', items: block('abcd', '5678') },
  { id: 'e5', name: 'e5 sampai h8', items: block('efgh', '5678') },
  { id: 'semua', name: 'Seluruh papan', items: SQUARES },
];

export const areaById = (id: string | null | undefined): Area => AREAS.find((area) => area.id === id) ?? AREAS[2];

export const isDark = (square: string) => (FILES.indexOf(square[0]) + 1 + Number(square[1])) % 2 === 0;

/** Semua petak yang diwakili sebuah jawaban: satu petak, satu lajur, atau satu baris. */
export const squaresOf = (item: string): string[] =>
  item.length === 2 ? [item] : SQUARES.filter((square) => square.includes(item));

/** Apakah petak yang diketuk menjawab pertanyaan ini. */
export const answers = (item: string, square: string) => (item.length === 2 ? item === square : square.includes(item));

export const itemName = (item: string) => (item.length === 2 ? item : FILES.includes(item) ? `lajur ${item}` : `baris ${item}`);

/** Bagian nama petak yang ditanyakan: untuk soal lajur hanya hurufnya, untuk baris hanya angkanya. */
export const partOf = (item: string, square: string) =>
  item.length === 2 ? square : FILES.includes(item) ? square[0] : square[1];

// ---------- Hafalan ----------

/** Nilai 0 sampai 5 untuk setiap petak. Kunci memuat latihan dan sisi papan. */
export type Skills = Record<string, number>;

export const TOP = 5;
export const KNOWN = 4;
/** Dengan huruf dan angka di tepi papan, jawaban benar belum membuktikan hafal. */
const HELPED_TOP = 2;
/**
 * Batas cepat dalam milidetik. Menyebut butuh dua ketukan, jadi lebih longgar.
 * Mendengar dihitung sejak suaranya mulai, dan satu petak butuh 0,6 sampai 1,2 detik untuk disebut.
 */
export const FAST: Record<Drill, number> = { find: 2500, name: 3500, hear: 3500, color: 3000 };

/** Warna petak tidak bergantung pada sisi papan. */
export const skillKey = (drill: Drill, side: Side, item: string) =>
  drill === 'color' ? `color:${item}` : `${drill}:${side}:${item}`;

const KEY = /^(?:color:[a-h][1-8]|(?:find|name|hear):[wb]:(?:[a-h][1-8]|[a-h]|[1-8]))$/;

export function sanitizeSkills(input: unknown): Skills {
  const skills: Skills = {};
  if (typeof input !== 'object' || input === null) return skills;
  for (const [key, raw] of Object.entries(input)) {
    const value = Math.trunc(Number(raw));
    if (KEY.test(key) && value >= 0 && value <= TOP) skills[key] = value;
  }
  return skills;
}

export function grade(before: number | undefined, answer: { right: boolean; ms: number; drill: Drill; helped: boolean }): number {
  const now = before ?? 0;
  if (!answer.right) return Math.max(0, now - 2);
  if (answer.helped) return Math.max(now, Math.min(HELPED_TOP, now + 1));
  // Benar tetapi lambat berarti masih menghitung dari tepi, belum hafal.
  if (answer.ms > FAST[answer.drill]) return Math.max(now, Math.min(KNOWN - 1, now + 1));
  return Math.min(TOP, now + 1);
}

export type Tone = 'none' | 'white' | 'yellow' | 'pink';

/** Warna di peta memakai urutan lembar yang sama dengan pembukaan. */
export function toneOf(value: number | undefined): Tone {
  if (value === undefined) return 'none';
  return value >= KNOWN ? 'pink' : value >= 2 ? 'yellow' : 'white';
}

export const knownCount = (skills: Skills, drill: Drill, side: Side, items: readonly string[]) =>
  items.filter((item) => (skills[skillKey(drill, side, item)] ?? 0) >= KNOWN).length;

export interface Plan {
  drill: Drill;
  side: Side;
  area: Area;
}

/** Langkah belajar berikutnya: selesaikan satu wilayah dalam dua arah sebelum pindah, sisi Putih lebih dulu. */
export function nextPlan(skills: Skills): Plan | null {
  for (const side of ['w', 'b'] as const) {
    for (const area of AREAS) {
      for (const drill of ['find', 'name'] as const) {
        if (knownCount(skills, drill, side, area.items) < area.items.length) return { drill, side, area };
      }
    }
  }
  return null;
}

/** "c3", "c3 dan d4", atau "c3, d4, dan e5". */
export const nameList = (names: readonly string[]) =>
  names.length < 3 ? names.join(' dan ') : `${names.slice(0, -1).join(', ')}, dan ${names[names.length - 1]}`;

/** Petak yang lemah muncul lebih sering, dan soal yang baru saja keluar ditahan dulu. */
export function pickItem(
  items: readonly string[],
  valueOf: (item: string) => number | undefined,
  recent: readonly string[],
  random: () => number = Math.random,
): string {
  // Kalau pilihannya sedikit, yang ditahan ikut berkurang. slice(-0) mengambil semuanya, jadi dihitung dari depan.
  const hold = new Set(recent.slice(Math.max(0, recent.length - Math.min(3, items.length - 1))));
  const open = items.filter((item) => !hold.has(item));
  const weights = open.map((item) => 1 + (TOP - (valueOf(item) ?? 1)) ** 1.6);
  let mark = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let index = 0; index < open.length; index++) {
    mark -= weights[index];
    if (mark < 0) return open[index];
  }
  return open[open.length - 1];
}

/** Satu soal koordinat. */
export interface Question {
  drill: Drill;
  side: Side;
  item: string;
}

/** Pemasok soal untuk satu sesi. Papan soalnya tidak perlu tahu dari mana soal berasal. */
export interface Supply {
  /** Soal berikutnya setelah sekian jawaban, atau null kalau sesinya habis. */
  next: (answered: number) => Question | null;
  missed: (question: Question, answered: number) => void;
  /**
   * Suaranya tidak keluar atau tidak diinginkan: soal suara yang tersisa diganti soal tertulis, termasuk soal yang
   * sedang ditanyakan kalau disertakan. Pemasok tanpa ini tidak punya penggantinya.
   */
  unheard?: (current: Question | null) => void;
}

/** Latihan bebas di satu wilayah. Soal yang salah kembali setelah tiga soal lain. */
export function areaSupply(
  { drill, side }: { drill: Drill; side: Side },
  items: readonly string[],
  total: number,
  skills: () => Skills,
  random: () => number = Math.random,
): Supply {
  const recent: string[] = [];
  const retry: { item: string; due: number }[] = [];
  return {
    next: (answered) => {
      if (answered >= total) return null;
      const due = retry.findIndex((entry) => entry.due <= answered && entry.item !== recent[recent.length - 1]);
      const item =
        due >= 0 ? retry.splice(due, 1)[0].item : pickItem(items, (square) => skills()[skillKey(drill, side, square)], recent, random);
      recent.push(item);
      return { drill, side, item };
    },
    missed: ({ item }, answered) => {
      retry.push({ item, due: answered + 3 });
    },
  };
}

// ---------- Kebiasaan keliru ----------

/** Satu kekeliruan: petak yang ditanya lalu petak yang dijawab, misalnya "c4f4". */
export const MAX_SLIPS = 60;
const SLIP = /^[a-h][1-8][a-h][1-8]$/;

export const sanitizeSlips = (input: unknown): string[] =>
  (Array.isArray(input) ? input : []).filter((slip): slip is string => typeof slip === 'string' && SLIP.test(slip)).slice(-MAX_SLIPS);

export type Habit = 'mirror-file' | 'mirror-rank' | 'turned' | 'swapped' | 'next-file' | 'next-rank' | 'other';

export function classifySlip(slip: string): Habit {
  const x1 = FILES.indexOf(slip[0]);
  const y1 = Number(slip[1]) - 1;
  const x2 = FILES.indexOf(slip[2]);
  const y2 = Number(slip[3]) - 1;
  if (y1 === y2 && Math.abs(x1 - x2) === 1) return 'next-file';
  if (x1 === x2 && Math.abs(y1 - y2) === 1) return 'next-rank';
  if (y1 === y2 && x1 + x2 === 7) return 'mirror-file';
  if (x1 === x2 && y1 + y2 === 7) return 'mirror-rank';
  if (x1 === y2 && y1 === x2) return 'swapped';
  if (x1 + x2 === 7 && y1 + y2 === 7) return 'turned';
  return 'other';
}

export const HABIT_TEXT: Record<Exclude<Habit, 'other'>, { name: string; tip: string }> = {
  'mirror-file': {
    name: 'Lajurmu sering terbalik kiri dan kanan',
    tip: 'Cari menteri dan raja dulu: menteri selalu di lajur d, raja di lajur e. Hitung dari sana, bukan dari tepi.',
  },
  'mirror-rank': {
    name: 'Barismu sering terbalik atas dan bawah',
    tip: 'Baris 1 dan 2 selalu milik Putih, 7 dan 8 selalu milik Hitam, dari sisi mana pun kamu melihat.',
  },
  turned: {
    name: 'Kamu menjawab seolah duduk di sisi seberang',
    tip: 'Sebelum menjawab, pastikan dulu di mana a1. Dari sisi Putih di kiri bawah, dari sisi Hitam di kanan atas.',
  },
  swapped: {
    name: 'Huruf dan angkanya sering tertukar',
    tip: 'Huruf selalu lebih dulu dan berarti arah samping. Angka menyusul dan berarti arah maju.',
  },
  'next-file': {
    name: 'Kamu sering meleset satu lajur ke samping',
    tip: 'Pakai rumah perwira sebagai patokan: c dan f rumah gajah, b dan g rumah kuda.',
  },
  'next-rank': {
    name: 'Kamu sering meleset satu baris',
    tip: 'Tengah papan ada di antara baris 4 dan 5. Tentukan dulu petaknya di bawah atau di atas garis itu.',
  },
};

/** Kebiasaan keliru yang paling sering, kalau polanya sudah cukup jelas. */
export function findHabit(slips: readonly string[]): { habit: Exclude<Habit, 'other'>; count: number } | null {
  const counts = new Map<Habit, number>();
  for (const slip of slips) {
    const habit = classifySlip(slip);
    counts.set(habit, (counts.get(habit) ?? 0) + 1);
  }
  counts.delete('other');
  const [top] = [...counts].sort((a, b) => b[1] - a[1]);
  if (!top || top[1] < 3 || top[1] < slips.length * 0.25) return null;
  return { habit: top[0] as Exclude<Habit, 'other'>, count: top[1] };
}

/** Cara memeriksa warna tanpa papan. */
export function colorReason(square: string): string {
  const file = FILES.indexOf(square[0]) + 1;
  const sum = file + Number(square[1]);
  return `${square[0]} adalah huruf ke-${file}, dan ${file} + ${square[1]} = ${sum}. Jumlah ${sum % 2 ? 'ganjil berarti terang' : 'genap berarti gelap'}.`;
}
