import type { Line, Ply, Sheet } from './types';

export interface TrainerState {
  line: Line;
  sheet: Sheet;
  /** Indeks langkah berikutnya yang harus dimainkan. */
  ply: number;
  mistakes: number;
  hints: number;
  /** Kesalahan berturut-turut pada langkah yang sedang ditunggu. */
  missesHere: number;
  /** 0 = tanpa bantuan, 1 = petak asal ditandai, 2 = panah penuh. */
  reveal: 0 | 1 | 2;
  /** Indeks langkah yang pernah salah, untuk ditandai di lembar. */
  missed: number[];
  lastWrong: string | null;
}

export type TrainerAction =
  | { type: 'attempt'; from: string; to: string; promotion?: string; san?: string }
  | { type: 'opponent' }
  | { type: 'hint' }
  | { type: 'restart' };

/** Berapa kali boleh salah di satu langkah sebelum jawabannya dibuka. */
const MISSES_BEFORE_REVEAL: Record<Sheet, number> = { white: 1, yellow: 2, pink: 1, review: 1 };

export function startTrainer(line: Line, sheet: Sheet, startPly = 0): TrainerState {
  return {
    line,
    sheet,
    ply: startPly,
    mistakes: 0,
    hints: 0,
    missesHere: 0,
    reveal: sheet === 'white' ? 2 : 0,
    missed: [],
    lastWrong: null,
  };
}

export function expectedPly(state: TrainerState): Ply | null {
  return state.line.plies[state.ply] ?? null;
}

export function isDone(state: TrainerState): boolean {
  return state.ply >= state.line.plies.length;
}

export function isUserTurn(state: TrainerState): boolean {
  return expectedPly(state)?.color === state.line.side;
}

/** Lembar tanpa cela: tidak ada langkah salah dan tidak ada petunjuk. */
export function isClean(state: TrainerState): boolean {
  return state.mistakes === 0 && state.hints === 0;
}

export function canHint(sheet: Sheet): boolean {
  return sheet === 'yellow';
}

function advance(state: TrainerState): TrainerState {
  return {
    ...state,
    ply: state.ply + 1,
    missesHere: 0,
    reveal: state.sheet === 'white' ? 2 : 0,
    lastWrong: null,
  };
}

export function trainerReducer(state: TrainerState, action: TrainerAction): TrainerState {
  switch (action.type) {
    case 'restart':
      return startTrainer(state.line, state.sheet);
    case 'opponent':
      return isDone(state) || isUserTurn(state) ? state : advance(state);
    case 'hint': {
      if (!canHint(state.sheet) || !isUserTurn(state) || state.reveal === 2) return state;
      return { ...state, hints: state.hints + 1, reveal: state.reveal === 0 ? 1 : 2 };
    }
    case 'attempt': {
      const expected = expectedPly(state);
      if (!expected || !isUserTurn(state)) return state;
      const correct =
        expected.from === action.from &&
        expected.to === action.to &&
        (expected.promotion ?? undefined) === (action.promotion ?? undefined);
      if (correct) return advance(state);
      const missesHere = state.missesHere + 1;
      return {
        ...state,
        mistakes: state.mistakes + 1,
        missesHere,
        reveal: missesHere >= MISSES_BEFORE_REVEAL[state.sheet] ? 2 : state.reveal,
        missed: state.missed.includes(state.ply) ? state.missed : [...state.missed, state.ply],
        lastWrong: action.san ?? `${action.from}${action.to}`,
      };
    }
  }
}
