import { Chess } from 'chess.js';
import type { Line, Side } from './types';

export type Topic = 'pion' | 'bidak' | 'ambil' | 'pion-ambil' | 'rokade' | 'skak' | 'pembeda' | 'promosi';
/** Baca: notasi ke langkah di papan. Tulis: langkah di papan ke notasi. Dengar: suara ke langkah di papan. */
export type Direction = 'read' | 'write' | 'hear';
export const DIRECTIONS: readonly Direction[] = ['read', 'write', 'hear'];

export interface TopicInfo {
  id: Topic;
  name: string;
  example: string;
  rule: string;
}

export const TOPICS: TopicInfo[] = [
  { id: 'pion', name: 'Langkah pion', example: 'e4', rule: 'Pion tidak memakai huruf. Cukup tulis petak tujuannya.' },
  { id: 'bidak', name: 'Langkah perwira', example: 'Nf3', rule: 'Huruf bidak, lalu petak tujuannya.' },
  { id: 'ambil', name: 'Perwira mengambil', example: 'Bxf7', rule: 'Tambahkan x di antara huruf bidak dan petak tujuan.' },
  { id: 'pion-ambil', name: 'Pion mengambil', example: 'exd5', rule: 'Lajur asal pion, x, lalu petak tujuan.' },
  { id: 'rokade', name: 'Rokade', example: 'O-O', rule: 'O-O rokade pendek ke sayap raja, O-O-O rokade panjang ke sayap menteri.' },
  { id: 'skak', name: 'Skak dan mat', example: 'Qh5+', rule: 'Akhiri dengan + kalau skak, dan # kalau mat.' },
  {
    id: 'pembeda',
    name: 'Huruf pembeda',
    example: 'Nbd7',
    rule: 'Kalau dua bidak sejenis bisa ke petak yang sama, sebut lajur asalnya. Kalau lajurnya sama, sebut baris asalnya.',
  },
  { id: 'promosi', name: 'Promosi', example: 'e8=Q', rule: 'Petak tujuan, tanda =, lalu bidak barunya.' },
];

export const topicById = (id: Topic) => TOPICS.find((topic) => topic.id === id)!;

/** Huruf yang sama berarti bidak berbeda di dua bahasa. Inilah sumber kekeliruan utama. */
export const LETTERS = [
  { piece: 'k', name: 'raja', world: 'K', local: 'R' },
  { piece: 'q', name: 'menteri', world: 'Q', local: 'M' },
  { piece: 'r', name: 'benteng', world: 'R', local: 'B' },
  { piece: 'b', name: 'gajah', world: 'B', local: 'G' },
  { piece: 'n', name: 'kuda', world: 'N', local: 'K' },
] as const;

const NAME: Record<string, string> = { K: 'raja', Q: 'menteri', R: 'benteng', B: 'gajah', N: 'kuda' };
const upper = (text: string) => text[0].toUpperCase() + text.slice(1);

export interface NotationItem {
  fen: string;
  san: string;
  from: string;
  to: string;
  promotion?: string;
  topic: Topic;
}

const HAS_ORIGIN = /^[KQRBN][a-h]?[1-8]?x?[a-h][1-8]/;

