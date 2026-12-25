import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { OPENINGS } from '../src/data';
import { MISSTEPS } from '../src/data/missteps';
import { compileOpening } from '../src/domain/course';
import { buildBook, cupScore, drawRounds, formatScore, ROUNDS, verdict } from '../src/domain/cup';
import { misstepCourse, orderMissteps, THEME_TEXT } from '../src/domain/misstep';
import { positionKey } from '../src/domain/pgn';
import { addRepair, answerRepair, repairKey } from '../src/domain/repair';
import { isSimulOver, pickBoards, simulMove, startSimul, walk } from '../src/domain/simul';
import { getState, recordCupRound, recordMistake, recordRepair, replaceState, sanitizeState, startCup } from '../src/domain/store';
import { search } from '../src/engine/search';

const courses = OPENINGS.map(compileOpening);
const lines = courses.flatMap((course) => course.lines);
const same = <T,>(items: readonly T[]) => [...items];

describe('simultan', () => {
  it('membagi papan ke pembukaan yang berbeda sebelum mengulang', () => {
    const boards = pickBoards(lines, 8, same);
    expect(new Set(boards.map((line) => line.id.split('/')[0])).size).toBe(8);
    const one = courses[0].lines;
    expect(pickBoards(one, 99, same)).toHaveLength(one.length);
    expect(pickBoards([], 5, same)).toEqual([]);
  });

  it('semua papan selesai kalau setiap langkahnya benar', () => {
    let state = startSimul(pickBoards(lines, 5, same));
    for (let guard = 0; !isSimulOver(state) && guard < 200; guard++) {
      const board = state.boards[state.active];
      expect(board.line.plies[board.ply].color).toBe(board.line.side);
      state = walk(simulMove(state, board.line.plies[board.ply]));
    }
    expect(state.boards.every((board) => board.status === 'won')).toBe(true);
  });

  it('satu langkah salah hanya menjatuhkan papannya sendiri, dan papan itu dilewati', () => {
    let state = startSimul(pickBoards(lines, 3, same));
    state = walk(simulMove(state, { from: 'a1', to: 'a8', san: 'Ra8' }));
    expect(state.boards.map((board) => board.status)).toEqual(['fallen', 'live', 'live']);
    expect(state.boards[0].slip).toBe('Ra8');
    const visited = [state.active];
    for (let turn = 0; turn < 3; turn++) {
      const board = state.boards[state.active];
      state = walk(simulMove(state, board.line.plies[board.ply]));
      visited.push(state.active);
    }
    expect(visited).toEqual([1, 2, 1, 2]);
  });
});

describe('perbaikan', () => {
  it('perlu dua jawaban benar berturut-turut', () => {
    const key = repairKey('italia/evans', 6);
    let repairs = addRepair({}, 'italia/evans', 6);
    repairs = answerRepair(repairs, key, true);
    expect(repairs[key].left).toBe(1);
    repairs = answerRepair(repairs, key, false);
    expect(repairs[key].left).toBe(2);
    repairs = answerRepair(answerRepair(repairs, key, true), key, true);
    expect(repairs).toEqual({});
    expect(answerRepair(repairs, key, true)).toBe(repairs);
  });
});

describe('turnamen', () => {
  it('mengundi lima babak dengan warna bergantian tanpa pembukaan berulang', () => {
    const rounds = drawRounds(courses, same);
    expect(rounds).toHaveLength(ROUNDS);
    const sides = rounds.map((round) => courses.find((course) => course.slug === round.slug)!.side);
    expect(sides).toEqual(['w', 'b', 'w', 'b', 'w']);
    expect(new Set(rounds.map((round) => round.slug)).size).toBe(ROUNDS);
  });

  it('tetap bisa diundi dari satu pembukaan saja', () => {
    expect(drawRounds([courses[0]], same).map((round) => round.slug)).toEqual(Array(ROUNDS).fill(courses[0].slug));
    expect(drawRounds([], same)).toEqual([]);
  });

  it('buku lawan hanya berisi langkah sah', () => {
    for (const course of courses) {
      const book = buildBook(course);
      for (const line of course.lines) {
        for (const ply of line.plies) {
          const known = book.get(positionKey(ply.fenBefore))!;
          expect(known.some((move) => move.san === ply.san)).toBe(true);
        }
      }
    }
  });

  it('menilai dari sudut pandang pemain', () => {
    expect([verdict(200, 'w'), verdict(200, 'b'), verdict(-119, 'w'), verdict(-120, 'b')]).toEqual([1, 0, 0.5, 1]);
    expect([0, 0.5, 1, 3.5].map(formatScore)).toEqual(['0', '½', '1', '3½']);
  });
});

