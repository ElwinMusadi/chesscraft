import { positionKey } from './pgn';
import type { Line, Side } from './types';

export interface BlitzPosition {
  fen: string;
  side: Side;
  /** Semua jawaban yang diajarkan untuk posisi ini, dalam bentuk asal-tujuan. */
  answers: Set<string>;
  /** Asal posisi, supaya kesalahannya bisa masuk Perbaikan. */
  lineId: string;
  ply: number;
  answer: { from: string; to: string; san: string };
  lastMove: { from: string; to: string } | null;
}

/** Kumpulkan posisi giliran pemain. Posisi yang sama dari dua kursus digabung jawabannya. */
export function blitzPool(lines: readonly Line[]): BlitzPosition[] {
  const pool = new Map<string, BlitzPosition>();
  for (const line of lines) {
    line.plies.forEach((ply, index) => {
      // Langkah pertama terlalu mudah untuk diuji.
      if (ply.color !== line.side || ply.number < 2) return;
      const key = positionKey(ply.fenBefore);
      const found = pool.get(key);
      if (found) found.answers.add(ply.from + ply.to);
      else {
        const before = line.plies[index - 1];
        pool.set(key, {
          fen: ply.fenBefore,
          side: line.side,
          lineId: line.id,
          ply: index,
          answers: new Set([ply.from + ply.to]),
          answer: { from: ply.from, to: ply.to, san: ply.san },
          lastMove: before ? { from: before.from, to: before.to } : null,
        });
      }
    });
  }
  return [...pool.values()];
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