/** Aturan tersulit di sebuah langkah menentukan topiknya. */
export function topicOf(san: string): Topic {
  if (san.includes('=')) return 'promosi';
  if (san.startsWith('O')) return 'rokade';
  const body = san.replace(/[+#]/, '');
  if (HAS_ORIGIN.test(body) && body.replace('x', '').length > 3) return 'pembeda';
  if (/[+#]/.test(san)) return 'skak';
  if (/^[a-h]x/.test(san)) return 'pion-ambil';
  if (san.includes('x')) return 'ambil';
  return /^[a-h]/.test(san) ? 'pion' : 'bidak';
}

/** Promosi, mat, dan pembeda baris jarang muncul di pembukaan, jadi ditambah dari posisi buatan. */
export const EXTRA: Array<[fen: string, san: string]> = [
  ['8/4P1k1/8/8/8/8/6K1/8 w - - 0 1', 'e8=Q'],
  ['8/P5k1/8/8/8/8/6K1/8 w - - 0 1', 'a8=Q'],
  ['3r4/4P1k1/8/8/8/8/6K1/8 w - - 0 1', 'exd8=Q'],
  ['8/5P1k/8/8/8/8/6K1/8 w - - 0 1', 'f8=R'],
  ['6k1/8/8/8/8/8/2p3K1/8 b - - 0 1', 'c1=Q'],
  ['6k1/8/8/8/8/4K3/1p6/R7 b - - 0 1', 'bxa1=Q'],
  ['8/2P2k2/8/8/8/8/6K1/8 w - - 0 1', 'c8=N'],
  ['7k/3P4/8/8/8/8/6K1/8 w - - 0 1', 'd8=Q+'],
  ['6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'Rd8#'],
  ['r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', 'Qxf7#'],
  ['7k/8/6K1/8/8/8/8/1Q6 w - - 0 1', 'Qb8#'],
  ['rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 1', 'Qh4#'],
  ['6k1/8/8/3R4/8/8/8/3R2K1 w - - 0 1', 'R1d3'],
  ['6k1/8/8/3R4/8/8/8/3R2K1 w - - 0 1', 'R5d3'],
  ['6k1/8/8/6N1/8/8/8/4K1N1 w - - 0 1', 'N1f3'],
  ['6k1/8/8/6N1/8/8/8/4K1N1 w - - 0 1', 'N5f3'],
  ['3r1rk1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', 'Rfe8'],
  ['6k1/5ppp/8/8/8/8/5PPP/R4RK1 w - - 0 1', 'Rad1'],
  ['6k1/5ppp/8/8/8/2N5/3N1PPP/6K1 w - - 0 1', 'Nde4'],
];

const toItem = (fen: string, move: { san: string; from: string; to: string; promotion?: string }): NotationItem => ({
  fen,
  san: move.san,
  from: move.from,
  to: move.to,
  ...(move.promotion ? { promotion: move.promotion } : {}),
  topic: topicOf(move.san),
});

export function notationPool(lines: readonly Line[]): Map<Topic, NotationItem[]> {
  const pool = new Map<Topic, NotationItem[]>(TOPICS.map((topic) => [topic.id, []]));
  const seen = new Set<string>();
  const add = (item: NotationItem) => {
    const key = `${item.fen} ${item.san}`;
    if (seen.has(key)) return;
    seen.add(key);
    pool.get(item.topic)!.push(item);
  };
  for (const line of lines) for (const ply of line.plies) add(toItem(ply.fenBefore, ply));
  for (const [fen, san] of EXTRA) add(toItem(fen, new Chess(fen).move(san)));
  return pool;
}

export const turnOf = (fen: string): Side => (fen.split(' ')[1] === 'b' ? 'b' : 'w');

// ---------- Hafalan ----------

export type NotationSkills = Record<string, number>;
export const NOTATION_TOP = 5;
export const NOTATION_KNOWN = 4;

export const notationKey = (direction: Direction, topic: Topic) => `${direction}:${topic}`;

/** Dengan bantuan, nilainya berhenti sebelum dikuasai, tetapi tidak menurunkan nilai yang sudah lebih tinggi. */
export function gradeNotation(before: number | undefined, right: boolean, helped = false): number {
  const now = before ?? 0;
  if (!right) return Math.max(0, now - 2);
  return Math.max(now, Math.min(helped ? NOTATION_KNOWN - 1 : NOTATION_TOP, now + 1));
}

export function sanitizeNotation(input: unknown): NotationSkills {
  const skills: NotationSkills = {};
  if (typeof input !== 'object' || input === null) return skills;
  const known = new Set([...TOPICS.flatMap((topic) => DIRECTIONS.map((direction) => notationKey(direction, topic.id))), 'letters']);
  for (const [key, raw] of Object.entries(input)) {
    const value = Math.trunc(Number(raw));
    if (known.has(key) && value >= 0 && value <= NOTATION_TOP) skills[key] = value;
  }
  return skills;
}

/** Topik lemah lebih sering, dan topik yang sama tidak keluar tiga kali berturut-turut. */
export function pickNotation(
  pool: Map<Topic, NotationItem[]>,
  skills: NotationSkills,
  direction: Direction,
  recent: readonly NotationItem[],
  random: () => number = Math.random,
): NotationItem {
  const last = recent.slice(-2);
  const stuck = last.length === 2 && last[0].topic === last[1].topic ? last[0].topic : null;
  const open = TOPICS.map((topic) => topic.id).filter((id) => id !== stuck && pool.get(id)!.length > 0);
  const weights = open.map((id) => 1 + NOTATION_TOP - (skills[notationKey(direction, id)] ?? 1));
  let mark = random() * weights.reduce((sum, weight) => sum + weight, 0);
  let chosen = open[open.length - 1];
  for (let index = 0; index < open.length; index++) {
    mark -= weights[index];
    if (mark < 0) {
      chosen = open[index];
      break;
    }
  }
  const items = pool.get(chosen)!;
  const used = new Set(recent.slice(-12));
  const fresh = items.filter((item) => !used.has(item));
  const from = fresh.length ? fresh : items;
  return from[Math.floor(random() * from.length)];
}

// ---------- Memeriksa tulisan ----------

export interface Verdict {
  right: boolean;
  /** Aturan yang terlewat. Pada jawaban benar, catatan kecil atau kosong. */
  message: string;
}

const tidy = (text: string) =>
  text
    .replace(/\s+/g, '')
    .replace(/[×X:]/g, 'x')
    .replace(/[!?]+$/, '')
    .replace(/^[0o]-[0o]-[0o]/i, 'O-O-O')
    .replace(/^[0o]-[0o](?!-)/i, 'O-O');

const parse = (san: string) => san.match(/^([KQRBN]?)([a-h]?)([1-8]?)(x?)([a-h][1-8])(?:=?([QRBN]))?([+#]?)$/);

export function checkNotation(item: Pick<NotationItem, 'fen' | 'san' | 'from' | 'to'>, typed: string): Verdict {
  const wanted = item.san;
  let given = tidy(typed);
  const no = (message: string): Verdict => ({ right: false, message });
  if (given === wanted) return { right: true, message: '' };

  // Huruf kecil untuk perwira dimaklumi, kecuali b yang bisa berarti lajur.
  if (/^[kqrn]/.test(given)) {
    const raised = given[0].toUpperCase() + given.slice(1);
    if (raised === wanted) return { right: true, message: `Benar. Huruf bidak ditulis besar: ${wanted}.` };
    given = raised;
  }

  const mark = wanted.match(/[+#]$/)?.[0] ?? '';
  const givenMark = given.match(/[+#]+$/)?.[0] ?? '';
  const body = wanted.replace(/[+#]$/, '');
  if (given.replace(/[+#]+$/, '') === body) {
    if (mark && !givenMark) return no(`Langkahnya benar, tetapi kurang tanda ${mark} karena ini ${mark === '#' ? 'mat' : 'skak'}: ${wanted}.`);
    if (!mark) return no(`Langkahnya benar, tetapi ini bukan ${givenMark === '#' ? 'mat' : 'skak'}, jadi tanpa tanda ${givenMark}.`);
    return no(mark === '#' ? `Ini mat, jadi tandanya #: ${wanted}.` : `Ini baru skak, belum mat: ${wanted}.`);
  }

  if (wanted.startsWith('O')) {
    if (given.startsWith('O')) {
      return no(
        body === 'O-O'
          ? 'Raja bergerak ke sayap raja, jadi rokade pendek: O-O.'
          : 'Raja bergerak ke sayap menteri, jadi rokade panjang: O-O-O.',
      );
    }
    return no(`Raja dan benteng bergerak bersama. Itu rokade ${body === 'O-O' ? 'pendek' : 'panjang'}: ${wanted}.`);
  }
  if (given.startsWith('O')) return no(`Ini bukan rokade. Yang benar ${wanted}.`);

  const want = parse(wanted)!;
  const letter = want[1];
  const first = given[0] ?? '';
  if (!letter && /^P/i.test(first)) return no(`Pion tidak memakai huruf. Cukup ${wanted}.`);
  const local = LETTERS.find((entry) => entry.world === letter);
  if (local && first === local.local && first !== letter) {
    const means = NAME[first];
    return no(
      `${upper(local.name)} ditulis ${letter}. Huruf ${first} dipakai di notasi Indonesia${means ? `, sedangkan di notasi internasional ${first} berarti ${means}` : ''}.`,
    );
  }

  const got = parse(given);
  if (!got) return no(`Tulisan itu belum lengkap. Yang benar ${wanted}.`);
  if (got[1] !== letter) {
    if (!letter) return no(`Yang bergerak pion, dan pion tidak memakai huruf: ${wanted}.`);
    if (!got[1]) return no(`Yang bergerak ${NAME[letter]}, jadi diawali ${letter}: ${wanted}.`);
    return no(`Yang bergerak ${NAME[letter]}, ditulis ${letter}. ${got[1]} berarti ${NAME[got[1]]}.`);
  }
  if (got[5] !== want[5]) return no(`Tujuannya ${want[5]}, bukan ${got[5]}: ${wanted}.`);
  if (want[6] && !got[6]) return no(`Sebut bidak barunya setelah tanda =: ${wanted}.`);
  if (want[6] !== got[6]) return no(`Pion menjadi ${NAME[want[6]] ?? 'bidak lain'}: ${wanted}.`);
  if (want[6] && !given.includes('=')) return no(`Pakai tanda = sebelum bidak baru: ${wanted}.`);
  if (!letter && want[4] && !got[2]) return no(`Pion yang mengambil disebut lajur asalnya, ${want[2]}: ${wanted}.`);
  if (want[4] && !got[4]) return no(`Ada bidak yang diambil di ${want[5]}, jadi perlu x: ${wanted}.`);
  if (!want[4] && got[4]) return no(`Tidak ada yang diambil di ${want[5]}, jadi tanpa x: ${wanted}.`);
  if ((want[2] || want[3]) && !(got[2] || got[3])) {
    return no(`Dua ${NAME[letter]} bisa ke ${want[5]}, jadi sebut asalnya: ${wanted}.`);
  }
  if (!(want[2] || want[3]) && (got[2] || got[3])) {
    return no(
      letter ? `Hanya satu ${NAME[letter]} yang bisa ke ${want[5]}, jadi asalnya tidak perlu disebut: ${wanted}.` : `Asal pion tidak perlu disebut: ${wanted}.`,
    );
  }
  return no(`Asal bidaknya ${item.from}, jadi ditulis ${wanted}.`);
}

/** Uraikan arti sebuah notasi dalam kalimat biasa. */
export function describe(san: string): string {
  if (san.startsWith('O-O-O')) return 'Rokade panjang.';
  if (san.startsWith('O-O')) return 'Rokade pendek.';
  const part = parse(san);
  if (!part) return '';
  const [, letter, file, rank, take, to, promo, end] = part;
  const origin = letter ? (file && rank ? ` dari ${file}${rank}` : file ? ` dari lajur ${file}` : rank ? ` dari baris ${rank}` : '') : file ? ` dari lajur ${file}` : '';
  const tail = `${promo ? `, menjadi ${NAME[promo]}` : ''}${end === '+' ? ', skak' : end === '#' ? ', mat' : ''}`;
  return `${letter ? upper(NAME[letter]) : 'Pion'}${origin} ${take ? 'mengambil di' : 'ke'} ${to}${tail}.`;
}
