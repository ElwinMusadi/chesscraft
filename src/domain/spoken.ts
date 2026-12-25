import { Chess, type Square } from 'chess.js';
import { optionName, type Ask } from './blind';
import { itemName } from './coords';
import { describe, type NotationItem } from './notation';
import type { Ply } from './types';

/** Ejaan huruf lajur dari Peraturan Catur FIDE untuk pemain tunanetra. B, D, E, dan G terdengar terlalu mirip. */
export const CALL_NAMES: Record<string, string> = {
  a: 'Anna',
  b: 'Bella',
  c: 'Cesar',
  d: 'David',
  e: 'Eva',
  f: 'Felix',
  g: 'Gustav',
  h: 'Hector',
};
const DIGITS = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan'];

export const lower = (text: string) => text[0].toLowerCase() + text.slice(1);

/** Petak, lajur, dan baris diubah menjadi kata. Huruf kapital sendirian dibaca sebagai nama huruf, bukan suku kata. */
export function aloud(text: string, callNames = false): string {
  const file = (char: string) => (callNames ? CALL_NAMES[char] : char.toUpperCase());
  return text
    .replace(/\b([a-h])([1-8])\b/g, (_, char: string, rank: string) => `${file(char)} ${DIGITS[Number(rank)]}`)
    .replace(/\blajur ([a-h])\b/g, (_, char: string) => `lajur ${file(char)}`)
    .replace(/\bbaris ([1-8])\b/g, (_, rank: string) => `baris ${DIGITS[Number(rank)]}`);
}

/** Dua nama petak atau lajur yang hanya berbeda di huruf yang sulit dibedakan telinga. */
export const soundsAlike = (asked: string, given: string) =>
  asked[0] !== given[0] && 'bdeg'.includes(asked[0]) && 'bdeg'.includes(given[0]) && asked.slice(1) === given.slice(1);

/** Soal untuk didengar. Setelah salah, yang disentuh dan yang diminta disebut berurutan supaya bedanya terdengar. */
export const hearWords = (asked: string, given?: string): string[] =>
  given === undefined ? [`${itemName(asked)}.`] : [`Itu ${itemName(given)}.`, `Yang diminta ${itemName(asked)}.`];

/** Satu langkah untuk didengar: "Kuda ke c3.", atau "Kuda b1 ke c3." kalau petak asalnya ikut disebut. */
export function moveWords({ san, from }: Pick<Ply, 'san' | 'from'>, origin: boolean): string {
  const words = describe(san);
  if (!origin || san.startsWith('O')) return words;
  // Petak asal yang lengkap menggantikan "dari lajur b", supaya asalnya tidak disebut dua kali.
  return words.replace(/^(\S+)(?: dari (?:lajur |baris )?\S+)? (ke|mengambil) /, (_, piece: string, verb: string) => `${piece} ${from} ${verb} `);
}

const PIECES = { p: 'Pion', n: 'Kuda', b: 'Gajah', r: 'Benteng', q: 'Menteri', k: 'Raja' };

/** Langkah yang dimainkan. Tanpa `san` berarti bidaknya dibawa ke petak yang tidak sah. */
export interface Tried {
  from: string;
  to: string;
  san?: string;
}

/** Koreksi: yang dimainkan dulu, lalu yang diminta. */
export function correctionWords(item: Pick<NotationItem, 'fen' | 'san' | 'from'>, tried: Tried, origin: boolean): [string, string] {
  const pair = (full: boolean): [string, string] => [
    tried.san
      ? moveWords({ san: tried.san, from: tried.from }, full)
      : `${PIECES[new Chess(item.fen).get(tried.from as Square)!.type]} ${full ? `${tried.from} ` : ''}ke ${tried.to}.`,
    moveWords(item, full),
  ];
  const words = pair(origin);
  // Kuda yang salah dibawa ke petak yang benar: tanpa petak asal, kedua kalimatnya sama persis.
  return words[0] === words[1] ? pair(true) : words;
}

/** "Putih, kuda ke f3." Warnanya disebut karena telinga tidak melihat nomor langkahnya. */
export const plyWords = (ply: Pick<Ply, 'san' | 'from' | 'color'>, origin = false) =>
  `${ply.color === 'w' ? 'Putih' : 'Hitam'}, ${lower(moveWords(ply, origin))}`;

/** Semua langkah sejauh ini, satu kalimat pendek untuk setiap nomor langkah. */
export function recapWords(plies: readonly Ply[], count: number): string[] {
  const rows: string[] = [];
  for (const ply of plies.slice(0, count)) {
    if (ply.color === 'w' || !rows.length) rows.push(`Langkah ${ply.number}.`);
    rows[rows.length - 1] += ` ${describe(ply.san)}`;
  }
  return rows;
}

/** Jawaban soal dalam kata: "f3", "sudah diambil", "kuda Hitam", "bisa". */
export function answerWords({ kind, answer }: Pick<Ask, 'kind' | 'answer'>): string {
  if (answer === 'taken') return 'sudah diambil';
  if (kind === 'what') return lower(optionName(answer));
  return { yes: 'bisa', no: 'tidak bisa' }[answer] ?? answer;
}

/** Hasil satu varian. Yang dijawab dalam hati tidak dihitung salah, jadi tidak ikut menjadi penyebut. */
export function scoreWords(right: number, total: number, skipped: number): string {
  if (skipped >= total) return `${total} soal didengarkan sampai akhir`;
  return `${right} benar dari ${total - skipped}${skipped ? ' yang dijawab di layar' : ''}`;
}

export type Outcome = 'right' | 'wrong' | 'skipped';

/** Yang benar cukup dikonfirmasi. Selain itu, jejak bidaknya ikut disebut. */
export function verdictWords(ask: Ask, outcome: Outcome): string[] {
  const answer = answerWords(ask);
  if (outcome === 'right') return [`Benar, ${answer}.`];
  return [`${outcome === 'wrong' ? 'Belum tepat. ' : ''}Jawabannya ${answer}.`, ask.said];
}
