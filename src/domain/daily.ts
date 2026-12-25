import { AREAS, FILES, KNOWN, nextPlan, skillKey, squaresOf, SQUARES, type Drill, type Question, type Skills, type Supply } from './coords';
import type { Side } from './types';

export const DAILY = 20;
/** Bagian untuk soal yang belum pernah keluar, supaya dua hari berturut-turut tidak sama persis. */
const FRESH = 0.2;
/**
 * Kalau yang masih lemah sebanyak ini kali jumlah soalnya, soal baru ditahan dulu. Dari simulasi 20 soal: batas 40
 * membuat petak yang hampir hafal menunggu sampai 22 hari, sedangkan batas 20 mengulang set yang sama empat hari
 * berturut-turut. Batasnya ikut mengecil saat sebagian tempat dipakai soal suara.
 */
const CROWDED = 1.3;
/** Yang sudah hafal ikut diuji sedikit, karena hafalan bisa lepas. */
const CHECKS = 2;
/** Sebanyak ini disebut dengan suara, kalau perambannya bisa. */
export const HEARD = 5;
/**
 * Di antaranya, sebanyak ini belum pernah didengar, kecuali yang lemah di telinga sudah menumpuk. Dari simulasi: dengan
 * batas 7 tidak ada yang menunggu lebih dari 11 hari, dan set yang sama paling lama berulang tiga hari.
 */
const HEARD_FRESH = 1;
const HEARD_CROWDED = 7;

const ITEMS = [...FILES, ...'12345678', ...SQUARES];
/** Soal tertulis. Hanya ini yang menentukan sisi papan dan warna peta, karena tidak semua peramban punya suara. */
const DRILLS: readonly Drill[] = ['find', 'name'];

/** Hasil soal harian terakhir yang selesai. */
export interface DailyResult {
  day: string;
  side: Side;
  right: number;
  total: number;
  /** Yang meleset beserta arah latihannya, misalnya "find:g4". */
  missed: string[];
}

