import { beforeEach, describe, expect, it } from 'vitest';
import { OPENINGS } from '../src/data';
import { compileOpening } from '../src/domain/course';
import { dictationMarks, pickDictation } from '../src/domain/dictation';
import { TOPICS } from '../src/domain/notation';
import { plyWords } from '../src/domain/spoken';
import { deleteCustom, getState, recordDictation, replaceState, sanitizeState } from '../src/domain/store';
import type { Line } from '../src/domain/types';

const lines = OPENINGS.flatMap((opening) => compileOpening(opening).lines);
const seeded = (seed: number) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const plies = (...sans: string[]) => sans.map((san) => ({ san }));

describe('kalimat dikte', () => {
  it('warnanya selalu disebut, petak asalnya kalau diminta', () => {
    const knight = { san: 'Nc3', from: 'b1', color: 'w' as const };
    expect(plyWords(knight)).toBe('Putih, kuda ke c3.');
    expect(plyWords(knight, true)).toBe('Putih, kuda b1 ke c3.');
    expect(plyWords({ san: 'exd5', from: 'e6', color: 'b' }, true)).toBe('Hitam, pion e6 mengambil di d5.');
    expect(plyWords({ san: 'O-O', from: 'e8', color: 'b' }, true)).toBe('Hitam, rokade pendek.');
  });
});

describe('nilai satu dikte', () => {
  it('satu nilai per aturan, salah kalau ada satu yang meleset', () => {
    const marks = dictationMarks(plies('e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O'), [2, 7]);
    expect(Object.fromEntries(marks)).toEqual({ pion: true, bidak: false, ambil: true, 'pion-ambil': false, rokade: true });
  });

  it('langkah meleset yang datang lebih dulu tidak ditutup oleh yang benar sesudahnya', () => {
    expect(dictationMarks(plies('e4', 'e5', 'd4'), [0]).get('pion')).toBe(false);
    expect(dictationMarks(plies('e4', 'e5', 'd4'), [2]).get('pion')).toBe(false);
  });
});

describe('pilihan varian', () => {
  const pick = (pool: readonly Line[], done: string[], recent: string[], seed: number) => pickDictation(pool, done, recent, seeded(seed));

  it('awalnya dari sepertiga yang terpendek', () => {
    const longest = [...lines].sort((a, b) => a.plies.length - b.plies.length)[Math.ceil(lines.length / 3) - 1].plies.length;
    const chosen = Array.from({ length: 200 }, (_, seed) => pick(lines, [], [], seed + 1));
    expect(chosen.every((line) => line.plies.length <= longest)).toBe(true);
    expect(new Set(chosen.map((line) => line.id)).size).toBeGreaterThan(25);
  });

  it('semua varian mendapat giliran sebelum ada yang terulang', () => {
    const done: string[] = [];
    for (let round = 0; round < lines.length; round++) done.push(pick(lines, done, done.slice(-20), round + 1).id);
    expect(new Set(done).size).toBe(lines.length);
  });

  it('kalau semuanya sudah bersih atau baru saja keluar, tetap ada pilihan dan bukan yang barusan', () => {
    const few = lines.slice(0, 3);
    const ids = few.map((line) => line.id);
    for (let seed = 1; seed <= 50; seed++) {
      expect(pick(few, ids, ids, seed).id).not.toBe(ids[2]);
      expect(pick(few, [], ids, seed).id).not.toBe(ids[2]);
    }
    expect(pick(few.slice(0, 1), [], [ids[0]], 1).id).toBe(ids[0]);
  });
});

describe('catatan dikte', () => {
  beforeEach(() => replaceState(sanitizeState({ version: 1 })!));
  const line = lines[0];

  it('satu varian tidak langsung membuat sebuah aturan dikuasai', () => {
    recordDictation(line.id, dictationMarks(line.plies, []));
    const hear = TOPICS.map((topic) => getState().notation[`hear:${topic.id}`] ?? 0);
    expect(Math.max(...hear)).toBe(1);
    expect(getState().notation).not.toHaveProperty('read:pion');
    expect(Object.values(getState().days)).toEqual([1]);
  });

  it('dengan petak asal, nilainya berhenti sebelum dikuasai', () => {
    for (let round = 0; round < 6; round++) recordDictation(line.id, dictationMarks(line.plies, []), true);
    expect(getState().notation['hear:pion']).toBe(3);
    recordDictation(line.id, dictationMarks(line.plies, []));
    expect(getState().notation['hear:pion']).toBe(4);
  });

  it('hanya yang tanpa salah yang dicatat, dan cukup sekali', () => {
    recordDictation(line.id, dictationMarks(line.plies, [3]));
    expect(getState().dictated).toEqual([]);
    recordDictation(line.id, dictationMarks(line.plies, []));
    recordDictation(line.id, dictationMarks(line.plies, []));
    recordDictation(line.id, dictationMarks(line.plies, [0]));
    expect(getState().dictated).toEqual([line.id]);
  });

  it('data dari luar dibersihkan, dan kursus yang dihapus ikut hilang', () => {
    const state = sanitizeState({ version: 1, dictated: ['kursusku/abc', 'kursusku/abc', 7, null, line.id] })!;
    expect(state.dictated).toEqual(['kursusku/abc', line.id]);
    expect(sanitizeState({ version: 1, dictated: 'rusak' })!.dictated).toEqual([]);
    replaceState(state);
    deleteCustom('kursusku');
    expect(getState().dictated).toEqual([line.id]);
  });
});
