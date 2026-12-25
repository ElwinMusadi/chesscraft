import { useSyncExternalStore } from 'react';
import { EMPTY_BLIND, sanitizeBlind, type BlindRecord, type BlindSheet } from './blind';
import { grade, MAX_SLIPS, sanitizeSkills, sanitizeSlips, skillKey, type Drill, type Skills } from './coords';
import { cupScore, ROUNDS, type CupRound, type Result } from './cup';
import { sanitizeDaily, type DailyResult } from './daily';
import { MAX_GAMES, MAX_PLIES, mergeGames, type SavedGame } from './games';
import { gradeNotation, notationKey, sanitizeNotation, type NotationSkills, type Topic } from './notation';
import type { MoveTree } from './pgn';
import { addRepair, answerRepair, repairKey, REPAIR_ROUNDS, type Repairs } from './repair';
import { dayKey, EMPTY_PROGRESS, finishSheet, type LineProgress } from './schedule';
import type { Sheet, Side } from './types';
import type { Tempo, VoiceMode } from './voice';

export interface CustomCourse {
  slug: string;
  name: string;
  side: Side;
  tree: MoveTree;
}

export interface Settings {
  sound: boolean;
  /** Suara di catur buta: diam, dibacakan, atau berjalan sendiri. */
  voice: VoiceMode;
  tempo: Tempo;
  /** Sebut lajur dengan ejaan Anna, Bella, Cesar, dan seterusnya. */
  callNames: boolean;
  /** Dengar langkah dan dikte: sebut petak asalnya juga, "kuda b1 ke c3". */
  sayOrigin: boolean;
  /** Mainkan otomatis langkah awal yang sama dengan varian yang sudah dikuasai. */
  skipKnown: boolean;
  /** Nama di PGN yang terakhir dipilih sebagai pemain. */
  player: string;
  /** Tampilkan huruf dan angka di tepi papan saat latihan koordinat dan notasi. */
  edges: boolean;
}

export interface AppState {
  version: 1;
  lines: Record<string, LineProgress>;
  days: Record<string, number>;
  custom: CustomCourse[];
  blitzBest: number;
  /** Papan terbanyak yang selesai dalam satu simultan. */
  simulBest: number;
  repairs: Repairs;
  /** Id soal Salah Langkah yang sudah terpecahkan. */
  solved: string[];
  /** Turnamen yang sedang berjalan. */
  cup: CupRound[];
  cupBest: number;
  /** Partai sendiri yang diimpor ke Bedah partai, terbaru lebih dulu. */
  games: SavedGame[];
  /** Hafalan setiap petak, lajur, dan baris, 0 sampai 5. */
  squares: Skills;
  /** Kekeliruan koordinat terakhir, untuk mencari polanya. */
  slips: string[];
  /** Rekor 60 detik per latihan dan sisi papan, untuk seluruh papan. */
  sprints: Record<string, number>;
  /** Soal koordinat harian yang terakhir diselesaikan. */
  daily: DailyResult | null;
  notation: NotationSkills;
  /** Id varian yang pernah didiktekan dan tertulis tanpa salah. */
  dictated: string[];
  /** Catur buta: satu bidak, dan varian yang diikuti tanpa melihat bidaknya. */
  blind: BlindRecord;
  /** Id soal endgame yang selesai tanpa salah. */
  endgames: string[];
  /** Tebakan menang atau remis terpanjang tanpa salah. */
  judgeBest: number;
  settings: Settings;
}

const KEY = 'chesscraft.v1';

