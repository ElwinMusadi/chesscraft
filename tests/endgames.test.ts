import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { ALSO, ENDGAMES, TASK_COUNT, taskId } from '../src/data/endgames';
import { boardKey, countPieces, endingOf, HOLD_MOVES, holding, options, randomTask, reply, riddle, taskSide, valueOf } from '../src/domain/endgame';
import { SQUARES } from '../src/domain/coords';
import { search } from '../src/engine/search';
import { buildTables, fromFen, isLegal, lookup, toFen } from '../src/engine/table';

const tables = buildTables();
const tasks = ENDGAMES.flatMap((lesson) => lesson.tasks.map((task, index) => ({ lesson, task, id: taskId(lesson, index) })));
const played = tasks.filter(({ task }) => !task.line);
const exact = played.filter(({ task }) => countPieces(task.fen) === 3);

let seed = 21;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

describe('tabel endgame', () => {
  it('mat terjauh sama dengan yang dikenal di teori', () => {
    const farthest = (kind: 'q' | 'r' | 'p') => {
      let most = 0;
      for (let index = 0; index < 262144; index++) if (tables[kind][index] !== 255) most = Math.max(most, tables[kind][index] - 1);
      return (most + 1) / 2;
    };
    expect([farthest('q'), farthest('r'), farthest('p')]).toEqual([10, 16, 28]);
  });

  it('sah dan tidaknya posisi sama dengan chess.js, dan FEN bolak-balik utuh', () => {
    for (let n = 0; n < 1500; n++) {
      const kind = (['q', 'r', 'p'] as const)[n % 3];
      const spot = () => Math.floor(random() * 64);
      const placement = { kind, wk: spot(), bk: spot(), piece: spot(), black: (n % 2) as 0 | 1 };
      if (!isLegal(tables, placement)) continue;
      const fen = toFen(placement);
      expect(fromFen(fen)).toEqual(placement);
      const chess = new Chess(fen);
      const plies = lookup(tables, placement);
      if (chess.isCheckmate()) expect(plies).toBe(0);
      if (chess.isStalemate()) expect(plies).toBeNull();
      // Nilai setiap posisi harus sejalan dengan nilai semua langkahnya.
      const values = options(tables, fen).map((option) => option.value);
      if (!values.length) continue;
      const wins = values.filter((value): value is number => value !== null);
      const expected = placement.black ? (wins.length === values.length ? Math.max(...wins) + 1 : null) : wins.length ? Math.min(...wins) + 1 : null;
      expect(plies, fen).toBe(expected);
    }
  });
});

describe('materi endgame', () => {
  it('id unik, posisi sah, dan petunjuknya menyebut petak sungguhan', () => {
    expect(new Set(tasks.map(({ id }) => id)).size).toBe(TASK_COUNT);
    for (const { task, id } of tasks) {
      expect(() => new Chess(task.fen), id).not.toThrow();
      for (const square of task.zone?.split(' ') ?? []) expect(SQUARES, id).toContain(square);
    }
  });

  it('Putih memang menang dan Hitam memang bisa remis', () => {
    for (const { task, id } of exact) expect(valueOf(tables, task.fen) !== null, id).toBe(taskSide(task) === 'w');
  });

  it('klaim di soal cocok dengan tabel', () => {
    const kept = (id: string) => holding(tables, tasks.find((item) => item.id === id)!.task.fen).map((option) => option.move.san);
    const mate = (id: string) => Math.ceil(valueOf(tables, tasks.find((item) => item.id === id)!.task.fen)! / 2);
    expect([mate('menteri/1'), mate('menteri/2'), mate('benteng/1'), mate('benteng/2')]).toEqual([1, 2, 1, 2]);
    expect(kept('benteng/2')[0]).toBe('Rg1');
    expect(kept('bujur-sangkar/1')).toEqual(['a5']);
    expect(kept('bujur-sangkar/3')).toEqual(['c6']);
    expect(kept('bujur-sangkar/4')).toHaveLength(3);
    expect(kept('oposisi/5')).toEqual(['d7']);
    expect(kept('petak-kunci/3')).toEqual(['Kc2']);
    expect(kept('bertahan/1')).toEqual(['Kd8']);
    expect(kept('bertahan/2')).toEqual(['Kf8']);
    expect(kept('pion-tepi/2')).toEqual(['Kb7']);
    expect(kept('pion-tepi/3').sort()).toEqual(['Kb8', 'Kc7']);
  });

  it('persegi yang diwarnai persis berisi petak penyelamat', () => {
    for (const id of ['bujur-sangkar/2', 'bujur-sangkar/4', 'bujur-sangkar/5']) {
      const { task } = tasks.find((item) => item.id === id)!;
      const zone = new Set(task.zone!.split(' '));
      for (const { move, value } of options(tables, task.fen)) expect(zone.has(move.to), `${id} ${move.san}`).toBe(value === null);
    }
  });

  it('varian teknik sah, dan langkah pengganti yang diakui juga sah', () => {
    for (const { task, id } of tasks.filter((item) => item.task.line)) {
      const chess = new Chess(task.fen);
      const sans = task.line!.split(' ');
      expect(ALSO[id], id).toHaveLength(sans.length);
      sans.forEach((san, at) => {
        const mine = chess.turn() === taskSide(task);
        expect(ALSO[id][at] !== null, `${id} ${at}`).toBe(mine);
        for (const other of ALSO[id][at] ?? []) {
          expect(other).not.toBe(san);
          expect(chess.moves(), `${id} ${other}`).toContain(other);
        }
        expect(chess.move(san).san).toBe(san);
      });
      for (const at of Object.keys(task.notes ?? {})) expect(Number(at)).toBeLessThan(sans.length);
    }
  });
});

