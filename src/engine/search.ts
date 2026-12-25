import { Chess, type Move } from 'chess.js';

/**
 * Lawan latihan sederhana: alpha-beta dengan pendalaman bertahap dan pencarian
 * tangkapan. Cukup untuk menghukum bidak yang menggantung, bukan pengganti mesin analisis.
 */
const VALUE: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 100_000;

class TimeUp extends Error {}

function centrality(file: number, rank: number): number {
  return 3.5 - Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5));
}

/** Nilai posisi dari sudut pandang Putih, dalam seperseratus pion. */
export function evaluate(chess: Chess): number {
  const board = chess.board();
  let material = 0;
  for (const row of board) for (const cell of row) if (cell && cell.type !== 'p') material += VALUE[cell.type];
  const endgame = material < 2600;
  let score = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const cell = board[y][x];
      if (!cell) continue;
      const advance = cell.color === 'w' ? 7 - y : y;
      const center = centrality(x, y);
      let value = VALUE[cell.type];
      if (cell.type === 'p') value += advance * (endgame ? 12 : 4) + (x === 3 || x === 4 ? advance * 5 : 0);
      else if (cell.type === 'n') value += center * 14 - (advance === 0 ? 12 : 0);
      else if (cell.type === 'b') value += center * 7 - (advance === 0 ? 12 : 0);
      else if (cell.type === 'r') value += advance === 6 ? 20 : 0;
      else if (cell.type === 'q') value += center * 2;
      else value += endgame ? center * 12 : advance === 0 && (x <= 2 || x === 6) ? 35 : -advance * 25;
      score += cell.color === 'w' ? value : -value;
    }
  }
  return score;
}

const order = (moves: Move[], first?: string) =>
  moves.sort((a, b) => rank(b, first) - rank(a, first));

function rank(move: Move, first?: string): number {
  if (move.lan === first) return 1_000_000;
  let score = 0;
  if (move.captured) score += 10_000 + VALUE[move.captured] * 10 - VALUE[move.piece];
  if (move.promotion) score += 9_000;
  return score;
}

export interface SearchOptions {
  budget?: number;
  depth?: number;
  /** Kesalahan acak maksimum per langkah, dalam seperseratus pion. 0 berarti bermain sebaik mungkin. */
  noise?: number;
  random?: () => number;
}

export interface SearchResult {
  move: string | null;
  /** Nilai dari sudut pandang Putih. */
  score: number;
}

export function search(fen: string, options: SearchOptions = {}): SearchResult {
  const { budget = 900, depth: maxDepth = 5, noise = 0, random = Math.random } = options;
  const chess = new Chess(fen);
  const deadline = Date.now() + budget;
  const guard = () => {
    if (Date.now() > deadline) throw new TimeUp();
  };
  const side = () => (chess.turn() === 'w' ? 1 : -1);

  const quiesce = (alpha: number, beta: number, depth: number): number => {
    guard();
    const stand = side() * evaluate(chess);
    if (stand >= beta || depth === 0) return stand;
    let best = Math.max(alpha, stand);
    for (const move of order(chess.moves({ verbose: true }).filter((item) => item.captured))) {
      chess.move(move);
      const score = -quiesce(-beta, -best, depth - 1);
      chess.undo();
      if (score >= beta) return score;
      best = Math.max(best, score);
    }
    return best;
  };

  const negamax = (depth: number, alpha: number, beta: number, ply: number): number => {
    guard();
    const moves = chess.moves({ verbose: true });
    if (!moves.length) return chess.inCheck() ? -MATE + ply : 0;
    if (chess.isInsufficientMaterial() || chess.isThreefoldRepetition()) return 0;
    if (depth === 0) return quiesce(alpha, beta, 4);
    let best = -Infinity;
    for (const move of order(moves)) {
      chess.move(move);
      const score = -negamax(depth - 1, -beta, -Math.max(alpha, best), ply + 1);
      chess.undo();
      best = Math.max(best, score);
      if (best >= beta) break;
    }
    return best;
  };

  const roots = chess.moves({ verbose: true });
  const sign = side();
  if (!roots.length) return { move: null, score: chess.inCheck() ? -sign * MATE : 0 };
  let choice = order(roots)[0].lan;
  let value = sign * evaluate(chess);
  // Derau dikunci per langkah supaya pilihannya konsisten di setiap kedalaman.
  const blur = new Map(roots.map((move) => [move.lan, noise ? random() * noise : 0]));
  try {
    for (let depth = 1; depth <= maxDepth; depth++) {
      let best = -Infinity;
      let leader = choice;
      let leaderValue = value;
      for (const move of order(roots, choice)) {
        chess.move(move);
        const exact = -negamax(depth - 1, -Infinity, noise ? Infinity : -best, 1);
        const score = exact + blur.get(move.lan)!;
        chess.undo();
        if (score > best) {
          best = score;
          leader = move.lan;
          leaderValue = exact;
        }
      }
      choice = leader;
      value = leaderValue;
      if (Math.abs(best) > MATE - 100) break;
    }
  } catch (error) {
    if (!(error instanceof TimeUp)) throw error;
  }
  return { move: choice, score: sign * value };
}

export function findBestMove(fen: string, budget?: number): string | null {
  return search(fen, { budget }).move;
}