const INITIAL: AppState = {
  version: 1,
  lines: {},
  days: {},
  custom: [],
  blitzBest: 0,
  simulBest: 0,
  repairs: {},
  solved: [],
  cup: [],
  cupBest: 0,
  games: [],
  squares: {},
  slips: [],
  sprints: {},
  daily: null,
  notation: {},
  dictated: [],
  blind: EMPTY_BLIND,
  endgames: [],
  judgeBest: 0,
  settings: { sound: true, voice: 'off', tempo: 'medium', callNames: false, sayOrigin: true, skipKnown: false, player: '', edges: false },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const count = (value: unknown) => Math.max(0, Math.trunc(Number(value)) || 0);

function isTree(value: unknown): value is MoveTree {
  return (
    isRecord(value) &&
    Array.isArray(value.children) &&
    value.children.every((child) => isRecord(child) && typeof child.san === 'string' && isTree(child))
  );
}

function isGame(value: unknown): value is SavedGame {
  return (
    isRecord(value) &&
    [value.id, value.white, value.black, value.date].every((text) => typeof text === 'string') &&
    ['1-0', '0-1', '1/2-1/2', '*'].includes(value.result as string) &&
    (value.side === 'w' || value.side === 'b') &&
    Array.isArray(value.sans) &&
    value.sans.length <= MAX_PLIES &&
    value.sans.every((san) => typeof san === 'string')
  );
}

/** Terima data dari luar (berkas cadangan, versi lama) tanpa mempercayai bentuknya. */
export function sanitizeState(input: unknown): AppState | null {
  if (!isRecord(input) || input.version !== 1) return null;
  const lines: AppState['lines'] = {};
  if (isRecord(input.lines)) {
    for (const [id, raw] of Object.entries(input.lines)) {
      if (!isRecord(raw)) continue;
      const copies = Number(raw.copies);
      if (![0, 1, 2, 3].includes(copies)) continue;
      const due = typeof raw.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.due) ? raw.due : null;
      lines[id] = {
        copies: copies as LineProgress['copies'],
        step: Math.max(0, Math.min(5, Math.trunc(Number(raw.step)) || 0)),
        due,
        runs: Math.max(0, Math.trunc(Number(raw.runs)) || 0),
        cleanRuns: Math.max(0, Math.trunc(Number(raw.cleanRuns)) || 0),
      };
    }
  }
  const days: AppState['days'] = {};
  if (isRecord(input.days)) {
    for (const [day, count] of Object.entries(input.days)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Number(count) > 0) days[day] = Math.trunc(Number(count));
    }
  }
  const custom = (Array.isArray(input.custom) ? input.custom : []).filter(
    (item): item is CustomCourse =>
      isRecord(item) &&
      typeof item.slug === 'string' &&
      typeof item.name === 'string' &&
      (item.side === 'w' || item.side === 'b') &&
      isTree(item.tree),
  );
  const repairs: Repairs = {};
  if (isRecord(input.repairs)) {
    for (const raw of Object.values(input.repairs)) {
      if (!isRecord(raw) || typeof raw.lineId !== 'string' || !Number.isInteger(raw.ply) || Number(raw.ply) < 0) continue;
      const left = Math.min(REPAIR_ROUNDS, Math.max(1, Math.trunc(Number(raw.left)) || REPAIR_ROUNDS));
      repairs[repairKey(raw.lineId, Number(raw.ply))] = { lineId: raw.lineId, ply: Number(raw.ply), left };
    }
  }
  const rounds = Array.isArray(input.cup) ? input.cup : [];
  const cupValid =
    rounds.length === ROUNDS &&
    rounds.every((round) => isRecord(round) && typeof round.slug === 'string' && [null, 0, 0.5, 1].includes(round.result as Result | null));
  const sprints: AppState['sprints'] = {};
  if (isRecord(input.sprints)) {
    for (const [key, value] of Object.entries(input.sprints)) {
      if (/^(?:color|(?:find|name|hear):[wb])$/.test(key) && count(value)) sprints[key] = count(value);
    }
  }
  const texts = (value: unknown) => (Array.isArray(value) ? value : []).filter((id): id is string => typeof id === 'string');
  const settings = isRecord(input.settings) ? input.settings : {};
  return {
    version: 1,
    lines,
    days,
    custom,
    blitzBest: count(input.blitzBest),
    simulBest: count(input.simulBest),
    repairs,
    solved: texts(input.solved),
    cup: cupValid ? rounds.map((round) => ({ slug: round.slug, result: round.result })) : [],
    cupBest: Math.min(ROUNDS, Math.max(0, Math.round((Number(input.cupBest) || 0) * 2) / 2)),
    games: (Array.isArray(input.games) ? input.games : []).filter(isGame).slice(0, MAX_GAMES),
    squares: sanitizeSkills(input.squares),
    slips: sanitizeSlips(input.slips),
    sprints,
    daily: sanitizeDaily(input.daily),
    notation: sanitizeNotation(input.notation),
    dictated: [...new Set(texts(input.dictated))],
    blind: sanitizeBlind(input.blind),
    endgames: [...new Set(texts(input.endgames))],
    judgeBest: count(input.judgeBest),
    settings: {
      sound: settings.sound !== false,
      voice: settings.voice === 'read' || settings.voice === 'auto' ? settings.voice : 'off',
      tempo: settings.tempo === 'slow' || settings.tempo === 'fast' ? settings.tempo : 'medium',
      callNames: settings.callNames === true,
      sayOrigin: settings.sayOrigin !== false,
      skipKnown: settings.skipKnown === true,
      player: typeof settings.player === 'string' ? settings.player : '',
      edges: settings.edges === true,
    },
  };
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    return (raw && sanitizeState(JSON.parse(raw))) || INITIAL;
  } catch {
    return INITIAL;
  }
}

