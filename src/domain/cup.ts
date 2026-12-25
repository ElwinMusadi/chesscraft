import { positionKey } from './pgn';
import type { Course, Side } from './types';

export const ROUNDS = 5;
/** Partai dihentikan dan dinilai setelah langkah penuh ke-20. */
export const MOVE_LIMIT = 20;

export type Result = 0 | 0.5 | 1;

export interface CupRound {
  slug: string;
  result: Result | null;
}

export interface Level {
  depth: number;
  budget: number;
  noise: number;
}

/** Babak pertama di meja 5, babak terakhir di meja 1. Makin kecil nomor meja, makin kuat lawannya. */
export const LEVELS: Level[] = [
  { depth: 1, budget: 400, noise: 160 },
  { depth: 2, budget: 500, noise: 110 },
  { depth: 2, budget: 600, noise: 45 },
  { depth: 3, budget: 900, noise: 15 },
  { depth: 5, budget: 1400, noise: 0 },
];

/** Undian babak: warna bergantian selama tersedia, pembukaan tidak berulang sebelum habis. */
export function drawRounds(
  courses: ReadonlyArray<{ slug: string; side: Side }>,
  shuffle: <T>(items: readonly T[]) => T[],
): CupRound[] {
  if (!courses.length) return [];
  const pools: Record<Side, string[]> = { w: [], b: [] };
  const refill = (side: Side) => {
    pools[side] = shuffle(courses.filter((course) => course.side === side).map((course) => course.slug));
  };
  refill('w');
  refill('b');
  return Array.from({ length: ROUNDS }, (_, index) => {
    let side: Side = index % 2 ? 'b' : 'w';
    if (!courses.some((course) => course.side === side)) side = side === 'w' ? 'b' : 'w';
    if (!pools[side].length) refill(side);
    return { slug: pools[side].pop()!, result: null };
  });
}

export interface BookMove {
  san: string;
  lan: string;
}

/** Semua balasan yang dikenal kursus untuk setiap posisi, untuk kedua pihak. */
export function buildBook(course: Course): Map<string, BookMove[]> {
  const book = new Map<string, BookMove[]>();
  for (const line of course.lines) {
    for (const ply of line.plies) {
      const key = positionKey(ply.fenBefore);
      const moves = book.get(key) ?? [];
      if (!moves.some((move) => move.san === ply.san)) {
        moves.push({ san: ply.san, lan: ply.from + ply.to + (ply.promotion ?? '') });
      }
      book.set(key, moves);
    }
  }
  return book;
}

/** Ubah nilai mesin (sudut pandang Putih, seperseratus pion) menjadi hasil bagi pemain. */
export function verdict(score: number, side: Side): Result {
  const own = side === 'w' ? score : -score;
  return own >= 120 ? 1 : own <= -120 ? 0 : 0.5;
}

export function cupScore(rounds: readonly CupRound[]): number {
  return rounds.reduce((sum, round) => sum + (round.result ?? 0), 0);
}

export const RESULT_TEXT: Record<string, string> = { '1': '1', '0.5': '½', '0': '0' };

export function formatScore(score: number): string {
  const whole = Math.floor(score);
  return score % 1 ? `${whole || ''}½` : String(whole);
}