/** Mainkan satu soal: pemain memilih dengan `choose`, lawan memakai balasan sempurna. */
function playOut(fen: string, side: 'w' | 'b', choose: (fen: string) => string) {
  const chess = new Chess(fen);
  const seen = new Set<string>();
  const withPawn = /p/i.test(fen.split(' ')[0]);
  let mine = 0;
  for (let ply = 0; ply < 140; ply++) {
    const now = chess.fen();
    if (chess.turn() === side) {
      chess.move(choose(now));
      mine++;
    } else chess.move(reply(tables, now, seen)!.san);
    seen.add(boardKey(chess.fen()));
    const ending = endingOf(chess, side, withPawn, mine);
    if (ending) return { ending, mine, fen: chess.fen() };
  }
  return { ending: null, mine, fen: chess.fen() };
}

describe('bermain melawan lawan sempurna', () => {
  it('langkah terbaik menyelesaikan setiap soal, dan mat tepat pada waktunya', () => {
    for (const { task, id } of exact) {
      const side = taskSide(task);
      const { ending, mine } = playOut(task.fen, side, (fen) => holding(tables, fen)[0].move.san);
      if (side === 'b') expect(['stalemate', 'bare', 'held'], id).toContain(ending?.kind);
      else if (/P/.test(task.fen.split(' ')[0])) expect(ending?.kind, id).toBe('promoted');
      else expect([ending?.kind, mine], id).toEqual(['mate', Math.ceil(valueOf(tables, task.fen)! / 2)]);
    }
  });

  it('bertahan dengan langkah benar yang mana pun tetap remis', () => {
    for (const { task, id } of exact.filter((item) => taskSide(item.task) === 'b')) {
      for (let round = 0; round < 6; round++) {
        const { ending, mine } = playOut(task.fen, 'b', (fen) => {
          const kept = holding(tables, fen);
          return kept[Math.floor(random() * kept.length)].move.san;
        });
        expect(ending?.kind, id).not.toBe('spoiled');
        expect(ending, id).not.toBeNull();
        expect(mine).toBeLessThanOrEqual(HOLD_MOVES);
      }
    }
  });

  it('cara tangga di pelajaran dua benteng memang berakhir mat', () => {
    /** Persis seperti yang diajarkan: jaga satu baris, skak di baris berikutnya, geser ke ujung kalau didekati. */
    const ladder = (fen: string) => {
      const chess = new Chess(fen);
      const king = chess.findPiece({ type: 'k', color: 'b' })[0];
      const row = Number(king[1]);
      const [front, rear] = chess.findPiece({ type: 'r', color: 'w' }).sort((x, y) => Number(y[1]) - Number(x[1]));
      const far = king[0] <= 'd' ? ['h', 'g'] : ['a', 'b'];
      const wanted = [
        ...(Number(front[1]) === row - 1 ? [rear + rear[0] + row] : [front + front[0] + (row - 1), rear + rear[0] + (row - 1)]),
        ...[front, rear].flatMap((rook) => far.map((file) => rook + file + rook[1])),
      ];
      const safe = chess.moves({ verbose: true }).filter((move) => {
        const next = new Chess(move.after);
        return !next.isStalemate() && !next.moves({ verbose: true }).some((answer) => answer.captured);
      });
      return wanted.map((text) => safe.find((move) => move.from + move.to === text)).find(Boolean) ?? safe[0];
    };
    for (const { task, id } of played.filter((item) => countPieces(item.task.fen) === 4)) {
      const chess = new Chess(task.fen);
      for (let ply = 0; ply < 50 && !chess.isGameOver(); ply++) {
        chess.move(chess.turn() === 'w' ? ladder(chess.fen()).san : search(chess.fen(), { budget: 60, depth: 4 }).move!);
      }
      expect(chess.isCheckmate(), `${id} ${chess.history().join(' ')}`).toBe(true);
    }
  });

  it('soal acak sesuai sisinya', () => {
    for (let n = 0; n < 12; n++) {
      for (const [kind, side] of [['q', 'w'], ['r', 'w'], ['p', 'w'], ['p', 'b']] as const) {
        const fen = randomTask(tables, kind, side, random);
        expect(fen.split(' ')[1]).toBe(side);
        expect(valueOf(tables, fen) !== null).toBe(side === 'w');
      }
    }
  });

  it('tebakan seimbang dan kunci jawabannya benar', () => {
    let wins = 0;
    for (let n = 0; n < 120; n++) {
      const item = riddle(tables, random);
      expect(valueOf(tables, item.fen) !== null).toBe(item.win);
      if (item.key) expect(valueOf(tables, item.key.after) !== null).toBe(item.win);
      if (item.win) wins++;
    }
    expect(wins).toBeGreaterThan(35);
    expect(wins).toBeLessThan(85);
  });
});