/** Pengacak yang selalu sama untuk benih yang sama, supaya beranda dan halaman soal menunjuk soal yang sama. */
function seeded(text: string): () => number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return () => {
    hash = (hash + 0x6d2b79f5) | 0;
    let mixed = Math.imul(hash ^ (hash >>> 15), 1 | hash);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

const valueIn = (skills: Skills, { drill, side, item }: Question) => skills[skillKey(drill, side, item)];

const everything = (side: Side, drills = DRILLS): Question[] =>
  drills.flatMap((drill) => ITEMS.map((item) => ({ drill, side, item })));

export const missKey = ({ drill, item }: Question) => `${drill}:${item}`;

/** Nama yang meleset tanpa arah latihannya, masing-masing sekali. */
export const missedItems = (result: DailyResult) => [...new Set(result.missed.map((key) => key.split(':')[1]))];

const isWeak = (value: number | undefined) => value !== undefined && value < KNOWN;

/**
 * Makin kecil makin mendesak. Yang meleset di sesi terakhir selalu paling depan: ulangannya di sesi yang sama
 * dijawab beberapa detik setelah melihat jawabannya, jadi nilainya belum membuktikan apa-apa.
 */
const urgency = (skills: Skills, previous: DailyResult | null) => (question: Question) =>
  valueIn(skills, question)! - (previous?.side === question.side && previous.missed.includes(missKey(question)) ? 10 : 0);

/** Satu hari satu sisi papan. Yang dipilih sisi dengan kelemahan terbanyak, lalu sisi yang belum selesai dipelajari. */
export function dailySide(skills: Skills, day: string): Side {
  const weak = (side: Side) => everything(side).filter((question) => isWeak(valueIn(skills, question))).length;
  const [white, black] = [weak('w'), weak('b')];
  if (white !== black) return white > black ? 'w' : 'b';
  return nextPlan(skills)?.side ?? (Number(day.slice(-2)) % 2 ? 'w' : 'b');
}

/** Soal yang belum pernah keluar, menurut urutan belajar: garis, pusat, lalu seperempat papan. */
function unseen(skills: Skills, side: Side): Question[] {
  const found = new Map<string, Question>();
  for (const area of AREAS) {
    for (const drill of DRILLS) {
      for (const item of area.items) {
        const key = skillKey(drill, side, item);
        if (skills[key] === undefined) found.set(key, found.get(key) ?? { drill, side, item });
      }
    }
  }
  return [...found.values()];
}

interface Need {
  skills: Skills;
  side: Side;
  day: string;
  previous: DailyResult | null;
}

/** Yang sudah pernah ditanyakan, dari yang paling mendesak. Yang nilainya sama diacak per hari. */
function ranked({ skills, side, day, previous }: Need, drills: readonly Drill[]) {
  const rank = urgency(skills, previous);
  const seen = shuffle(everything(side, drills), seeded(day + drills)).filter((question) => valueIn(skills, question) !== undefined);
  seen.sort((a, b) => rank(a) - rank(b));
  return { weak: seen.filter((question) => rank(question) < KNOWN), known: seen.filter((question) => rank(question) >= KNOWN) };
}

/** Soal tertulis: terutama yang terlemah, ditambah sedikit yang baru dan yang sudah hafal. */
function pickWritten(need: Need, size: number): Question[] {
  const { weak, known } = ranked(need, DRILLS);
  const fresh = unseen(need.skills, need.side);

  const checks = Math.min(CHECKS, Math.floor(known.length / 8));
  const news = weak.length >= size * CROWDED ? 0 : Math.min(Math.round(size * FRESH), fresh.length);
  const chosen = weak.splice(0, size - checks - news);
  chosen.push(...fresh.splice(0, news), ...known.splice(0, checks));
  chosen.push(...[...fresh, ...weak, ...known].slice(0, size - chosen.length));
  return chosen;
}

/** Soal suara: yang lemah di telinga, ditambah yang baru dari petak yang sudah dikenal lewat soal tertulis. */
function pickHeard(need: Need, written: readonly Question[]): Question[] {
  const { skills, side } = need;
  const { weak, known } = ranked(need, ['hear']);
  const today = new Set(written.map(({ item }) => item));
  const eye = (item: string) => Math.max(...DRILLS.map((drill) => skills[skillKey(drill, side, item)] ?? -1));
  // Yang paling kuat lewat mata lebih dulu. Yang juga ditulis hari ini belakangan, karena jawabannya baru saja dilihat.
  const fresh = everything(side, ['hear'])
    .filter((question) => valueIn(skills, question) === undefined && (eye(question.item) >= 0 || today.has(question.item)))
    .sort((a, b) => Number(today.has(a.item)) - Number(today.has(b.item)) || eye(b.item) - eye(a.item));

  const news = weak.length >= HEARD_CROWDED ? 0 : Math.min(HEARD_FRESH, fresh.length);
  const chosen = weak.splice(0, HEARD - news);
  chosen.push(...fresh.splice(0, news));
  chosen.push(...[...fresh, ...weak, ...known].slice(0, HEARD - chosen.length));
  return chosen;
}

export interface DailyPlan {
  /** Menurut urutan ditanyakan. */
  questions: Question[];
  /** Yang tertulis saja, dari yang paling perlu. */
  written: Question[];
  /** Soal tertulis yang tergeser oleh soal suara, dari yang paling perlu. Dipakai lagi kalau suaranya tidak keluar. */
  spare: Question[];
}

/** Dua puluh soal untuk satu hari. Dengan suara, sebagian soal tertulis yang paling tidak mendesak memberi tempat. */
export function dailyPlan(skills: Skills, day: string, previous: DailyResult | null = null, voice = false): DailyPlan {
  const need: Need = { skills, side: dailySide(skills, day), day, previous };
  const all = pickWritten(need, DAILY);
  const written = voice ? pickWritten(need, DAILY - HEARD) : all;
  const taken = new Set(written.map(missKey));
  const chosen = voice ? [...written, ...pickHeard(need, written)] : written;

  // Yang dijawab di papan dulu, baru menyebut, supaya cara menjawabnya hanya berganti sekali. Soal pertama selalu
  // tertulis, karena peramban baru boleh bersuara setelah halamannya disentuh.
  const order: Drill[] = written.some(({ drill }) => drill === 'find') ? ['find', 'hear', 'name'] : ['name', 'hear'];
  const random = seeded(`${day}/urutan`);
  return {
    questions: order.flatMap((drill) => shuffle(chosen.filter((question) => question.drill === drill), random)),
    written,
    spare: all.filter((question) => !taken.has(missKey(question))),
  };
}

/** Pemasok soal harian. Yang meleset kembali tiga soal kemudian, menggantikan soal termudah yang tersisa. */
export function dailySupply({ questions, spare }: Pick<DailyPlan, 'questions' | 'spare'>, skills: Skills): Supply {
  let queue = [...questions];
  const written = [...spare];
  const again = new Set<Question>();
  // Yang sudah hafal dilepas lebih dulu, lalu yang baru, lalu yang hampir hafal.
  const ease = (question: Question) => valueIn(skills, question) ?? KNOWN - 0.5;
  return {
    next: () => queue.shift() ?? null,
    missed: (question) => {
      // Soal suara hanya digantikan soal suara, supaya jumlahnya tetap seperti yang dijanjikan di beranda.
      const other = (item: Question) => Number((item.drill === 'hear') !== (question.drill === 'hear'));
      const easiest = queue.filter((item) => !again.has(item)).sort((a, b) => other(a) - other(b) || ease(b) - ease(a))[0];
      if (!easiest || queue.length < 2) return;
      queue = queue.filter((item) => item !== easiest);
      const repeat = { ...question };
      again.add(repeat);
      queue.splice(3, 0, repeat);
    },
    unheard: (current) => {
      const rest = current ? [current, ...queue] : queue;
      // Cadangannya bisa habis kalau ada ulangan. Petak yang sama lalu ditanyakan dengan tulisan.
      const swapped = rest
        .filter(({ drill }) => drill === 'hear')
        .map((question): Question => written.shift() ?? { ...question, drill: 'find' });
      const others = rest.filter(({ drill }) => drill !== 'hear');
      const names = swapped.filter(({ drill }) => drill === 'name');
      queue = [...swapped.filter(({ drill }) => drill === 'find'), ...others, ...names];
    },
  };
}

/** Nilai terlemah sebuah petak dari dua arah latihan, untuk mewarnai peta. */
export function squareValue(skills: Skills, side: Side, square: string): number | undefined {
  const values = DRILLS.map((drill) => skills[skillKey(drill, side, square)]).filter((value) => value !== undefined);
  return values.length ? Math.min(...values) : undefined;
}

/** Yang diceritakan di beranda tentang soal hari ini. */
export function dailySummary(skills: Skills, { questions, written }: DailyPlan, previous: DailyResult | null = null) {
  const rank = urgency(skills, previous);
  // Yang lemah dan yang baru dihitung dari soal tertulis, supaya kalimatnya tidak berubah saat daftar suara datang.
  const weak = written.filter((question) => rank(question) < KNOWN).sort((a, b) => rank(a) - rank(b));
  const squares = questions.filter(({ item }) => item.length === 2).map(({ item }) => item);
  return {
    side: questions[0].side,
    /** Paling banyak tiga, yang terlemah lebih dulu. */
    weakest: [...new Set(weak.map(({ item }) => item))].slice(0, 3),
    fresh: written.filter((question) => valueIn(skills, question) === undefined).length,
    heard: questions.length - written.length,
    /** Petak yang diwarnai di papan kecil. Kalau isinya hanya garis, papan kecilnya bergaris. */
    marks: squares.length ? [...new Set(squares)] : [...'aceg'].flatMap(squaresOf),
  };
}

const MISS = /^(?:find|name|hear):(?:[a-h][1-8]|[a-h]|[1-8])$/;

export function sanitizeDaily(input: unknown): DailyResult | null {
  if (typeof input !== 'object' || input === null) return null;
  const raw = input as Record<string, unknown>;
  const right = Math.trunc(Number(raw.right));
  const total = Math.trunc(Number(raw.total));
  if (typeof raw.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.day)) return null;
  if ((raw.side !== 'w' && raw.side !== 'b') || !(total > 0) || !(right >= 0 && right <= total)) return null;
  const missed = (Array.isArray(raw.missed) ? raw.missed : []).filter((item): item is string => typeof item === 'string' && MISS.test(item));
  return { day: raw.day, side: raw.side, right, total, missed: [...new Set(missed)] };
}
