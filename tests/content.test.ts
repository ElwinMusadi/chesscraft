import { describe, expect, it } from 'vitest';
import { OPENINGS } from '../src/data';
import { compileOpening, findConflicts } from '../src/domain/course';
import { buildPlies, parsePgn, treeToPaths } from '../src/domain/pgn';

describe('materi pembukaan', () => {
  it('punya slug unik', () => {
    expect(new Set(OPENINGS.map((opening) => opening.slug)).size).toBe(OPENINGS.length);
  });

  for (const opening of OPENINGS) {
    describe(opening.name, () => {
      it('hanya berisi langkah sah dan berakhir di langkah pemain', () => {
        const course = compileOpening(opening);
        for (const line of course.lines) {
          expect(line.plies.length, line.id).toBeGreaterThanOrEqual(12);
          expect(line.plies.at(-1)!.color, line.id).toBe(opening.side);
        }
      });

      it('punya satu jawaban untuk setiap posisi', () => {
        const conflicts = findConflicts(compileOpening(opening)).map((c) => `${c.fen} -> ${c.moves.join(' / ')}`);
        expect(conflicts).toEqual([]);
      });

      it('tidak mengulang varian dan menjelaskan minimal tiga langkah', () => {
        const course = compileOpening(opening);
        const moves = course.lines.map((line) => line.plies.map((ply) => ply.san).join(' '));
        expect(new Set(moves).size).toBe(moves.length);
        expect(new Set(course.lines.map((line) => line.id)).size).toBe(course.lines.length);
        for (const line of course.lines) {
          expect(line.plies.filter((ply) => ply.comment).length, line.id).toBeGreaterThanOrEqual(3);
        }
      });

      it('posisi khasnya muncul di salah satu varian', () => {
        const signature = buildPlies(treeToPaths(parsePgn(opening.signature))[0]);
        const fen = signature.at(-1)!.fenAfter;
        const course = compileOpening(opening);
        expect(course.lines.some((line) => line.plies.some((ply) => ply.fenAfter === fen))).toBe(true);
      });
    });
  }
});
