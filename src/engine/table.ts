/**
 * Tabel akhir permainan untuk tiga bidak: raja dan menteri, benteng, atau pion lawan raja.
 * Setiap posisi dihitung mundur dari skakmat, jadi jawabannya pasti, bukan perkiraan.
 * Pihak yang kuat selalu Putih.
 */
export type Kind = 'q' | 'r' | 'p';

export type Tables = Record<Kind, Uint8Array>;

const ILLEGAL = 255;
/** Nilai 0 berarti remis. Selain itu jumlah langkah tunggal menuju mat, ditambah satu. */
const SIZE = 64 ** 3 * 2;

const file = (square: number) => square & 7;
const rank = (square: number) => square >> 3;

/** 0: tidak segaris, 1 sampai 8: arah dari petak pertama ke petak kedua. */
const DIRECTION = new Uint8Array(4096);
const DISTANCE = new Uint8Array(4096);
const KING: number[][] = [];
const STEPS = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

for (let from = 0; from < 64; from++) {
  KING.push([]);
  STEPS.forEach(([dx, dy], index) => {
    let x = file(from) + dx;
    let y = rank(from) + dy;
    if (x >= 0 && x < 8 && y >= 0 && y < 8) KING[from].push(y * 8 + x);
    while (x >= 0 && x < 8 && y >= 0 && y < 8) {
      DIRECTION[from * 64 + y * 8 + x] = index + 1;
      x += dx;
      y += dy;
    }
  });
  for (let to = 0; to < 64; to++) {
    DISTANCE[from * 64 + to] = Math.max(Math.abs(file(from) - file(to)), Math.abs(rank(from) - rank(to)));
  }
}

export const distance = (a: number, b: number) => DISTANCE[a * 64 + b];

const at = (black: 0 | 1, wk: number, bk: number, piece: number) => (black << 18) | (wk << 12) | (bk << 6) | piece;

/** Apakah bidak putih menyerang petak itu, dengan raja putih sebagai satu-satunya penghalang. */
function attacks(kind: Kind, piece: number, target: number, wk: number): boolean {
  if (kind === 'p') return target - piece === 7 ? file(piece) > 0 : target - piece === 9 && file(piece) < 7;
  const direction = DIRECTION[piece * 64 + target];
  if (!direction || (kind === 'r' && direction > 4)) return false;
  return DIRECTION[piece * 64 + wk] !== direction || DISTANCE[piece * 64 + wk] > DISTANCE[piece * 64 + target];
}

/** Petak yang bisa dituju menteri atau benteng, terhalang kedua raja. */
function slides(kind: Kind, piece: number, wk: number, bk: number, visit: (to: number) => boolean): boolean {
  for (let index = 0; index < (kind === 'r' ? 4 : 8); index++) {
    const [dx, dy] = STEPS[index];
    let x = file(piece) + dx;
    let y = rank(piece) + dy;
    while (x >= 0 && x < 8 && y >= 0 && y < 8) {
      const to = y * 8 + x;
      if (to === wk || to === bk) break;
      if (visit(to)) return true;
      x += dx;
      y += dy;
    }
  }
  return false;
}

/** Posisi berikutnya setelah Putih melangkah, sebagai nilai tabelnya. */
function whiteChildren(kind: Kind, own: Uint8Array, tables: Partial<Tables>, wk: number, bk: number, piece: number, visit: (value: number) => boolean): boolean {
  for (const to of KING[wk]) {
    if (to === piece || DISTANCE[to * 64 + bk] < 2) continue;
    if (visit(own[at(1, to, bk, piece)])) return true;
  }
  if (kind !== 'p') return slides(kind, piece, wk, bk, (to) => visit(own[at(1, wk, bk, to)]));
  const next = piece + 8;
  if (next === wk || next === bk) return false;
  if (rank(next) === 7) return visit(tables.q![at(1, wk, bk, next)]) || visit(tables.r![at(1, wk, bk, next)]);
  if (visit(own[at(1, wk, bk, next)])) return true;
  const jump = next + 8;
  return rank(piece) === 1 && jump !== wk && jump !== bk && visit(own[at(1, wk, bk, jump)]);
}

