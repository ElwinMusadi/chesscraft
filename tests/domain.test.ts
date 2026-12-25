import { describe, expect, it } from 'vitest';
import { OPENINGS } from '../src/data';
import { blitzPool, shuffle } from '../src/domain/blitz';
import { compileOpening, compileTree, findConflicts, sharedPrefix } from '../src/domain/course';
import { normalizeTree, parsePgn, PgnError, treeToPaths, treeToPgn } from '../src/domain/pgn';
import { addDays, dayKey, EMPTY_PROGRESS, finishSheet, INTERVALS, isDue, streak } from '../src/domain/schedule';
import { sanitizeState } from '../src/domain/store';
import { expectedPly, isClean, isDone, isUserTurn, startTrainer, trainerReducer, type TrainerState } from '../src/domain/trainer';
import { addMove, mergeTrees, nodeAt, removeMove, setComment } from '../src/domain/tree';
import type { Line, Sheet } from '../src/domain/types';
import { findBestMove } from '../src/engine/search';

const sans = (text: string) => treeToPaths(normalizeTree(parsePgn(text))).map((path) => path.map((node) => node.san).join(' '));
const course = compileOpening(OPENINGS[0]);
const line = course.lines[0];

function playThrough(target: Line, sheet: Sheet, wrongAt: number[] = []): TrainerState {
  let state = startTrainer(target, sheet);
  while (!isDone(state)) {
    if (!isUserTurn(state)) state = trainerReducer(state, { type: 'opponent' });
    else {
      const ply = expectedPly(state)!;
      if (wrongAt.includes(state.ply)) {
        state = trainerReducer(state, { type: 'attempt', from: ply.from, to: 'a1' });
        wrongAt = wrongAt.filter((index) => index !== state.ply);
      }
      state = trainerReducer(state, { type: 'attempt', from: ply.from, to: ply.to, promotion: ply.promotion });
    }
  }
  return state;
}

describe('PGN', () => {
  it('membaca variasi, komentar, header, NAG, dan rokade dengan angka nol', () => {
    const text = `[Event "Uji"]\n\n1. e4 {pusat} e5 $1 (1... c5 2. Nf3 (2. c3) 2... d6) 2. Nf3! Nc6 3. Bc4 Bc5 4. 0-0 Nf6 1-0`;
    expect(sans(text)).toEqual(['e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6', 'e4 c5 Nf3 d6', 'e4 c5 c3']);
    expect(normalizeTree(parsePgn(text)).children[0].comment).toBe('pusat');
  });

  it('bolak-balik tanpa kehilangan cabang maupun komentar', () => {
    const tree = normalizeTree(parsePgn('1. d4 d5 (1... Nf6 {Hindia} 2. c4 g6 (2... e6)) 2. c4 {tekan} e6 (2... c6) 3. Nc3'));
    const again = normalizeTree(parsePgn(treeToPgn(tree, { Event: 'x' })));
    expect(again).toEqual(tree);
  });

  it('menolak langkah tak sah dan kurung yang rusak dengan pesan jelas', () => {
    expect(() => normalizeTree(parsePgn('1. e4 e5 2. Ke3'))).toThrow(/2\. Ke3 tidak sah/);
    expect(() => parsePgn('1. e4 (1. d4')).toThrow(PgnError);
    expect(() => parsePgn('1. e4) e5')).toThrow(PgnError);
  });
});

describe('pelatih', () => {
  it('menyelesaikan setiap varian bawaan tanpa cela', () => {
    for (const opening of OPENINGS) {
      for (const item of compileOpening(opening).lines) expect(isClean(playThrough(item, 'pink')), item.id).toBe(true);
    }
  });

  it('mencatat kesalahan, membuka jawaban, dan tidak maju', () => {
    let state = startTrainer(line, 'pink');
    state = trainerReducer(state, { type: 'attempt', from: 'd2', to: 'd4', san: 'd4' });
    expect(state).toMatchObject({ ply: 0, mistakes: 1, reveal: 2, missed: [0], lastWrong: 'd4' });
    expect(isClean(playThrough(line, 'pink', [4]))).toBe(false);
  });

  it('petunjuk bertahap hanya ada di lembar kuning', () => {
    let state = startTrainer(line, 'yellow');
    state = trainerReducer(state, { type: 'hint' });
    expect(state.reveal).toBe(1);
    state = trainerReducer(state, { type: 'hint' });
    expect(state).toMatchObject({ reveal: 2, hints: 2 });
    expect(trainerReducer(startTrainer(line, 'pink'), { type: 'hint' }).hints).toBe(0);
  });

  it('mengabaikan langkah pemain saat giliran lawan, dan sebaliknya', () => {
    const start = startTrainer(line, 'white');
    expect(trainerReducer(start, { type: 'opponent' })).toBe(start);
    const after = trainerReducer(start, { type: 'attempt', from: 'e2', to: 'e4' });
    expect(trainerReducer(after, { type: 'attempt', from: 'e7', to: 'e5' })).toBe(after);
  });
});

