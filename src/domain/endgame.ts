import { Chess, type Move } from 'chess.js';
import type { EndgameTask } from '../data/endgames';
import { distance, fromFen, isLegal, lookup, toFen, type Kind, type Placement, type Tables } from '../engine/table';
import type { Side } from './types';

/** Kamu Putih berarti harus menang, kamu Hitam berarti harus menahan remis. */
export const taskSide = (task: Pick<EndgameTask, 'fen' | 'side'>): Side => task.side ?? (task.fen.split(' ')[1] === 'b' ? 'b' : 'w');

export const countPieces = (fen: string) => fen.split(' ')[0].replace(/[^a-z]/gi, '').length;

/** Langkah tunggal menuju mat kalau Putih menang, null kalau remis. */
export function valueOf(tables: Tables, fen: string): number | null {
  const placement = fromFen(fen);
  return placement ? lookup(tables, placement) : null;
}

export interface Option {
  move: Move;
  value: number | null;
}

export function options(tables: Tables, fen: string): Option[] {
  return new Chess(fen).moves({ verbose: true }).map((move) => ({ move, value: valueOf(tables, move.after) }));
}

/** Langkah yang tidak mengubah hasil bagi yang melangkah, yang terbaik lebih dulu. */
export function holding(tables: Tables, fen: string): Option[] {
  const won = valueOf(tables, fen) !== null;
  const white = fen.split(' ')[1] === 'w';
  const kept = options(tables, fen).filter((option) => (option.value !== null) === won);
  return won ? kept.sort((a, b) => (white ? a.value! - b.value! : b.value! - a.value!)) : kept;
}

/**
 * Balasan lawan yang sempurna. Raja sendirian menunda mat selama mungkin.
 * Penyerang yang hanya bisa remis memilih langkah dengan jawaban benar paling sedikit.
 */
export function reply(tables: Tables, fen: string, seen: ReadonlySet<string> = new Set()): Move | null {
  const kept = holding(tables, fen);
  if (!kept.length) return null;
  if (valueOf(tables, fen) !== null || fen.split(' ')[1] === 'b') return kept[0].move;
  const ranked = kept.map(({ move }) => {
    const answers = options(tables, move.after);
    const right = answers.filter((answer) => answer.value === null);
    const loses = right.some((answer) => answer.move.captured);
    const again = seen.has(boardKey(move.after));
    // Pat dan pion yang langsung hilang mengakhiri tekanan, jadi dipilih paling akhir.
    const ease = answers.length ? right.length / answers.length : 2;
    return { move, cost: ease + (loses ? 3 : 0) + (again ? 1.5 : 0) - (move.piece === 'p' ? 0.01 : 0) };
  });
  return ranked.sort((a, b) => a.cost - b.cost)[0].move;
}

export const boardKey = (fen: string) => fen.split(' ').slice(0, 2).join(' ');

/** Bertahan sekian langkah tanpa salah sudah membuktikan kamu paham. */
export const HOLD_MOVES = 12;

export type Ending = { kind: 'mate' | 'promoted' | 'stalemate' | 'bare' | 'held' } | { kind: 'spoiled'; why: string };

/** Apakah soal sudah selesai pada posisi ini? */
export function endingOf(chess: Chess, side: Side, startedWithPawn: boolean, moves: number): Ending | null {
  if (chess.isCheckmate()) return { kind: 'mate' };
  const drawn = chess.isStalemate() ? 'pat' : chess.isInsufficientMaterial() ? 'bidak tidak cukup untuk mat' : null;
  if (side === 'b') {
    if (drawn) return { kind: chess.isStalemate() ? 'stalemate' : 'bare' };
    return moves >= HOLD_MOVES ? { kind: 'held' } : null;
  }
  if (drawn) return { kind: 'spoiled', why: drawn };
  if (chess.isThreefoldRepetition()) return { kind: 'spoiled', why: 'posisi yang sama muncul tiga kali' };
  if (chess.isDrawByFiftyMoves()) return { kind: 'spoiled', why: 'aturan 50 langkah' };
  return startedWithPawn && /[QR]/.test(chess.fen().split(' ')[0]) && countPieces(chess.fen()) === 3 ? { kind: 'promoted' } : null;
}

const pick = (random: () => number, size: number) => Math.min(size - 1, Math.floor(random() * size));

function scatter(kind: Kind, black: 0 | 1, random: () => number): Placement {
  return { kind, wk: pick(random, 64), bk: pick(random, 64), piece: pick(random, 64), black };
}

/** Posisi acak yang menuntut: mat yang tidak langsung ada, atau hanya sedikit langkah yang benar. */
export function randomTask(tables: Tables, kind: Kind, side: Side, random: () => number = Math.random): string {
  for (let attempt = 0; attempt < 20000; attempt++) {
    const placement = scatter(kind, side === 'b' ? 1 : 0, random);
    if (!isLegal(tables, placement)) continue;
    const value = lookup(tables, placement);
    if ((value !== null) !== (side === 'w')) continue;
    if (kind !== 'p') {
      if (value! >= (kind === 'q' ? 11 : 17)) return toFen(placement);
      continue;
    }
    if (Math.max(distance(placement.wk, placement.piece), distance(placement.bk, placement.piece)) > 3) continue;
    const fen = toFen(placement);
    const kept = holding(tables, fen);
    if (kept.length > 2 || options(tables, fen).length < 4 || kept.some((option) => option.move.captured)) continue;
    return fen;
  }
  return kind === 'p' && side === 'b' ? '8/8/4k3/8/4PK2/8/8/8 b - - 0 1' : '8/8/8/4k3/8/8/8/R3K3 w - - 0 1';
}

export interface Riddle {
  fen: string;
  win: boolean;
  plies: number | null;
  /** Langkah yang menentukan, kalau yang melangkah harus tepat. */
  key: Move | null;
  only: boolean;
}

/** Soal menang atau remis: seimbang antara keduanya, dan kedua raja cukup dekat untuk berperan. */
export function riddle(tables: Tables, random: () => number = Math.random): Riddle {
  const win = random() < 0.5;
  for (;;) {
    const placement = scatter('p', random() < 0.5 ? 0 : 1, random);
    if (!isLegal(tables, placement)) continue;
    const plies = lookup(tables, placement);
    if ((plies !== null) !== win) continue;
    if (Math.max(distance(placement.wk, placement.piece), distance(placement.bk, placement.piece)) > 4) continue;
    const fen = toFen(placement);
    const moves = options(tables, fen);
    if (moves.length < 3) continue;
    const kept = holding(tables, fen);
    if (kept.some((option) => option.move.captured)) continue;
    // Yang melangkah menentukan hasilnya: Putih yang menang, atau Hitam yang menahan remis.
    const decides = win === (placement.black === 0);
    if (decides && kept.length > moves.length / 2) continue;
    return { fen, win, plies, key: decides ? kept[0].move : null, only: kept.length === 1 };
  }
}
