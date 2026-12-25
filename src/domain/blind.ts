import { Chess } from 'chess.js';
import { shuffle } from './blitz';
import { FILES, isDark, SQUARES } from './coords';
import type { Line, Ply, Side } from './types';

export type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export const KIND_NAMES: Record<Kind, string> = { p: 'pion', n: 'kuda', b: 'gajah', r: 'benteng', q: 'menteri', k: 'raja' };
const SIDE_NAMES: Record<Side, string> = { w: 'Putih', b: 'Hitam' };
const upper = (text: string) => text[0].toUpperCase() + text.slice(1);

// ---------- Satu bidak ----------

/** Papan kosong, satu bidak: bisakah ia sampai dalam satu langkah? */
export interface Jump {
  piece: 'n' | 'b' | 'q';
  from: string;
  to: string;
  can: boolean;
}

export const JUMPS = 20;

const gap = (from: string, to: string) => ({
  dx: FILES.indexOf(to[0]) - FILES.indexOf(from[0]),
  dy: Number(to[1]) - Number(from[1]),
});

export function reaches(piece: Jump['piece'], from: string, to: string): boolean {
  const { dx, dy } = gap(from, to);
  const [x, y] = [Math.abs(dx), Math.abs(dy)];
  if (x + y === 0) return false;
  if (piece === 'n') return x * y === 2;
  return x === y || (piece === 'q' && x * y === 0);
}

/** Tujuan yang menyesatkan harus nyaris benar. Tujuan yang jauh meleset bisa ditebak tanpa membayangkan papan. */
function tempting(piece: Jump['piece'], from: string, to: string): boolean {
  const { dx, dy } = gap(from, to);
  const [x, y] = [Math.abs(dx), Math.abs(dy)];
  if (piece === 'n') return x + y >= 2 && x + y <= 4 && Math.max(x, y) <= 3;
  return x > 0 && y > 0 && Math.abs(x - y) <= 2;
}

/** Yang baru satu petak jauhnya terlalu mudah untuk gajah dan menteri. */
const worthwhile = (piece: Jump['piece'], from: string, to: string) => {
  const { dx, dy } = gap(from, to);
  return piece === 'n' || Math.max(Math.abs(dx), Math.abs(dy)) > 1;
};

export function pickJump(piece: Jump['piece'], can: boolean, random: () => number = Math.random): Jump {
  for (;;) {
    const from = SQUARES[Math.floor(random() * 64)];
    const targets = SQUARES.filter((to) =>
      can ? reaches(piece, from, to) && worthwhile(piece, from, to) : !reaches(piece, from, to) && tempting(piece, from, to),
    );
    if (targets.length) return { piece, from, to: targets[Math.floor(random() * targets.length)], can };
  }
}

/** Dua puluh soal, bisa dan tidak sama banyak, ketiga bidak bergantian tanpa pola. */
export function jumpSession(random: () => number = Math.random): Jump[] {
  const kinds: Jump['piece'][] = ['n', 'b', 'q'];
  return shuffle(
    Array.from({ length: JUMPS }, (_, index) => pickJump(kinds[Math.floor(index / 2) % 3], index % 2 === 0, random)),
    random,
  );
}

const shade = (square: string) => (isDark(square) ? 'gelap' : 'terang');