function build(kind: Kind, tables: Partial<Tables>): Uint8Array {
  const table = new Uint8Array(SIZE);
  const open: [number[], number[]] = [[], []];
  for (let wk = 0; wk < 64; wk++) {
    for (let bk = 0; bk < 64; bk++) {
      for (let piece = 0; piece < 64; piece++) {
        const white = at(0, wk, bk, piece);
        const black = at(1, wk, bk, piece);
        const clash = wk === bk || wk === piece || bk === piece || DISTANCE[wk * 64 + bk] < 2;
        if (clash || (kind === 'p' && (rank(piece) === 0 || rank(piece) === 7))) {
          table[white] = table[black] = ILLEGAL;
          continue;
        }
        if (attacks(kind, piece, bk, wk)) table[white] = ILLEGAL;
        else open[0].push(white);
        open[1].push(black);
      }
    }
  }

  // Lapis demi lapis: lapis genap giliran Hitam (kalah), lapis ganjil giliran Putih (menang).
  let quiet = 0;
  for (let depth = 0; quiet < (kind === 'p' ? 36 : 2); depth++) {
    const black = depth % 2 === 0;
    const side = black ? 1 : 0;
    const value = depth + 1;
    const rest: number[] = [];
    const found: number[] = [];
    for (const index of open[side]) {
      const wk = (index >> 12) & 63;
      const bk = (index >> 6) & 63;
      const piece = index & 63;
      let solved = false;
      if (black) {
        let moves = 0;
        solved = true;
        for (const to of KING[bk]) {
          if (DISTANCE[to * 64 + wk] < 2) continue;
          if (to === piece) {
            // Bidak yang tidak dijaga diambil: remis.
            moves = 1;
            solved = false;
            break;
          }
          if (attacks(kind, piece, to, wk)) continue;
          moves++;
          const child = table[at(0, wk, to, piece)];
          if (child === 0 || child === ILLEGAL) {
            solved = false;
            break;
          }
        }
        if (!moves) solved = attacks(kind, piece, bk, wk);
      } else {
        solved = whiteChildren(kind, table, tables, wk, bk, piece, (child) => child === depth);
      }
      (solved ? found : rest).push(index);
    }
    // Ditulis setelah lapisnya selesai supaya tidak saling memengaruhi.
    for (const index of found) table[index] = value;
    open[side] = rest;
    quiet = found.length ? 0 : quiet + 1;
  }
  return table;
}

export function buildTables(): Tables {
  const q = build('q', {});
  const r = build('r', {});
  return { q, r, p: build('p', { q, r }) };
}

export interface Placement {
  kind: Kind;
  wk: number;
  bk: number;
  piece: number;
  black: 0 | 1;
}

/** null: remis atau tidak sah. Selain itu jumlah langkah tunggal menuju mat. */
export function lookup(tables: Tables, { kind, wk, bk, piece, black }: Placement): number | null {
  const value = tables[kind][at(black, wk, bk, piece)];
  return value === 0 || value === ILLEGAL ? null : value - 1;
}

export function isLegal(tables: Tables, { kind, wk, bk, piece, black }: Placement): boolean {
  return tables[kind][at(black, wk, bk, piece)] !== ILLEGAL;
}

const NAMES = 'abcdefgh';
export const squareName = (square: number) => `${NAMES[file(square)]}${rank(square) + 1}`;

export function toFen({ kind, wk, bk, piece, black }: Placement): string {
  const rows: string[] = [];
  for (let y = 7; y >= 0; y--) {
    let row = '';
    let gap = 0;
    for (let x = 0; x < 8; x++) {
      const square = y * 8 + x;
      const char = square === wk ? 'K' : square === bk ? 'k' : square === piece ? kind.toUpperCase() : '';
      if (!char) gap++;
      else {
        row += (gap || '') + char;
        gap = 0;
      }
    }
    rows.push(row + (gap || ''));
  }
  return `${rows.join('/')} ${black ? 'b' : 'w'} - - 0 1`;
}

/** Baca posisi tiga bidak dari FEN. null kalau bukan salah satu jenis di tabel. */
export function fromFen(fen: string): Placement | null {
  const [board, turn] = fen.split(' ');
  let wk = -1;
  let bk = -1;
  let piece = -1;
  let kind: Kind | null = null;
  let count = 0;
  board.split('/').forEach((row, index) => {
    let x = 0;
    for (const char of row) {
      if (/\d/.test(char)) {
        x += Number(char);
        continue;
      }
      const square = (7 - index) * 8 + x++;
      count++;
      if (char === 'K') wk = square;
      else if (char === 'k') bk = square;
      else if (char === 'Q' || char === 'R' || char === 'P') {
        kind = char.toLowerCase() as Kind;
        piece = square;
      }
    }
  });
  return count === 3 && kind && wk >= 0 && bk >= 0 ? { kind, wk, bk, piece, black: turn === 'b' ? 1 : 0 } : null;
}
