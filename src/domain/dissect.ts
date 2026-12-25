import type { Misstep } from './misstep';
import { positionKey } from './pgn';
import { repairKey } from './repair';
import type { Course, Ply, Side } from './types';

/** Satu langkah yang diajarkan kursus di sebuah posisi. */
export interface Taught {
  ply: Ply;
  lineId: string;
  index: number;
}

export interface Theory {
  side: Side;
  /** Semua posisi kursus. Daftar kosong berarti variannya habis di sana. */
  moves: Map<string, Taught[]>;
  /** Varian yang melewati posisi itu, untuk menyebut namanya. */
  through: Map<string, string>;
}

export type Finding =
  /** Kamu keluar lebih dulu dari pembukaan yang ada kursusnya. */
  | { kind: 'you'; at: number; taught: Taught[] }
  | { kind: 'opponent'; at: number; taught: Taught[] }
  /** Kamu memilih pembukaan yang tidak ada di kursus mana pun. */
  | { kind: 'uncovered'; at: number; taught: Taught[] }
  /** Varian habis sebelum ada yang keluar. */
  | { kind: 'end'; at: number; lineId: string }
  /** Partai atau catatannya berakhir selagi masih di teori. */
  | { kind: 'inside'; at: number; lineId: string };

const slugOf = (lineId: string) => lineId.split('/')[0];

export function buildTheory(courses: readonly Course[], side: Side): Theory {
  const theory: Theory = { side, moves: new Map(), through: new Map() };
  for (const course of courses) {
    if (course.side !== side) continue;
    for (const line of course.lines) {
      line.plies.forEach((ply, index) => {
        const key = positionKey(ply.fenBefore);
        const taught = theory.moves.get(key) ?? [];
        // Beberapa kursus boleh mengajarkan langkah yang sama; semuanya dicatat supaya bisa dipilih yang dipelajari.
        if (!taught.some((item) => item.ply.san === ply.san && slugOf(item.lineId) === course.slug)) {
          taught.push({ ply, lineId: line.id, index });
        }
        theory.moves.set(key, taught);
        const after = positionKey(ply.fenAfter);
        if (!theory.moves.has(after)) theory.moves.set(after, []);
        if (!theory.through.has(after)) theory.through.set(after, line.id);
      });
    }
  }
  return theory;
}

export interface Familiar {
  /** Kursus yang sudah mulai dipelajari atau dibuat sendiri. */
  mine: (slug: string) => boolean;
  /** Posisi khas setiap pembukaan bawaan: slug menurut kunci posisi. */
  signatures: Map<string, string[]>;
}

/**
 * Cari posisi terakhir yang masih dikenal kursus, lalu lihat siapa yang melangkah keluar.
 * Memakai posisi terakhir, bukan perbedaan pertama, supaya urutan langkah yang tertukar tidak dianggap keluar.
 */
export function dissect(plies: readonly Ply[], theory: Theory, familiar: Familiar): Finding | null {
  if (!plies.length) return null;
  const keys = [positionKey(plies[0].fenBefore), ...plies.map((ply) => positionKey(ply.fenAfter))];
  let at = keys.length - 1;
  while (at >= 0 && !theory.moves.has(keys[at])) at--;
  if (at < 0) return null;
  const lineId = theory.through.get(keys[at]) ?? '';
  if (at === plies.length) return { kind: 'inside', at, lineId };
  const taught = theory.moves.get(keys[at])!;
  if (!taught.length) return { kind: 'end', at, lineId };
  if (plies[at].color !== theory.side) return { kind: 'opponent', at, taught };

  // Sebelum posisi khasnya tercapai, langkah lain bisa jadi pembukaan lain, bukan kesalahan.
  const entered = new Set(keys.slice(0, at + 1).flatMap((key) => familiar.signatures.get(key) ?? []));
  const mine = taught.filter((item) => familiar.mine(slugOf(item.lineId)));
  const reached = taught.filter((item) => entered.has(slugOf(item.lineId)));
  const relevant = mine.length ? mine : reached;
  return relevant.length ? { kind: 'you', at, taught: relevant } : { kind: 'uncovered', at, taught };
}

export interface Punishment {
  item: Misstep;
  /** Balasanmu di partai itu sudah menghukum lawan. */
  found: boolean;
}

/** Kalau langkah keluar lawan ada di soal Salah Langkah, hukumannya sudah diketahui. */
export function findPunishment(
  plies: readonly Ply[],
  finding: Finding | null,
  side: Side,
  missteps: readonly Misstep[],
): Punishment | null {
  if (finding?.kind !== 'opponent') return null;
  const slip = plies[finding.at];
  const lan = slip.from + slip.to + (slip.promotion ?? '');
  const key = positionKey(slip.fenBefore);
  const item = missteps.find((entry) => entry.slip === lan && positionKey(entry.fen) === key && slip.color !== side);
  if (!item) return null;
  const reply = plies[finding.at + 1];
  return { item, found: Boolean(reply) && reply.from + reply.to + (reply.promotion ?? '') === item.solution[0] };
}

/** Langkah berbeda yang diajarkan, tanpa pengulangan dari kursus lain. */
export function taughtMoves(taught: readonly Taught[]): Taught[] {
  return [...new Map(taught.map((item) => [item.ply.san, item])).values()];
}

export interface Leak {
  key: string;
  taught: Taught;
  /** Langkah yang kamu mainkan di sana, beserta berapa kali. */
  played: Array<{ san: string; count: number }>;
  count: number;
}

/** Posisi yang membuatmu keluar dari teori, yang paling sering lebih dulu. */
export function findLeaks(items: ReadonlyArray<{ plies: readonly Ply[]; finding: Finding | null }>): Leak[] {
  const leaks = new Map<string, Leak>();
  for (const { plies, finding } of items) {
    if (finding?.kind !== 'you') continue;
    const [taught] = finding.taught;
    const key = repairKey(taught.lineId, taught.index);
    const leak = leaks.get(key) ?? { key, taught, played: [], count: 0 };
    const { san } = plies[finding.at];
    const same = leak.played.find((item) => item.san === san);
    if (same) same.count++;
    else leak.played.push({ san, count: 1 });
    leak.played.sort((a, b) => b.count - a.count);
    leak.count++;
    leaks.set(key, leak);
  }
  return [...leaks.values()].sort((a, b) => b.count - a.count);
}

/** Selisih nilai (seperseratus pion) antara langkah teori dan langkahmu, dari sudut pandangmu. */
export function lossAgainstTheory(theoryScore: number, playedScore: number, side: Side): number {
  return (side === 'w' ? 1 : -1) * (theoryScore - playedScore);
}