describe('salah langkah', () => {
  it('setiap soal sah, unik, dan berasal dari varian yang ada', () => {
    const byId = new Map(lines.map((line) => [line.id, line]));
    const taught = new Set(lines.flatMap((line) => line.plies.map((ply) => positionKey(ply.fenAfter))));
    expect(new Set(MISSTEPS.map((item) => item.id)).size).toBe(MISSTEPS.length);
    for (const item of MISSTEPS) {
      const ply = byId.get(item.line)?.plies[Number(item.id.match(/#(\d+)-/)![1])];
      expect(ply?.fenBefore, item.id).toBe(item.fen);
      expect(THEME_TEXT[item.theme], item.id).toBeTruthy();
      expect(item.solution.length % 2, item.id).toBe(1);
      const chess = new Chess(item.fen);
      const course = courses.find((entry) => entry.slug === misstepCourse(item))!;
      expect(chess.turn(), item.id).not.toBe(course.side);
      for (const san of item.book) expect(chess.moves(), item.id).toContain(san);
      const slip = chess.move(item.slip);
      expect(item.book, item.id).not.toContain(slip.san);
      expect(taught.has(positionKey(chess.fen())), item.id).toBe(false);
      for (const lan of item.solution) expect(() => chess.move(lan), item.id).not.toThrow();
    }
  });

  it('setiap pembukaan bawaan punya soal', () => {
    for (const course of courses) expect(MISSTEPS.some((item) => misstepCourse(item) === course.slug), course.slug).toBe(true);
  });

  it('mendahulukan soal yang belum terpecahkan', () => {
    const [a, b, c] = MISSTEPS;
    expect(orderMissteps([a, b, c], [a.id], same)).toEqual([b, c, a]);
  });
});

describe('penyimpanan latihan', () => {
  it('mencatat perbaikan dan hasil turnamen', () => {
    replaceState(sanitizeState({ version: 1 })!);
    recordMistake('italia/evans', 6);
    recordRepair('italia/evans#6', true);
    recordRepair('italia/evans#6', true);
    expect(getState().repairs).toEqual({});
    startCup(drawRounds(courses, same));
    [1, 0.5, 0, 1].forEach((result, index) => recordCupRound(index, result as 0 | 0.5 | 1));
    expect(getState().cupBest).toBe(0);
    recordCupRound(4, 1);
    expect(cupScore(getState().cup)).toBe(3.5);
    expect(getState().cupBest).toBe(3.5);
  });

  it('memulihkan data latihan dan membuang yang rusak', () => {
    const state = sanitizeState({
      version: 1,
      simulBest: '7',
      cupBest: 99,
      solved: ['x', 3],
      repairs: { a: { lineId: 'italia/evans', ply: 4, left: 9 }, b: { lineId: 5 } },
      cup: [{ slug: 'italia', result: 1 }],
    })!;
    expect(state).toMatchObject({ simulBest: 7, cupBest: 5, solved: ['x'], cup: [] });
    expect(state.repairs).toEqual({ 'italia/evans#4': { lineId: 'italia/evans', ply: 4, left: 2 } });
    expect(sanitizeState({ version: 1, lines: {} })).toMatchObject({ repairs: {}, solved: [], cup: [] });
  });
});

describe('mesin turnamen', () => {
  it('memberi nilai dari sudut pandang Putih, siapa pun yang melangkah', () => {
    const extra = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
    expect(search(`${extra} w KQkq - 0 1`, { depth: 2 }).score).toBeGreaterThan(500);
    expect(search(`${extra} b KQkq - 0 1`, { depth: 2 }).score).toBeGreaterThan(500);
  });

  it('derau membuat lawan lemah memilih langkah lain, tetapi mat tetap diambil', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const picks = new Set(Array.from({ length: 12 }, () => search(start, { depth: 1, noise: 160 }).move));
    expect(picks.size).toBeGreaterThan(1);
    expect(search('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', { depth: 1, noise: 160 }).move).toBe('a1a8');
  });
});
