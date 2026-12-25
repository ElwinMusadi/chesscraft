import { topicOf, type Topic } from './notation';
import type { Line, Ply } from './types';

/** Paling sedikit sebanyak ini varian yang diundi, supaya urutannya tidak selalu sama. */
const NEAR = 5;

/** Varian yang belum pernah tertulis tanpa salah didahulukan, dari sepertiga yang terpendek. */
export function pickDictation(
  lines: readonly Line[],
  done: readonly string[],
  recent: readonly string[],
  random: () => number = Math.random,
): Line {
  const last = recent[recent.length - 1];
  const fresh = lines.filter((line) => !recent.includes(line.id));
  const others = lines.filter((line) => line.id !== last);
  const pool = fresh.length ? fresh : others.length ? others : lines;
  const open = pool.filter((line) => !done.includes(line.id)).sort((a, b) => a.plies.length - b.plies.length);
  const near = open.length ? open.slice(0, Math.max(NEAR, Math.ceil(open.length / 3))) : pool;
  return near[Math.floor(random() * near.length)];
}

/**
 * Nilai setiap aturan setelah satu varian: benar kalau semua langkahnya benar di percobaan pertama.
 * Satu varian berisi belasan langkah pion dan perwira, jadi menilai per langkah akan menganggap keduanya hafal seketika.
 */
export function dictationMarks(plies: readonly Pick<Ply, 'san'>[], missed: readonly number[]): Map<Topic, boolean> {
  const marks = new Map<Topic, boolean>();
  plies.forEach(({ san }, index) => {
    const topic = topicOf(san);
    marks.set(topic, (marks.get(topic) ?? true) && !missed.includes(index));
  });
  return marks;
}
