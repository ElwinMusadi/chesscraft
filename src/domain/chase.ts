import { Chess, type Square } from 'chess.js';
import { AREAS, FILES, KNOWN, pickItem, skillKey, type Skills } from './coords';
import { pickNotation, topicOf, turnOf, type NotationItem, type NotationSkills, type Topic } from './notation';
import type { Side } from './types';

/** Satu petak dilihat dari satu sisi papan. */
export interface Target {
  side: Side;
  square: string;
}

/** Sebanyak ini petak dikejar sekaligus, supaya petak yang sama tidak terus-menerus disebut. */
const TARGETS = 8;
/** Satu dari tiga soal dipilih menurut aturan notasi, supaya rokade, promosi, dan huruf pembeda tetap keluar. */
const RULE_EVERY = 3;
/** Soal ke petak yang meleset kembali setelah sekian soal lain. */
const RETURN_AFTER = 3;
/** Petak dengan soal pembukaan kurang dari ini dilengkapi posisi buatan. */
const ENOUGH = 4;

/** Nilai terlemah sebuah petak dari semua arah latihan koordinat, atau `undefined` kalau belum pernah dilatih. */
export function memoryOf(skills: Skills, { side, square }: Target): number | undefined {
  const values = (['find', 'name', 'hear'] as const)
    .map((drill) => skills[skillKey(drill, side, square)])
    .filter((value) => value !== undefined);
  return values.length ? Math.min(...values) : undefined;
}

/**
 * Petak yang belum hafal, dari yang terlemah. Yang sudah pernah dilatih didahulukan. Kalau jumlahnya sedikit, dilengkapi
 * petak berikutnya menurut urutan belajar: pusat dulu, lalu seperempat papan, sisi Putih sebelum Hitam.
 */
export function chaseTargets(skills: Skills): Target[] {
  const all = (['w', 'b'] as const).flatMap((side) =>
    AREAS.slice(2)
      .flatMap((area) => area.items)
      .filter((square, index, list) => list.indexOf(square) === index)
      .map((square): Target => ({ side, square })),
  );
  const weak = all
    .filter((target) => (memoryOf(skills, target) ?? KNOWN) < KNOWN)
    .sort((a, b) => memoryOf(skills, a)! - memoryOf(skills, b)!);
  const unseen = all.filter((target) => memoryOf(skills, target) === undefined);
  return [...weak, ...unseen.slice(0, Math.max(0, TARGETS - weak.length))];
}

// ---------- Posisi buatan ----------

/** Raja yang sudah berokade di belakang tiga pion, dari sisi Putih. */
const SHELTERS = [
  { king: 'g1', pawns: ['f2', 'g2', 'h2'] },
  { king: 'b1', pawns: ['a2', 'b2', 'c2'] },
];
const MOVERS = ['n', 'b', 'r', 'q'] as const;

const flip = (square: string) => `${square[0]}${9 - Number(square[1])}` as Square;

/** Bisakah bidak ini sampai di papan kosong? Halangannya diperiksa belakangan oleh chess.js. */
function lines(kind: (typeof MOVERS)[number], from: string, to: string): boolean {
  const x = Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0]));
  const y = Math.abs(Number(from[1]) - Number(to[1]));
  if (!x && !y) return false;
  if (kind === 'n') return x * y === 2;
  return (kind !== 'b' && (x === 0 || y === 0)) || (kind !== 'r' && x === y);
}

