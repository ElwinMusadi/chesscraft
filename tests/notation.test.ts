import { Chess } from 'chess.js';
import { describe as group, expect, it } from 'vitest';
import { OPENINGS } from '../src/data';
import { compileOpening } from '../src/domain/course';
import {
  checkNotation,
  describe,
  EXTRA,
  gradeNotation,
  notationPool,
  pickNotation,
  sanitizeNotation,
  topicOf,
  TOPICS,
  type NotationItem,
} from '../src/domain/notation';

const pool = notationPool(OPENINGS.flatMap((opening) => compileOpening(opening).lines));
const all = [...pool.values()].flat();

/** Soal dari satu posisi dan satu langkah. */
function item(fen: string, san: string): NotationItem {
  const move = new Chess(fen).move(san);
  return { fen, san: move.san, from: move.from, to: move.to, topic: topicOf(move.san) };
}
const START = new Chess().fen();
const after = (...sans: string[]) => {
  const chess = new Chess();
  for (const san of sans) chess.move(san);
  return chess.fen();
};

group('kumpulan soal notasi', () => {
  it('posisi buatan sah dan notasinya baku', () => {
    for (const [fen, san] of EXTRA) expect(new Chess(fen).move(san).san, fen).toBe(san);
  });

  it('setiap aturan punya cukup soal dan contohnya masuk aturan itu', () => {
    for (const topic of TOPICS) {
      expect(pool.get(topic.id)!.length, topic.id).toBeGreaterThanOrEqual(7);
      expect(topicOf(topic.example)).toBe(topic.id);
    }
    expect(all.length).toBeGreaterThan(800);
  });

  it('semua soal: notasi bakunya diterima dan bisa diuraikan', () => {
    for (const entry of all) {
      expect(checkNotation(entry, entry.san)).toEqual({ right: true, message: '' });
      expect(describe(entry.san), entry.san).toMatch(/^[A-Z].*\.$/);
    }
  });

  it('semua soal: notasi langkah sah lain di posisi itu ditolak dengan alasan', () => {
    for (const entry of all.filter((_, index) => index % 9 === 0)) {
      for (const san of new Chess(entry.fen).moves()) {
        if (san === entry.san) continue;
        const verdict = checkNotation(entry, san);
        expect(verdict.right, `${entry.san} vs ${san}`).toBe(false);
        expect(verdict.message.length).toBeGreaterThan(10);
      }
    }
  });
});

group('memeriksa tulisan', () => {
  const says = (entry: NotationItem, typed: string) => checkNotation(entry, typed).message;

  it('menerima gaya tulis yang lazim', () => {
    expect(checkNotation(item(START, 'Nf3'), ' nf3 ').right).toBe(true);
    expect(checkNotation(item(START, 'e4'), 'e4!').right).toBe(true);
    const castle = item('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'O-O-O');
    expect(checkNotation(castle, '0-0-0').right).toBe(true);
    expect(says(castle, 'O-O')).toContain('rokade panjang');
  });

  it('menjelaskan huruf yang tertukar', () => {
    const knight = item(START, 'Nf3');
    expect(says(knight, 'Kf3')).toContain('K berarti raja');
    expect(says(knight, 'f3')).toContain('diawali N');
    expect(says(knight, 'Bf3')).toContain('B berarti gajah');
    const bishop = item(after('e4', 'e5'), 'Bc4');
    expect(says(bishop, 'Gc4')).toContain('Gajah ditulis B');
    expect(says(item(START, 'e4'), 'Pe4')).toContain('tidak memakai huruf');
  });

  it('menjelaskan tanda yang kurang atau berlebih', () => {
    const take = item(after('e4', 'd5'), 'exd5');
    expect(says(take, 'd5')).toContain('lajur asalnya, e');
    expect(says(take, 'ed5')).toContain('perlu x');
    expect(says(item(after('e4', 'e5'), 'Nf3'), 'Nxf3')).toContain('tanpa x');
    expect(says(item(after('e4', 'f5'), 'Qh5+'), 'Qh5')).toContain('kurang tanda +');
    const mate = item(after('f3', 'e5', 'g4'), 'Qh4#');
    expect(says(mate, 'Qh4+')).toContain('Ini mat');
    expect(says(item(START, 'e4'), 'e4+')).toContain('bukan skak');
  });

  it('menjelaskan pembeda, promosi, dan tujuan', () => {
    const both = item('6k1/5ppp/8/4p3/8/5N2/3N1PPP/6K1 w - - 0 1', 'Nc4');
    expect(says(both, 'Ndc4')).toContain('tidak perlu disebut');
    const pair = item('6k1/5ppp/8/8/8/8/5PPP/R4RK1 w - - 0 1', 'Rad1');
    expect(says(pair, 'Rd1')).toContain('Dua benteng bisa ke d1');
    expect(says(pair, 'Rfd1')).toContain('Asal bidaknya a1');
    const promote = item('8/4P1k1/8/8/8/8/6K1/8 w - - 0 1', 'e8=Q');
    expect(says(promote, 'e8')).toContain('bidak barunya');
    expect(says(promote, 'e8Q')).toContain('tanda =');
    expect(says(promote, 'e8=R')).toContain('menjadi menteri');
    expect(says(item(START, 'e4'), 'e5')).toContain('Tujuannya e4');
  });

  it('menguraikan arti notasi', () => {
    expect(describe('Nbxd7+')).toBe('Kuda dari lajur b mengambil di d7, skak.');
    expect(describe('exd8=Q#')).toBe('Pion dari lajur e mengambil di d8, menjadi menteri, mat.');
    expect(describe('R1e2')).toBe('Benteng dari baris 1 ke e2.');
  });
});

group('pilihan soal notasi', () => {
  it('aturan lemah lebih sering dan tidak tiga kali berturut-turut', () => {
    let seed = 9;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const skills = Object.fromEntries(TOPICS.map((topic) => [`read:${topic.id}`, topic.id === 'pembeda' ? 0 : 5]));
    const recent: NotationItem[] = [];
    for (let i = 0; i < 600; i++) recent.push(pickNotation(pool, skills, 'read', recent, random));
    for (let i = 2; i < recent.length; i++) {
      expect(recent[i].topic === recent[i - 1].topic && recent[i].topic === recent[i - 2].topic).toBe(false);
    }
    const count = (id: string) => recent.filter((entry) => entry.topic === id).length;
    expect(count('pembeda')).toBeGreaterThan(2 * count('pion'));
  });

  it('dengan bantuan, nilainya berhenti sebelum dikuasai dan tidak menurunkan yang sudah tinggi', () => {
    let value: number | undefined;
    for (let count = 0; count < 9; count++) value = gradeNotation(value, true, true);
    expect(value).toBe(3);
    expect(gradeNotation(5, true, true)).toBe(5);
    expect(gradeNotation(3, true)).toBe(4);
    expect(gradeNotation(5, false, true)).toBe(3);
    expect(sanitizeNotation({ 'hear:rokade': 4, 'hear:lain': 4, letters: 2 })).toEqual({ 'hear:rokade': 4, letters: 2 });
  });

  it('nilai naik satu dan turun dua', () => {
    expect([gradeNotation(undefined, true), gradeNotation(5, true), gradeNotation(4, false), gradeNotation(1, false)]).toEqual([1, 5, 2, 0]);
    expect(sanitizeNotation({ 'read:pion': 3, 'read:apa': 3, letters: 2, 'write:skak': 44 })).toEqual({ 'read:pion': 3, letters: 2 });
  });
});
