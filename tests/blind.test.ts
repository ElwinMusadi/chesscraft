import { Chess, type Square } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { OPENINGS } from '../src/data';
import {
  checkpoints,
  EMPTY_BLIND,
  explainJump,
  jumpSession,
  makeAsk,
  moveNumber,
  nextBlindSheet,
  optionName,
  pickLine,
  plyLabel,
  reaches,
  sanitizeBlind,
  track,
  type Ask,
} from '../src/domain/blind';
import { isDark, SQUARES } from '../src/domain/coords';
import { compileOpening } from '../src/domain/course';
import { buildPlies } from '../src/domain/pgn';
import { getState, recordBlindJump, recordBlindLine, replaceState, sanitizeState } from '../src/domain/store';

const lines = OPENINGS.flatMap((opening) => compileOpening(opening).lines);
const plies = (text: string) => buildPlies(text.split(' ').map((san) => ({ san })));

function seeded(seed: number) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}

describe('satu bidak', () => {
  it('jangkauan bidak sama dengan chess.js di papan kosong', () => {
    for (const piece of ['n', 'b', 'q'] as const) {
      for (const from of SQUARES) {
        const chess = new Chess('8/8/8/8/8/8/8/8 w - - 0 1', { skipValidation: true });
        chess.put({ type: piece, color: 'w' }, from as Square);
        for (const to of SQUARES) {
          expect(reaches(piece, from, to), `${piece} ${from} ${to}`).toBe(from !== to && chess.attackers(to as Square, 'w').length > 0);
        }
      }
    }
  });

  it('satu sesi seimbang, dan penjelasannya sejalan dengan jawabannya', () => {
    const random = seeded(4);
    for (let round = 0; round < 40; round++) {
      const session = jumpSession(random);
      expect(session).toHaveLength(20);
      expect(session.filter(({ can }) => can)).toHaveLength(10);
      expect(new Set(session.map(({ piece }) => piece)).size).toBe(3);
      for (const jump of session) {
        expect(reaches(jump.piece, jump.from, jump.to)).toBe(jump.can);
        const text = explainJump(jump);
        expect(/itu langkah kuda|satu diagonal|Sama-sama di/.test(text), text).toBe(jump.can);
        if (text.includes('berganti warna') && jump.piece === 'n') expect(isDark(jump.from)).toBe(isDark(jump.to));
        if (text.includes('berganti warna') && jump.piece === 'b') expect(isDark(jump.from)).not.toBe(isDark(jump.to));
      }
    }
    expect(explainJump({ piece: 'b', from: 'c1', to: 'h6', can: true })).toBe('5 lajur ke kanan dan 5 baris ke atas, sama banyak. Itu satu diagonal.');
    expect(explainJump({ piece: 'n', from: 'f3', to: 'd3', can: false })).toContain('sama-sama terang');
  });
});

describe('melacak bidak', () => {
  it('di setiap langkah semua varian, letaknya sama dengan posisi sebenarnya', () => {
    for (const line of lines) {
      for (let count = 0; count <= line.plies.length; count++) {
        const chess = new Chess(count ? line.plies[count - 1].fenAfter : undefined);
        const real = SQUARES.flatMap((square) => {
          const piece = chess.get(square as Square);
          return piece ? [`${piece.color}${piece.type}${square}`] : [];
        });
        const mine = track(line.plies, count).filter((piece) => piece.at).map((piece) => `${piece.color}${piece.kind}${piece.at}`);
        expect(mine.sort(), `${line.id} ${count}`).toEqual(real.sort());
      }
    }
  });

  it('mengikuti rokade, en passant, dan promosi', () => {
    const castle = track(plies('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O'), 7);
    expect(castle.find((piece) => piece.home === 'h1')?.at).toBe('f1');
    const passant = track(plies('e4 a6 e5 d5 exd6'), 5);
    expect(passant.find((piece) => piece.home === 'd7')).toMatchObject({ at: null, takenAt: 4 });
    const promoted = track(plies('a4 b5 axb5 a6 bxa6 Bb7 a7 Bxe4 axb8=Q'.replace('Bxe4', 'Bxg2')), 9);
    expect(promoted.find((piece) => piece.home === 'a2')).toMatchObject({ at: 'b8', kind: 'q' });
  });
});

