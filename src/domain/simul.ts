import type { Line } from './types';

/**
 * Pameran simultan: beberapa papan dimainkan bergiliran, satu langkah per kunjungan.
 * Satu langkah salah menjatuhkan papan itu, papan lain jalan terus.
 */
export interface SimulBoard {
  line: Line;
  ply: number;
  status: 'live' | 'won' | 'fallen';
  /** Langkah keliru yang menjatuhkan papan. */
  slip?: string;
}

export interface SimulState {
  boards: SimulBoard[];
  active: number;
}

/** Mainkan langkah lawan sampai giliran pemain atau varian habis. */
function settle(board: SimulBoard): SimulBoard {
  let { ply } = board;
  while (ply < board.line.plies.length && board.line.plies[ply].color !== board.line.side) ply++;
  return { ...board, ply, status: ply >= board.line.plies.length ? 'won' : board.status };
}

export function startSimul(lines: readonly Line[]): SimulState {
  return { boards: lines.map((line) => settle({ line, ply: 0, status: 'live' })), active: 0 };
}

export function nextLive(state: SimulState): number {
  const count = state.boards.length;
  for (let step = 1; step <= count; step++) {
    const index = (state.active + step) % count;
    if (state.boards[index].status === 'live') return index;
  }
  return state.active;
}

export function simulMove(state: SimulState, move: { from: string; to: string; promotion?: string; san: string }): SimulState {
  const board = state.boards[state.active];
  const expected = board?.line.plies[board.ply];
  if (!expected || board.status !== 'live') return state;
  const right = expected.from === move.from && expected.to === move.to && expected.promotion === move.promotion;
  const updated: SimulBoard = right
    ? settle({ ...board, ply: board.ply + 1 })
    : { ...board, status: 'fallen', slip: move.san };
  return { ...state, boards: state.boards.map((item, index) => (index === state.active ? updated : item)) };
}

export function walk(state: SimulState): SimulState {
  return { ...state, active: nextLive(state) };
}

export function isSimulOver(state: SimulState): boolean {
  return state.boards.every((board) => board.status !== 'live');
}

/** Pilih varian dari sebanyak mungkin kursus berbeda, supaya papan tidak mirip satu sama lain. */
export function pickBoards(lines: readonly Line[], count: number, shuffle: <T>(items: readonly T[]) => T[]): Line[] {
  const byCourse = new Map<string, Line[]>();
  for (const line of shuffle(lines)) {
    const slug = line.id.split('/')[0];
    byCourse.set(slug, [...(byCourse.get(slug) ?? []), line]);
  }
  const groups = shuffle([...byCourse.values()]);
  const picked: Line[] = [];
  for (let round = 0; picked.length < count && groups.some((group) => group.length > round); round++) {
    for (const group of groups) if (group[round] && picked.length < count) picked.push(group[round]);
  }
  return picked;
}