let state: AppState = typeof localStorage === 'undefined' ? INITIAL : load();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function getState(): AppState {
  return state;
}

export function setState(update: (current: AppState) => AppState): void {
  state = update(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Penyimpanan penuh atau diblokir: progres tetap berlaku sampai tab ditutup.
  }
  emit();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY) return;
    state = load();
    emit();
  });
}

export function useApp<T>(select: (state: AppState) => T): T {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => select(state),
  );
}

export function recordRun(lineId: string, sheet: Sheet, clean: boolean): LineProgress {
  const today = dayKey(new Date());
  const next = finishSheet(state.lines[lineId] ?? EMPTY_PROGRESS, sheet, clean, today);
  setState((current) => ({
    ...current,
    lines: { ...current.lines, [lineId]: next },
    days: { ...current.days, [today]: (current.days[today] ?? 0) + 1 },
  }));
  return next;
}

/** Catat satu sesi latihan hari ini bersama perubahan lainnya. */
function practiced(update: (current: AppState) => Partial<AppState>): void {
  const today = dayKey(new Date());
  setState((current) => ({
    ...current,
    ...update(current),
    days: { ...current.days, [today]: (current.days[today] ?? 0) + 1 },
  }));
}

export function recordBlitz(score: number): void {
  practiced((current) => ({ blitzBest: Math.max(current.blitzBest, score) }));
}

export function recordSimul(won: number): void {
  practiced((current) => ({ simulBest: Math.max(current.simulBest, won) }));
}

export function recordSolved(id: string): void {
  practiced((current) => ({ solved: current.solved.includes(id) ? current.solved : [...current.solved, id] }));
}

export function recordMistake(lineId: string, ply: number): void {
  setState((current) => ({ ...current, repairs: addRepair(current.repairs, lineId, ply) }));
}

export function addRepairs(items: ReadonlyArray<{ lineId: string; ply: number }>): void {
  setState((current) => ({
    ...current,
    repairs: items.reduce((repairs, item) => addRepair(repairs, item.lineId, item.ply), current.repairs),
  }));
}

export function recordRepair(key: string, right: boolean): void {
  const change = (current: AppState) => ({ repairs: answerRepair(current.repairs, key, right) });
  if (right) practiced(change);
  else setState((current) => ({ ...current, ...change(current) }));
}

export function startCup(rounds: CupRound[]): void {
  setState((current) => ({ ...current, cup: rounds }));
}

export function recordCupRound(index: number, result: Result): void {
  practiced((current) => {
    const cup = current.cup.map((round, at) => (at === index ? { ...round, result } : round));
    const finished = cup.every((round) => round.result !== null);
    return { cup, cupBest: finished ? Math.max(current.cupBest, cupScore(cup)) : current.cupBest };
  });
}

/** Nilai satu jawaban koordinat. `given` diisi kalau yang dijawab petak lain. */
export function recordSquare(
  item: string,
  side: Side,
  answer: { right: boolean; ms: number; drill: Drill; helped: boolean; given?: string },
): void {
  const key = skillKey(answer.drill, side, item);
  setState((current) => ({
    ...current,
    squares: { ...current.squares, [key]: grade(current.squares[key], answer) },
    // Yang salah dengar bukan kebiasaan keliru di papan: D dan E bersebelahan sekaligus mirip bunyinya.
    slips:
      !answer.right && answer.drill !== 'hear' && item.length === 2 && answer.given?.length === 2
        ? [...current.slips, item + answer.given].slice(-MAX_SLIPS)
        : current.slips,
  }));
}

/** Akhir satu sesi koordinat atau notasi: tandai hari ini, dan simpan rekor 60 detik kalau ada. */
export function recordSession(sprint?: { key: string; score: number }): void {
  practiced((current) =>
    sprint ? { sprints: { ...current.sprints, [sprint.key]: Math.max(current.sprints[sprint.key] ?? 0, sprint.score) } } : {},
  );
}

