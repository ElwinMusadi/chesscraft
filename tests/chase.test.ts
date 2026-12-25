import { Chess, type Square } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { OPENINGS } from '../src/data';
import { buildMove, chaseTargets, memoryOf, moveSupply } from '../src/domain/chase';
import { SQUARES, type Skills } from '../src/domain/coords';
import { compileOpening } from '../src/domain/course';
import { notationPool, turnOf, type NotationItem, type NotationSkills } from '../src/domain/notation';
import { moveWords } from '../src/domain/spoken';

const pool = notationPool(OPENINGS.flatMap((opening) => compileOpening(opening).lines));
const books = new Set([...pool.values()].flat());

function seeded(seed: number) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}
const fill = (value: number, squares: readonly string[] = SQUARES, sides = ['w', 'b']): Skills =>
  Object.fromEntries(sides.flatMap((side) => squares.flatMap((name) => [[`find:${side}:${name}`, value], [`name:${side}:${name}`, value]])));
const keyOf = (item: NotationItem) => `${turnOf(item.fen)}:${item.to}`;

/** Satu sesi, dengan jawaban yang meleset di nomor-nomor tertentu. */
function session(squares: Skills, seed: number, total = 15, wrong: number[] = [], notation: NotationSkills = {}) {
  const supply = moveSupply(pool, () => ({ squares, notation }), seeded(seed));
  return Array.from({ length: total }, (_, index) => {
    const item = supply.next();
    if (wrong.includes(index)) supply.missed(item);
    return item;
  });
}

describe('petak yang dikejar', () => {
  it('nilainya yang terlemah dari mencari, menyebut, dan mendengar', () => {
    const target = { side: 'w' as const, square: 'g4' };
    expect(memoryOf({ 'find:w:g4': 5, 'name:w:g4': 4, 'hear:w:g4': 1, 'color:g4': 0, 'find:b:g4': 0 }, target)).toBe(1);
    expect(memoryOf({ 'find:b:g4': 0 }, target)).toBeUndefined();
  });

  it('yang pernah dilatih didahulukan, dari yang terlemah', () => {
    const weak = { ...fill(3, SQUARES.slice(0, 20)), 'find:b:g7': 0, 'find:w:h6': 1, 'find:w:a1': 5, 'name:w:a1': 5 };
    const targets = chaseTargets(weak);
    expect(targets.slice(0, 2)).toEqual([{ side: 'b', square: 'g7' }, { side: 'w', square: 'h6' }]);
    expect(targets.every((target) => (memoryOf(weak, target) ?? 9) < 4)).toBe(true);
    expect(targets).not.toContainEqual({ side: 'w', square: 'a1' });
  });

  it('kalau sedikit, dilengkapi petak baru dari pusat, dan kosong kalau semua hafal', () => {
    const first = chaseTargets({});
    expect(first).toHaveLength(8);
    expect(first.every(({ side, square }) => side === 'w' && /[c-f][3-6]/.test(square))).toBe(true);
    const some = chaseTargets({ 'find:w:h8': 2, 'find:w:c3': 5 });
    expect(some[0]).toEqual({ side: 'w', square: 'h8' });
    expect(some).toHaveLength(8);
    expect(some).not.toContainEqual({ side: 'w', square: 'c3' });
    expect(new Set(some.map(({ side, square }) => side + square)).size).toBe(8);
    expect(chaseTargets(fill(5))).toEqual([]);
  });
});

describe('posisi buatan', () => {
  it('ada untuk setiap petak dari dua sisi, sah, dan bidaknya tidak langsung bisa diambil', () => {
    const random = seeded(11);
    for (const side of ['w', 'b'] as const) {
      for (const square of SQUARES) {
        for (let count = 0; count < 3; count++) {
          const item = buildMove({ side, square }, random)!;
          expect(item, side + square).not.toBeNull();
          expect([turnOf(item.fen), item.to]).toEqual([side, square]);
          const chess = new Chess(item.fen);
          expect(chess.inCheck(), item.fen).toBe(false);
          // Kalimat tanpa petak asal harus menunjuk tepat satu langkah.
          const same = chess.moves({ verbose: true }).filter((move) => moveWords(move, false) === moveWords(item, false));
          expect(same.map(({ san }) => san), item.fen).toEqual([item.san]);
          chess.move(item.san);
          expect(chess.isAttacked(square as Square, side === 'w' ? 'b' : 'w'), item.fen).toBe(false);
          expect(chess.isStalemate(), item.fen).toBe(false);
        }
      }
    }
  });
});

describe('pemasok Dengar langkah', () => {
  const weak = ['g8', 'h7', 'a6', 'b1', 'h5', 'e3', 'c2', 'f7', 'd8', 'a3'];
  const skills = { ...fill(5), ...fill(1, weak, ['w']) };

  it('dua dari tiga soal menuju petak lemah, sisanya menurut aturan', () => {
    let hits = 0;
    let rules = 0;
    for (let seed = 1; seed <= 40; seed++) {
      session(skills, seed).forEach((item, index) => {
        if (index % 3 === 2) rules += Number(books.has(item));
        else {
          expect(keyOf(item).startsWith('w:') && weak.includes(item.to), keyOf(item)).toBe(true);
          hits++;
        }
      });
    }
    expect(hits).toBe(400);
    expect(rules).toBe(200);
  });

  it('petak yang sama tidak keluar berdekatan, dan soalnya tidak berulang', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const asked = session(skills, seed);
      expect(new Set(asked.map((item) => `${item.fen} ${item.san}`)).size).toBe(15);
      const chased = asked.filter((_, index) => index % 3 !== 2).map(keyOf);
      for (let index = 1; index < chased.length; index++) expect(chased[index]).not.toBe(chased[index - 1]);
    }
  });

  it('langkah pembukaan dipakai kalau ada cukup banyak', () => {
    const centre = { ...fill(5), ...fill(1, ['e4', 'd4', 'c3', 'f3'], ['w']) };
    const asked = Array.from({ length: 20 }, (_, seed) => session(centre, seed + 1)).flat();
    expect(asked.filter((item) => books.has(item)).length / asked.length).toBeGreaterThan(0.6);
  });

  it('petak yang meleset kembali tiga soal kemudian dengan langkah lain', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const asked = session(skills, seed, 15, [1, 2]);
      expect(keyOf(asked[5])).toBe(keyOf(asked[1]));
      expect(asked[5]).not.toEqual(asked[1]);
      if (asked[2].topic !== 'rokade') expect(keyOf(asked[6])).toBe(keyOf(asked[2]));
    }
  });

  it('kalau semua petak hafal, semua soal mengikuti aturan', () => {
    for (let seed = 1; seed <= 10; seed++) expect(session(fill(5), seed).every((item) => books.has(item))).toBe(true);
  });
});