/** Langkah ke petak yang jarang disentuh pembukaan, dalam endgame kecil. Petak tujuannya tidak diserang lawan. */
export function buildMove({ side, square }: Target, random: () => number = Math.random): NotationItem | null {
  const any = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const enemy = side === 'w' ? 'b' : 'w';
  const board = AREAS[AREAS.length - 1].items;
  for (let attempt = 0; attempt < 300; attempt++) {
    const chess = new Chess();
    chess.clear();
    for (const color of ['w', 'b'] as const) {
      const { king, pawns } = any(SHELTERS);
      const at = (name: string) => (color === 'w' ? (name as Square) : flip(name));
      chess.put({ type: 'k', color }, at(king));
      for (const pawn of pawns) chess.put({ type: 'p', color }, at(pawn));
    }
    const kind = any(MOVERS);
    const from = any(board.filter((name) => lines(kind, name, square)));
    // Bidak kedua harus jenis lain, supaya nama bidaknya ikut didengarkan.
    const other = any(MOVERS.filter((name) => name !== kind));
    const spot = any(board);
    if (chess.get(from as Square) || chess.get(square as Square) || chess.get(spot as Square) || spot === from || spot === square) continue;
    chess.put({ type: kind, color: side }, from as Square);
    chess.put({ type: other, color: side }, spot as Square);
    const fen = chess.fen().replace(/ [wb] .*/, ` ${side} - - 0 1`);
    const game = new Chess(fen);
    const king = game.findPiece({ type: 'k', color: enemy })[0];
    if (game.isAttacked(king, side)) continue;
    const move = game.moves({ verbose: true }).find((item) => item.from === from && item.to === square);
    if (!move) continue;
    game.move(move.san);
    if (game.isAttacked(square as Square, enemy) || game.isStalemate()) continue;
    return { fen, san: move.san, from: move.from, to: move.to, topic: topicOf(move.san) };
  }
  return null;
}

// ---------- Pemasok soal ----------

export interface MoveSupply {
  next: () => NotationItem;
  /** Bidaknya mendarat di petak yang salah, jadi petak yang diminta kembali beberapa soal kemudian. */
  missed: (item: NotationItem) => void;
}

const keyOf = ({ side, square }: Target) => `${side}:${square}`;

/** Soal Dengar langkah: dua dari tiga menuju petak yang belum hafal, sisanya menurut aturan notasi yang lemah. */
export function moveSupply(
  pool: Map<Topic, NotationItem[]>,
  read: () => { squares: Skills; notation: NotationSkills },
  random: () => number = Math.random,
): MoveSupply {
  // Rokade disebut tanpa petak, jadi tidak melatih petak mana pun.
  const book = new Map<string, NotationItem[]>();
  for (const item of [...pool.values()].flat()) {
    if (item.topic === 'rokade') continue;
    const key = keyOf({ side: turnOf(item.fen), square: item.to });
    book.set(key, [...(book.get(key) ?? []), item]);
  }
  const recent: NotationItem[] = [];
  const visited: string[] = [];
  const back: { target: Target; due: number }[] = [];

  const toward = (target: Target): NotationItem | null => {
    const items = (book.get(keyOf(target)) ?? []).filter((item) => !recent.includes(item));
    // Kalau soalnya sedikit, sebagian diganti posisi buatan supaya tidak selalu langkah yang sama.
    return items[Math.floor(random() * Math.max(ENOUGH, items.length))] ?? buildMove(target, random) ?? items[0] ?? null;
  };

  const choose = (): NotationItem | null => {
    const count = recent.length;
    const due = back.findIndex((entry) => entry.due <= count);
    if (due >= 0) return toward(back.splice(due, 1)[0].target);
    if (count % RULE_EVERY === RULE_EVERY - 1) return null;
    const { squares } = read();
    const targets = new Map(chaseTargets(squares).map((target) => [keyOf(target), target]));
    if (!targets.size) return null;
    const key = pickItem([...targets.keys()], (name) => memoryOf(squares, targets.get(name)!), visited, random);
    return toward(targets.get(key)!);
  };

  return {
    next: () => {
      const item = choose() ?? pickNotation(pool, read().notation, 'hear', recent, random);
      recent.push(item);
      visited.push(keyOf({ side: turnOf(item.fen), square: item.to }));
      return item;
    },
    missed: (item) => {
      back.push({ target: { side: turnOf(item.fen), square: item.to }, due: recent.length + RETURN_AFTER });
    },
  };
}