/** Alasan yang bisa dipakai lagi tanpa papan. */
export function explainJump({ piece, from, to, can }: Jump): string {
  const { dx, dy } = gap(from, to);
  const [x, y] = [Math.abs(dx), Math.abs(dy)];
  const way = [x && `${x} lajur ke ${dx > 0 ? 'kanan' : 'kiri'}`, y && `${y} baris ke ${dy > 0 ? 'atas' : 'bawah'}`]
    .filter(Boolean)
    .join(' dan ');
  if (piece === 'n') {
    if (can) return `${upper(way)}, itu langkah kuda.`;
    if (isDark(from) === isDark(to)) return `${from} dan ${to} sama-sama ${shade(from)}. Kuda selalu berganti warna.`;
    return `${upper(way)}. Kuda butuh 2 dan 1.`;
  }
  if (x === y) return `${upper(way)}, sama banyak. Itu satu diagonal.`;
  if (piece === 'q' && x === 0) return `Sama-sama di lajur ${from[0]}.`;
  if (piece === 'q' && y === 0) return `Sama-sama di baris ${from[1]}.`;
  if (piece === 'b' && isDark(from) !== isDark(to)) return `${from} ${shade(from)}, ${to} ${shade(to)}. Gajah tidak pernah berganti warna.`;
  return `${upper(way)}. Diagonal butuh jumlah yang sama.`;
}

// ---------- Melacak bidak ----------

/** Satu bidak yang diikuti sejak posisi awal. */
export interface Tracked {
  kind: Kind;
  color: Side;
  /** Rumahnya di posisi awal, sekaligus tanda pengenalnya. */
  home: string;
  /** Petaknya sekarang, atau null kalau sudah diambil. */
  at: string | null;
  /** Nomor urut langkah (mulai 0) dan tujuan setiap kali bidak ini berpindah. */
  path: { ply: number; from: string; to: string }[];
  /** Nomor urut langkah yang mengambilnya. */
  takenAt?: number;
}