describe('soal catur buta', () => {
  it('titik berhenti mulai langkah keempat dan menutup varian', () => {
    expect(checkpoints(13)).toEqual([4, 7, 10, 13]);
    expect(checkpoints(15)).toEqual([4, 7, 10, 13, 15]);
    expect(checkpoints(17)).toEqual([4, 7, 10, 13, 16]);
    expect(checkpoints(3)).toEqual([]);
  });

  it('semua soal di semua varian punya jawaban yang benar menurut papan', () => {
    const random = seeded(11);
    const kinds: Record<string, number> = {};
    const answers: Record<string, number> = {};
    for (const line of lines) {
      const asked = new Set<string>();
      checkpoints(line.plies.length).forEach((count, turn) => {
        const ask: Ask = makeAsk(line.plies, count, turn, asked, random);
        const id = `${line.id} ${count} ${ask.text}`;
        expect(asked.has(ask.key), id).toBe(false);
        asked.add(ask.key);
        kinds[ask.kind] = (kinds[ask.kind] ?? 0) + 1;
        const last = line.plies[count - 1];
        const chess = new Chess(last.fenAfter);
        if (ask.kind === 'where') {
          const home = ask.text.match(/dari (..)/)?.[1];
          const piece = track(line.plies, count).find((item) =>
            home ? item.home === home : ask.text.includes(item.kind === 'k' ? 'raja' : 'menteri') && 'kq'.includes(item.kind) && ask.text.includes(item.color === 'w' ? 'Putih' : 'Hitam'),
          )!;
          expect(ask.answer, id).toBe(piece.at ?? 'taken');
          expect(ask.answer, id).not.toBe(last.to);
          if (ask.answer === 'taken') answers.taken = (answers.taken ?? 0) + 1;
          expect(ask.path.at(-1)?.to ?? ask.answer, id).toBe(piece.at ? ask.answer : (piece.path.at(-1)?.to ?? 'taken'));
        } else if (ask.kind === 'what') {
          const real = chess.get(ask.square as Square);
          expect(ask.answer, id).toBe(real ? `${real.color}${real.type}` : 'empty');
          expect(ask.options, id).toContain(ask.answer);
          expect(new Set(ask.options).size, id).toBe(4);
          for (const option of ask.options!) expect(optionName(option)).toMatch(/^(Kosong|[A-Z][a-z]+ (Putih|Hitam))$/);
          if (!real) {
            answers.empty = (answers.empty ?? 0) + 1;
            // Langkah yang disebut memang yang mengosongkan petak itu.
            const label = ask.explain.match(/^Kosong sejak (.*)\.$/)![1];
            const at = line.plies.findIndex((ply) => plyLabel(ply) === label);
            expect(new Chess(line.plies[at].fenBefore).get(ask.square as Square), id).toBeTruthy();
            expect(new Chess(line.plies[at].fenAfter).get(ask.square as Square), id).toBeFalsy();
          }
        } else {
          const takes = chess.moves({ verbose: true }).filter((move) => move.captured && move.to === ask.square);
          expect(ask.answer, id).toBe(takes.length ? 'yes' : 'no');
          for (const move of takes) expect(ask.explain, id).toContain(move.san);
          answers[ask.answer] = (answers[ask.answer] ?? 0) + 1;
        }
      });
    }
    expect(kinds.where).toBeGreaterThan(kinds.what);
    expect(kinds.what).toBeGreaterThan(kinds.take);
    // Setiap jenis jawaban harus sering muncul, supaya tidak bisa ditebak.
    for (const answer of ['taken', 'empty', 'yes', 'no']) expect(answers[answer], answer).toBeGreaterThan(15);
  });

  it('riwayat bidak menyebut langkahnya', () => {
    const moves = plies('e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6');
    const texts = new Set<string>();
    const random = seeded(2);
    for (let n = 0; n < 200; n++) texts.add(makeAsk(moves, 8, 0, new Set(), random).explain);
    expect(texts).toContain('Kuda Putih dari g1 bergerak lewat 2. Nf3, lalu 4. Nxd4.');
    expect(texts).toContain('Pion Putih dari d2 bergerak lewat 3. d4, lalu diambil lewat 3... exd4.');
  });
});

describe('jenjang catur buta', () => {
  it('lembar putih memakai varian pendek dan tidak mengulang yang baru', () => {
    const random = seeded(5);
    const recent: string[] = [];
    for (let n = 0; n < 30; n++) {
      const line = pickLine(lines, 'white', recent, random);
      expect(line.plies.length).toBeLessThanOrEqual(17);
      expect(recent).not.toContain(line.id);
      recent.push(line.id);
    }
  });

  it('naik lembar setelah dua varian bersih', () => {
    expect(nextBlindSheet(EMPTY_BLIND)).toBe('white');
    expect(nextBlindSheet({ ...EMPTY_BLIND, clean: { white: 2, yellow: 1, pink: 0 } })).toBe('yellow');
    expect(nextBlindSheet({ ...EMPTY_BLIND, clean: { white: 2, yellow: 2, pink: 9 } })).toBe('pink');
    expect([1, 2, 13].map(moveNumber)).toEqual([1, 1, 7]);
  });

  it('data rusak diterima tanpa galat', () => {
    expect(sanitizeBlind(undefined)).toEqual(EMPTY_BLIND);
    expect(sanitizeBlind({ jump: 99, reach: { white: -3, pink: 'x', yellow: 10 }, clean: null })).toEqual({
      jump: 20,
      reach: { white: 0, yellow: 10, pink: 0 },
      clean: EMPTY_BLIND.clean,
    });
  });
});

describe('menyimpan catur buta', () => {
  it('rekor tidak pernah turun, dan varian bersih dihitung per lembar', () => {
    replaceState(sanitizeState({ version: 1 })!);
    recordBlindJump(14);
    recordBlindJump(9);
    recordBlindLine('white', 13, true);
    recordBlindLine('white', 4, false);
    recordBlindLine('pink', 7, false);
    expect(getState().blind).toEqual({
      jump: 14,
      reach: { white: 13, yellow: 0, pink: 7 },
      clean: { white: 1, yellow: 0, pink: 0 },
    });
    // Data cadangan yang diimpor kembali harus sama persis.
    expect(sanitizeState(JSON.parse(JSON.stringify(getState())))!.blind).toEqual(getState().blind);
    replaceState(sanitizeState({ version: 1 })!);
  });
});