/** Soal harian yang selesai. Putaran tambahan di hari yang sama hanya menambah daftar yang meleset, skornya tetap yang pertama. */
export function recordDaily(result: DailyResult): void {
  practiced(({ daily }) => {
    if (!daily || daily.day < result.day) return { daily: result };
    if (daily.day > result.day || daily.side !== result.side) return {};
    return { daily: { ...daily, missed: [...new Set([...daily.missed, ...result.missed])] } };
  });
}

export function recordNotation(key: string, right: boolean, helped = false): void {
  setState((current) => ({
    ...current,
    notation: { ...current.notation, [key]: gradeNotation(current.notation[key], right, helped) },
  }));
}

/** Akhir satu dikte. Setiap aturan mendapat paling banyak satu nilai, lihat `dictationMarks`. */
export function recordDictation(lineId: string, marks: ReadonlyMap<Topic, boolean>, helped = false): void {
  const clean = [...marks.values()].every(Boolean);
  practiced(({ notation, dictated }) => {
    const next = { ...notation };
    for (const [topic, right] of marks) {
      const key = notationKey('hear', topic);
      next[key] = gradeNotation(next[key], right, helped);
    }
    return { notation: next, dictated: clean ? [...new Set([...dictated, lineId])] : dictated };
  });
}

export function recordBlindJump(score: number): void {
  practiced(({ blind }) => ({ blind: { ...blind, jump: Math.max(blind.jump, score) } }));
}

export function recordBlindLine(sheet: BlindSheet, reach: number, clean: boolean): void {
  practiced(({ blind }) => ({
    blind: {
      ...blind,
      reach: { ...blind.reach, [sheet]: Math.max(blind.reach[sheet], reach) },
      clean: { ...blind.clean, [sheet]: blind.clean[sheet] + (clean ? 1 : 0) },
    },
  }));
}

export function recordEndgame(id: string): void {
  practiced((current) => ({ endgames: current.endgames.includes(id) ? current.endgames : [...current.endgames, id] }));
}

/** Lima tebakan benar beruntun dihitung sebagai satu latihan. */
export function recordJudge(run: number): void {
  const change = (current: AppState) => ({ judgeBest: Math.max(current.judgeBest, run) });
  if (run % 5 === 0) practiced(change);
  else setState((current) => ({ ...current, ...change(current) }));
}

export function setVoice(change: Partial<Pick<Settings, 'voice' | 'tempo' | 'callNames' | 'sayOrigin'>>): void {
  setState((current) => ({ ...current, settings: { ...current.settings, ...change } }));
}

export function setEdges(edges: boolean): void {
  setState((current) => ({ ...current, settings: { ...current.settings, edges } }));
}

/** Simpan partai baru dan kembalikan jumlah partai lama yang terpaksa dilepas. */
export function saveGames(games: readonly SavedGame[], player: string): number {
  const before = new Set([...state.games, ...games].map((game) => game.id)).size;
  setState((current) => ({
    ...current,
    games: mergeGames(current.games, games),
    settings: { ...current.settings, player: player || current.settings.player },
  }));
  return before - state.games.length;
}

export function flipGame(id: string): void {
  setState((current) => ({
    ...current,
    games: current.games.map((game) => (game.id === id ? { ...game, side: game.side === 'w' ? 'b' : 'w' } : game)),
  }));
}

export function deleteGames(ids: readonly string[]): void {
  const gone = new Set(ids);
  setState((current) => ({ ...current, games: current.games.filter((game) => !gone.has(game.id)) }));
}

export function saveCustom(course: CustomCourse): void {
  setState((current) => ({
    ...current,
    custom: current.custom.some((item) => item.slug === course.slug)
      ? current.custom.map((item) => (item.slug === course.slug ? course : item))
      : [...current.custom, course],
  }));
}

export function deleteCustom(slug: string): void {
  setState((current) => ({
    ...current,
    custom: current.custom.filter((item) => item.slug !== slug),
    lines: Object.fromEntries(Object.entries(current.lines).filter(([id]) => !id.startsWith(`${slug}/`))),
    repairs: Object.fromEntries(Object.entries(current.repairs).filter(([id]) => !id.startsWith(`${slug}/`))),
    cup: current.cup.some((round) => round.slug === slug) ? [] : current.cup,
    dictated: current.dictated.filter((id) => !id.startsWith(`${slug}/`)),
  }));
}

export function replaceState(next: AppState): void {
  setState(() => next);
}