describe('jadwal', () => {
  const today = '2026-12-31';

  it('naik dari putih ke merah muda, lalu jatuh tempo besok', () => {
    let progress = finishSheet(EMPTY_PROGRESS, 'white', false, today);
    progress = finishSheet(progress, 'yellow', false, today);
    expect(finishSheet(progress, 'pink', false, today).copies).toBe(2);
    progress = finishSheet(progress, 'pink', true, today);
    expect(progress).toMatchObject({ copies: 3, due: '2027-01-01' });
    expect(isDue(progress, today)).toBe(false);
    expect(isDue(progress, '2027-01-01')).toBe(true);
  });

  it('melebarkan jarak setelah ulasan bersih dan mengulang dari awal setelah gagal', () => {
    let progress = { ...EMPTY_PROGRESS, copies: 3 as const, due: today } as Parameters<typeof finishSheet>[0];
    let day = today;
    for (const interval of INTERVALS.slice(1)) {
      progress = finishSheet(progress, 'review', true, day);
      expect(progress.due).toBe(addDays(day, interval));
      day = progress.due!;
    }
    progress = finishSheet(progress, 'review', false, day);
    expect(progress).toMatchObject({ step: 0, due: day, copies: 3 });
  });

  it('latihan tambahan sebelum jatuh tempo tidak menggeser jadwal', () => {
    const progress = { copies: 3 as const, step: 2, due: '2027-01-07', runs: 5, cleanRuns: 5 };
    expect(finishSheet(progress, 'review', true, today)).toMatchObject({ step: 2, due: '2027-01-07' });
    expect(finishSheet(progress, 'review', false, today)).toMatchObject({ step: 2, due: '2027-01-07' });
  });

  it('menghitung hari beruntun, termasuk melewati pergantian bulan', () => {
    expect(streak({ '2026-12-31': 1, '2026-12-30': 2, '2026-12-28': 1 }, today)).toBe(2);
    expect(streak({ '2026-12-31': 1 }, '2027-01-01')).toBe(1);
    expect(streak({ '2026-12-30': 1 }, '2027-01-01')).toBe(0);
    expect(dayKey(new Date(2027, 0, 1, 0, 5))).toBe('2027-01-01');
  });
});

describe('kursus buatan sendiri', () => {
  const tree = normalizeTree(parsePgn('1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6'));

  it('memotong balasan lawan di ujung dan memberi id yang stabil', () => {
    const compiled = compileTree('b', 'Uji', 'w', tree);
    expect(compiled.lines.map((item) => item.plies.map((ply) => ply.san).join(' '))).toEqual(['e4 e5 Nf3', 'e4 c5 Nf3']);
    const more = compileTree('b', 'Uji', 'w', addMove(tree, [], 'd4'));
    expect(more.lines.slice(0, 2).map((item) => item.id)).toEqual(compiled.lines.map((item) => item.id));
  });

  it('menemukan dua jawaban untuk satu posisi', () => {
    expect(findConflicts(compileTree('b', 'Uji', 'w', addMove(tree, [], 'd4')))[0].moves).toEqual(['e4', 'd4']);
    expect(findConflicts(compileTree('b', 'Uji', 'w', tree))).toEqual([]);
  });

  it('mengubah pohon tanpa menyentuh aslinya', () => {
    const noted = setComment(tree, ['e4', 'c5'], 'Sisilia');
    expect(nodeAt(noted, ['e4', 'c5'])?.comment).toBe('Sisilia');
    expect(nodeAt(tree, ['e4', 'c5'])?.comment).toBeUndefined();
    expect(nodeAt(removeMove(tree, ['e4', 'c5']), ['e4', 'c5'])).toBeNull();
    expect(treeToPaths(mergeTrees(tree, normalizeTree(parsePgn('1. e4 e6'))))).toHaveLength(3);
  });

  it('melewati awalan yang sama tetapi menyisakan langkah pemain', () => {
    const [a, b] = compileTree('b', 'Uji', 'w', tree).lines;
    expect(sharedPrefix(b, [a])).toBe(1);
    expect(sharedPrefix(a, [{ ...a, id: 'kembar' }])).toBe(2);
    expect(sharedPrefix(a, [a])).toBe(0);
  });
});

describe('blitz', () => {
  it('menggabungkan jawaban untuk posisi yang sama', () => {
    const all = OPENINGS.flatMap((opening) => compileOpening(opening).lines);
    const pool = blitzPool(all);
    expect(new Set(pool.map((item) => item.fen.split(' ').slice(0, 4).join(' '))).size).toBe(pool.length);
    expect(pool.find((item) => item.fen.startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w'))?.answers).toEqual(
      new Set(['g1f3', 'b1c3']),
    );
    expect(shuffle(pool)).toHaveLength(pool.length);
  });
});

describe('data tersimpan', () => {
  it('membuang isi yang rusak dan menolak format asing', () => {
    expect(sanitizeState(null)).toBeNull();
    expect(sanitizeState({ version: 9 })).toBeNull();
    const state = sanitizeState({
      version: 1,
      lines: { a: { copies: 3, step: 99, due: 'besok', runs: -4 }, b: { copies: 7 }, c: 'x' },
      days: { '2026-12-25': 2, salah: 3 },
      custom: [{ slug: 'k', name: 'K', side: 'w', tree: { children: [{ san: 'e4' }] } }],
    });
    expect(state).toMatchObject({ lines: { a: { copies: 3, step: 5, due: null, runs: 0 } }, days: { '2026-12-25': 2 }, custom: [] });
    expect(Object.keys(state!.lines)).toEqual(['a']);
  });
});

describe('lawan komputer', () => {
  it('menemukan mat dan mengambil bidak yang menggantung', () => {
    expect(findBestMove('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 600)).toBe('a1a8');
    expect(findBestMove('rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3', 600)).toBe('f3g5');
    expect(findBestMove('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 100)).toBeNull();
  });
});