const BACK: Kind[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

export function track(plies: readonly Ply[], count: number): Tracked[] {
  const pieces: Tracked[] = [...FILES].flatMap((file, index) => [
    { kind: BACK[index], color: 'w' as Side, home: `${file}1`, at: `${file}1`, path: [] },
    { kind: 'p' as Kind, color: 'w' as Side, home: `${file}2`, at: `${file}2`, path: [] },
    { kind: 'p' as Kind, color: 'b' as Side, home: `${file}7`, at: `${file}7`, path: [] },
    { kind: BACK[index], color: 'b' as Side, home: `${file}8`, at: `${file}8`, path: [] },
  ]);
  const on = (square: string) => pieces.find((piece) => piece.at === square);
  const move = (ply: number, from: string, to: string) => {
    const piece = on(from)!;
    piece.at = to;
    piece.path.push({ ply, from, to });
    return piece;
  };
  plies.slice(0, count).forEach(({ from, to, promotion }, ply) => {
    const mover = on(from)!;
    // En passant: pion pindah lajur ke petak kosong, dan korbannya ada di samping, bukan di petak tujuan.
    const passed = mover.kind === 'p' && from[0] !== to[0] && !on(to) ? on(to[0] + from[1]) : undefined;
    const taken = on(to) ?? passed;
    if (taken) {
      taken.at = null;
      taken.takenAt = ply;
    }
    move(ply, from, to);
    if (promotion) mover.kind = promotion as Kind;
    if (mover.kind === 'k' && Math.abs(gap(from, to).dx) === 2) {
      const short = to[0] === 'g';
      move(ply, `${short ? 'h' : 'a'}${to[1]}`, `${short ? 'f' : 'd'}${to[1]}`);
    }
  });
  return pieces;
}

/** Penulisan langkah dengan nomornya: "3. Bb5" untuk Putih, "3... a6" untuk Hitam. */
export const plyLabel = (ply: Pick<Ply, 'san' | 'color' | 'number'>) => `${ply.number}${ply.color === 'w' ? '.' : '...'} ${ply.san}`;

/** Raja dan menteri hanya satu, yang lain dikenali dari rumahnya. */
const nameOf = (piece: Tracked) =>
  `${KIND_NAMES[piece.kind]} ${SIDE_NAMES[piece.color]}${'kq'.includes(piece.kind) && piece.home[1] !== '2' && piece.home[1] !== '7' ? '' : ` dari ${piece.home}`}`;

// ---------- Ikuti langkah ----------

export type BlindSheet = 'white' | 'yellow' | 'pink';
export const BLIND_SHEETS: readonly BlindSheet[] = ['white', 'yellow', 'pink'];

/** Setelah langkah ke berapa soalnya muncul: mulai dari langkah keempat, lalu setiap tiga langkah, dan di akhir varian. */
export function checkpoints(length: number): number[] {
  const marks: number[] = [];
  for (let mark = 4; mark <= length; mark += 3) marks.push(mark);
  const last = marks[marks.length - 1];
  if (last !== undefined && length - last === 2) marks.push(length);
  return marks;
}

export type AskKind = 'where' | 'what' | 'take';

export interface Ask {
  kind: AskKind;
  text: string;
  /** Petak, 'taken', kode bidak seperti 'wn', 'empty', 'yes', atau 'no'. */
  answer: string;
  /** Pilihan untuk soal isi petak. */
  options?: string[];
  /** Petak yang dibicarakan, untuk ditandai saat papannya dibuka. */
  square: string | null;
  /** Perjalanan bidak yang ditanya, untuk digambar sebagai panah. */
  path: { from: string; to: string }[];
  explain: string;
  /** Penjelasan yang sama untuk didengar, tanpa notasi. */
  said: string;
  key: string;
}

export function optionName(code: string): string {
  if (code === 'empty') return 'Kosong';
  return `${upper(KIND_NAMES[code[1] as Kind])} ${SIDE_NAMES[code[0] as Side]}`;
}

const codeOf = (piece: Tracked) => `${piece.color}${piece.kind}`;

function weighted<T>(items: readonly T[], weightOf: (item: T) => number, random: () => number): T {
  let mark = random() * items.reduce((sum, item) => sum + weightOf(item), 0);
  for (const item of items) {
    mark -= weightOf(item);
    if (mark < 0) return item;
  }
  return items[items.length - 1];
}

/** Riwayat satu bidak dalam notasi, supaya yang salah tahu di langkah mana jejaknya hilang. */
function story(piece: Tracked, plies: readonly Ply[]): string {
  const steps = piece.path.map(({ ply }) => plyLabel(plies[ply]));
  const taken = piece.takenAt === undefined ? '' : `diambil lewat ${plyLabel(plies[piece.takenAt])}`;
  const moved = steps.length ? `bergerak lewat ${steps.join(', lalu ')}` : piece.takenAt === undefined ? 'belum pernah bergerak' : '';
  return `${upper(nameOf(piece))} ${[moved, taken].filter(Boolean).join(', lalu ')}.`;
}

/** Jejak bidak untuk telinga: hanya petak, tanpa nomor langkah. */
function trail(piece: Tracked): string {
  const stops = piece.path.map(({ to }) => `ke ${to}`).join(', lalu ');
  if (!stops) return piece.takenAt === undefined ? 'Belum pernah bergerak.' : `Diambil di ${piece.home}, tanpa pernah bergerak.`;
  return `Dari ${piece.home} ${stops}${piece.takenAt === undefined ? '' : ', dan diambil di sana'}.`;
}

function askWhere(plies: readonly Ply[], count: number, random: () => number, asked: ReadonlySet<string>): Ask | null {
  const last = plies[count - 1];
  // Bidak yang baru saja disebut tidak perlu diingat, jadi tidak ditanyakan.
  const pieces = track(plies, count).filter(
    (piece) => (piece.path.length > 0 || piece.takenAt !== undefined) && piece.at !== last.to && piece.takenAt !== count - 1,
  );
  const keyOf = (piece: Tracked) => `where:${piece.home}:${piece.at}`;
  const open = pieces.filter((piece) => !asked.has(keyOf(piece)));
  if (!open.length) return null;
  const piece = weighted(open, (item) => (item.takenAt === undefined ? 1 + 2 * (item.path.length - 1) : 0.8), random);
  return {
    kind: 'where',
    text: `Di mana ${nameOf(piece)} sekarang?`,
    answer: piece.at ?? 'taken',
    square: piece.at,
    path: piece.path.map(({ from, to }) => ({ from, to })),
    explain: story(piece, plies),
    said: trail(piece),
    key: keyOf(piece),
  };
}

function askWhat(plies: readonly Ply[], count: number, random: () => number, asked: ReadonlySet<string>): Ask | null {
  const pieces = track(plies, count);
  const last = plies[count - 1];
  const touched = new Set(pieces.flatMap((piece) => piece.path.flatMap(({ from, to }) => [from, to])));
  const on = (square: string) => pieces.find((piece) => piece.at === square);
  const keyOf = (square: string) => `what:${square}:${on(square)?.home}`;
  const squares = [...touched].filter((square) => square !== last.to && square !== last.from && !asked.has(keyOf(square)));
  if (!squares.length) return null;
  // Petak yang masih ditempati lebih bernilai daripada petak yang sudah ditinggalkan.
  const square = weighted(squares, (item) => (on(item) ? 2 : 1), random);
  const piece = on(square);
  const answer = piece ? codeOf(piece) : 'empty';
  const visitors = pieces.filter((item) => item !== piece && (item.home === square || item.path.some(({ to }) => to === square)));
  const others = shuffle(pieces.filter((item) => item.path.length > 0), random);
  const pool = [answer, 'empty', ...visitors.map(codeOf), ...(piece ? [`${piece.color === 'w' ? 'b' : 'w'}${piece.kind}`] : []), ...others.map(codeOf), 'wp', 'bp', 'wn', 'bn'];
  const options = shuffle([...new Set(pool)].slice(0, 4), random).sort((a, b) => Number(a === 'empty') - Number(b === 'empty'));
  // Petak yang ditinggalkan: cari langkah terakhir yang mengosongkannya.
  const left = Math.max(...pieces.flatMap((item) => [...item.path.filter(({ from }) => from === square).map(({ ply }) => ply), ...(item.takenAt !== undefined && item.path.at(-1)?.to === square ? [item.takenAt] : [])]), -1);
  return {
    kind: 'what',
    text: `Apa yang ada di ${square}?`,
    answer,
    options,
    square,
    path: piece ? piece.path.map(({ from, to }) => ({ from, to })) : [],
    explain: piece ? story(piece, plies) : `Kosong sejak ${plyLabel(plies[left])}.`,
    said: piece ? trail(piece) : `Kosong sejak langkah ${plies[left].number} ${SIDE_NAMES[plies[left].color]}.`,
    key: keyOf(square),
  };
}

/** "Bxd4", "Bxd4 atau Nxd4", "Bxd4, Nxd4, atau exd4". */
const either = (items: readonly string[]) =>
  items.length < 3 ? items.join(' atau ') : `${items.slice(0, -1).join(', ')}, atau ${items[items.length - 1]}`;

function askTake(plies: readonly Ply[], count: number, random: () => number, asked: ReadonlySet<string>): Ask | null {
  const chess = new Chess(plies[count - 1].fenAfter);
  const side = chess.turn();
  const keyOf = (square: string) => `take:${square}:${count}`;
  const captures = new Map<string, { san: string; name: string }[]>();
  for (const move of chess.moves({ verbose: true })) {
    if (move.captured && !move.isEnPassant()) captures.set(move.to, [...(captures.get(move.to) ?? []), { san: move.san, name: KIND_NAMES[move.piece] }]);
  }
  const yes = [...captures.keys()].filter((square) => !asked.has(keyOf(square)));
  // Hanya bidak lawan yang pernah bergerak. Bidak yang masih di rumahnya terlalu mudah dijawab tidak.
  const no = track(plies, count)
    .filter((piece) => piece.color !== side && piece.kind !== 'k' && piece.at && piece.path.length > 0 && !captures.has(piece.at))
    .map((piece) => piece.at!);
  const can = yes.length > 0 && (no.length === 0 || random() < 0.55);
  const pool = can ? yes : no;
  if (!pool.length) return null;
  const square = pool[Math.floor(random() * pool.length)];
  const takers = captures.get(square) ?? [];
  const never = `Tidak ada langkah sah ${SIDE_NAMES[side]} yang mengambil di ${square}.`;
  return {
    kind: 'take',
    text: `Giliran ${SIDE_NAMES[side]}. Bisakah ia mengambil di ${square}?`,
    answer: can ? 'yes' : 'no',
    square,
    path: [],
    explain: can ? `Dengan ${either(takers.map(({ san }) => san))}.` : never,
    said: can ? `Dengan ${either([...new Set(takers.map(({ name }) => name))])}.` : never,
    key: keyOf(square),
  };
}

const ASKERS = { where: askWhere, what: askWhat, take: askTake };
/** Letak bidak ditanya paling sering, karena itulah yang harus terus terlihat di kepala. */
const ROTATION: readonly AskKind[] = ['where', 'what', 'where', 'take'];

/** Soal untuk satu titik berhenti. `turn` adalah urutan titik itu, mulai dari 0. */
export function makeAsk(
  plies: readonly Ply[],
  count: number,
  turn: number,
  asked: ReadonlySet<string> = new Set(),
  random: () => number = Math.random,
): Ask {
  const first = ROTATION[turn % ROTATION.length];
  for (const kind of [first, 'where', 'what', 'take'] as const) {
    const ask = ASKERS[kind](plies, count, random, asked);
    if (ask) return ask;
  }
  // Semua yang bisa ditanya sudah pernah ditanya: ulangi saja.
  return askWhere(plies, count, random, new Set()) ?? askWhat(plies, count, random, new Set())!;
}

/** Lembar putih memakai varian pendek dulu. Varian yang baru saja dimainkan dihindari. */
export function pickLine(lines: readonly Line[], sheet: BlindSheet, recent: readonly string[], random: () => number = Math.random): Line {
  const fits = lines.filter((line) => sheet !== 'white' || line.plies.length <= 17);
  const open = fits.filter((line) => !recent.includes(line.id));
  const pool = open.length ? open : fits.length ? fits : lines;
  return pool[Math.floor(random() * pool.length)];
}

// ---------- Catatan ----------

export interface BlindRecord {
  /** Jawaban benar terbanyak dari 20 soal satu bidak. */
  jump: number;
  /** Langkah terjauh (setengah langkah) yang diikuti tanpa salah dan tanpa bantuan, per lembar. */
  reach: Record<BlindSheet, number>;
  /** Varian yang selesai tanpa salah dan tanpa bantuan, per lembar. */
  clean: Record<BlindSheet, number>;
}

export const EMPTY_BLIND: BlindRecord = {
  jump: 0,
  reach: { white: 0, yellow: 0, pink: 0 },
  clean: { white: 0, yellow: 0, pink: 0 },
};

/** Dua varian bersih cukup untuk naik satu lembar. */
export const CLEAN_NEEDED = 2;

export const nextBlindSheet = (record: BlindRecord): BlindSheet =>
  BLIND_SHEETS.find((sheet) => record.clean[sheet] < CLEAN_NEEDED) ?? 'pink';

/** Nomor langkah seperti di notasi: setengah langkah ke-13 adalah langkah ke-7. */
export const moveNumber = (ply: number) => Math.ceil(ply / 2);

export function sanitizeBlind(input: unknown): BlindRecord {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const whole = (value: unknown, top: number) => Math.min(top, Math.max(0, Math.trunc(Number(value)) || 0));
  const bySheet = (value: unknown, top: number) => {
    const part = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
    return { white: whole(part.white, top), yellow: whole(part.yellow, top), pink: whole(part.pink, top) };
  };
  return { jump: whole(raw.jump, JUMPS), reach: bySheet(raw.reach, 400), clean: bySheet(raw.clean, 1e6) };
}
