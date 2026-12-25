import { hash } from './course';
import { buildPlies, parsePgn, PgnError, type MoveNode } from './pgn';
import type { Ply, Side } from './types';

/** Partai sungguhan milik pemain. Hanya bagian pembukaannya yang disimpan. */
export interface SavedGame {
  id: string;
  white: string;
  black: string;
  /** YYYY-MM-DD, atau kosong kalau tidak tercatat. */
  date: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  side: Side;
  sans: string[];
}

export type RawGame = Omit<SavedGame, 'side'>;

export interface ReadResult {
  games: RawGame[];
  skipped: Array<{ label: string; reason: string }>;
  /** Berkas berisi lebih banyak partai daripada yang dibaca. */
  more: boolean;
}

export const MAX_GAMES = 200;
/** 20 langkah penuh, lebih panjang dari varian mana pun di kursus bawaan. */
export const MAX_PLIES = 40;

const TAG = /\[(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]/g;

interface Section {
  tags: Record<string, string>;
  moves: string;
}

/** Pisahkan berkas menjadi partai: tag yang muncul setelah langkah berarti partai baru. */
function* sections(text: string): Generator<Section> {
  let tags: Record<string, string> = {};
  let at = 0;
  let started = false;
  for (const match of text.matchAll(TAG)) {
    const between = text.slice(at, match.index).trim();
    if (between) {
      yield { tags, moves: between };
      tags = {};
    }
    tags[match[1]] = match[2].replace(/\\(["\\])/g, '$1').trim();
    at = match.index + match[0].length;
    started = true;
  }
  const rest = text.slice(at).trim();
  if (rest || started) yield { tags, moves: rest };
}

const isName = (name: string) => name !== '' && name !== '?';

function readDate(tags: Record<string, string>): string {
  const value = (tags.Date ?? tags.UTCDate ?? '').replace(/\./g, '-');
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
}

function mainLine(moves: string): MoveNode[] {
  const line: MoveNode[] = [];
  let level = parsePgn(moves).children;
  while (level.length && line.length < MAX_PLIES) {
    line.push(level[0]);
    level = level[0].children;
  }
  return line;
}

/** Baca satu atau banyak partai. Partai yang rusak dilewati dan disebutkan, bukan menggagalkan semuanya. */
export function readGames(text: string): ReadResult {
  const result: ReadResult = { games: [], skipped: [], more: false };
  const seen = new Set<string>();
  let number = 0;
  for (const { tags, moves } of sections(text.replace(/^\uFEFF/, ''))) {
    if (result.games.length === MAX_GAMES) {
      result.more = true;
      break;
    }
    number++;
    const white = tags.White ?? '';
    const black = tags.Black ?? '';
    const label = isName(white) || isName(black) ? `${white || '?'} lawan ${black || '?'}` : `Partai ${number}`;
    const skip = (reason: string) => result.skipped.push({ label, reason });
    const variant = tags.Variant?.toLowerCase();
    if (tags.FEN || tags.SetUp === '1' || (variant && variant !== 'standard')) {
      skip('tidak dimulai dari posisi awal catur biasa');
      continue;
    }
    try {
      const sans = buildPlies(mainLine(moves)).map((ply) => ply.san);
      if (!sans.length) {
        skip('tidak berisi langkah');
        continue;
      }
      const date = readDate(tags);
      const ending = tags.Result ?? moves.match(/(1-0|0-1|1\/2-1\/2)\s*$/)?.[1];
      const id = hash([white, black, date, tags.UTCTime ?? tags.StartTime ?? '', ...sans].join('|'));
      if (seen.has(id)) continue;
      seen.add(id);
      result.games.push({
        id,
        white: isName(white) ? white : '',
        black: isName(black) ? black : '',
        date,
        result: ending === '1-0' || ending === '0-1' || ending === '1/2-1/2' ? ending : '*',
        sans,
      });
    } catch (error) {
      skip(error instanceof PgnError ? error.message.replace(/\.$/, '').toLowerCase() : 'ada langkah yang tidak sah');
    }
  }
  return result;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Nama pemain di kumpulan partai, yang paling sering muncul lebih dulu. */
export function playerNames(games: readonly RawGame[]): Array<{ name: string; count: number }> {
  const names = new Map<string, { name: string; count: number }>();
  for (const game of games) {
    for (const name of [game.white, game.black]) {
      if (!name) continue;
      const entry = names.get(name.toLowerCase()) ?? { name, count: 0 };
      entry.count++;
      names.set(name.toLowerCase(), entry);
    }
  }
  return [...names.values()].sort((a, b) => b.count - a.count);
}

/** Tentukan sisi pemain di setiap partai. Partai tanpa nama itu tidak ikut. */
export function claimGames(games: readonly RawGame[], player: { name: string } | { side: Side }): SavedGame[] {
  return games.flatMap((game) => {
    if ('side' in player) return [{ ...game, side: player.side }];
    if (same(game.white, player.name)) return [{ ...game, side: 'w' as const }];
    if (same(game.black, player.name)) return [{ ...game, side: 'b' as const }];
    return [];
  });
}

/** Partai tanpa tanggal di atas, lalu yang terbaru. */
const byDate = (a: SavedGame, b: SavedGame) =>
  a.date === b.date ? 0 : !a.date ? -1 : !b.date ? 1 : a.date < b.date ? 1 : -1;

/** Gabungkan dengan yang tersimpan. Kalau penuh, yang dilepas partai lama, bukan yang baru diimpor. */
export function mergeGames(saved: readonly SavedGame[], incoming: readonly SavedGame[]): SavedGame[] {
  const fresh = new Set(incoming.map((game) => game.id));
  const kept = saved.filter((game) => !fresh.has(game.id)).sort(byDate);
  return [...incoming, ...kept].slice(0, MAX_GAMES).sort(byDate);
}

export function ownResult(game: SavedGame): '1' | '½' | '0' | '' {
  if (game.result === '*') return '';
  if (game.result === '1/2-1/2') return '½';
  return (game.result === '1-0') === (game.side === 'w') ? '1' : '0';
}

const played = new WeakMap<SavedGame, Ply[]>();

/** Langkah lengkap dengan posisinya. Kosong kalau data tersimpannya rusak. */
export function gamePlies(game: SavedGame): Ply[] {
  let plies = played.get(game);
  if (!plies) {
    try {
      plies = buildPlies(game.sans.map((san) => ({ san })));
    } catch {
      plies = [];
    }
    played.set(game, plies);
  }
  return plies;
}
