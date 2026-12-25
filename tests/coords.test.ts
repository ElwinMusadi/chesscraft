import { Chess, type Square } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { ANCHORS } from '../src/data/anchors';
import {
  answers,
  AREAS,
  classifySlip,
  colorReason,
  FILES,
  findHabit,
  grade,
  isDark,
  KNOWN,
  nextPlan,
  partOf,
  pickItem,
  RANKS,
  sanitizeSkills,
  sanitizeSlips,
  skillKey,
  SQUARES,
  squaresOf,
  toneOf,
  type Skills,
} from '../src/domain/coords';
import { getState, recordSession, recordSquare, replaceState, sanitizeState } from '../src/domain/store';

const start = new Chess();

describe('jangkar petak', () => {
  it('ada untuk setiap petak, lajur, dan baris', () => {
    for (const item of [...SQUARES, ...FILES, ...RANKS]) expect(ANCHORS[item], item).toBeTruthy();
    expect(Object.keys(ANCHORS)).toHaveLength(80);
  });

  it('klaim warna dan rumah bidaknya benar', () => {
    const names = { raja: 'k', menteri: 'q', benteng: 'r', gajah: 'b', kuda: 'n' } as const;
    for (const square of SQUARES) {
      expect(isDark(square)).toBe(start.squareColor(square as Square) === 'dark');
      const text = ANCHORS[square];
      const shade = text.match(/selalu (gelap|terang)|petak (gelap|terang)/);
      if (shade) expect(shade[1] ?? shade[2], square).toBe(isDark(square) ? 'gelap' : 'terang');
      const home = text.match(/^Rumah (raja|menteri|benteng|gajah|kuda) (Putih|Hitam)/);
      const piece = start.get(square as Square);
      expect(Boolean(home), square).toBe(Boolean(piece && piece.type !== 'p'));
      if (home) expect([piece!.type, piece!.color]).toEqual([names[home[1] as keyof typeof names], home[2] === 'Putih' ? 'w' : 'b']);
      const natural = text.match(/^Petak alami kuda (..)/);
      if (natural) expect(start.get(natural[1] as Square)?.type).toBe('n');
    }
  });

  it('alasan warna sejalan dengan papan', () => {
    for (const square of SQUARES) expect(colorReason(square)).toContain(isDark(square) ? 'genap berarti gelap' : 'ganjil berarti terang');
  });
});

describe('soal koordinat', () => {
  it('wilayah menutup seluruh papan', () => {
    const quarters = ['a1', 'e1', 'a5', 'e5'].flatMap((id) => AREAS.find((area) => area.id === id)!.items);
    expect(new Set(quarters).size).toBe(64);
    expect(AREAS.find((area) => area.id === 'pusat')!.items).toHaveLength(16);
  });

  it('lajur dan baris dijawab oleh petak mana pun di dalamnya', () => {
    expect(squaresOf('c')).toHaveLength(8);
    expect(answers('c', 'c7')).toBe(true);
    expect(answers('c', 'd7')).toBe(false);
    expect(answers('7', 'c7')).toBe(true);
    expect(answers('e4', 'e5')).toBe(false);
    expect([partOf('c', 'f7'), partOf('7', 'f3'), partOf('e4', 'e5')]).toEqual(['f', '3', 'e5']);
  });

  it('hafal butuh benar dan cepat, tanpa bantuan', () => {
    const run = (times: number, ms: number, helped = false) => {
      let value: number | undefined;
      for (let i = 0; i < times; i++) value = grade(value, { right: true, ms, drill: 'find', helped });
      return value!;
    };
    expect(run(4, 900)).toBe(KNOWN);
    expect(run(20, 6000)).toBeLessThan(KNOWN);
    expect(run(20, 900, true)).toBeLessThan(KNOWN);
    expect(grade(5, { right: true, ms: 9000, drill: 'find', helped: false })).toBe(5);
    expect(grade(5, { right: false, ms: 900, drill: 'find', helped: false })).toBe(3);
    expect(toneOf(undefined)).toBe('none');
    expect([0, 2, KNOWN].map(toneOf)).toEqual(['white', 'yellow', 'pink']);
  });

  it('petak lemah lebih sering, tanpa mengulang tiga soal terakhir', () => {
    let seed = 5;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const items = AREAS[2].items;
    const counts: Record<string, number> = {};
    const recent: string[] = [];
    for (let i = 0; i < 3000; i++) {
      const item = pickItem(items, (square) => (square === 'e4' ? 0 : 5), recent, random);
      expect(recent.slice(-3)).not.toContain(item);
      recent.push(item);
      counts[item] = (counts[item] ?? 0) + 1;
    }
    expect(Object.keys(counts)).toHaveLength(16);
    expect(counts.e4).toBeGreaterThan(3 * counts.d4);
    expect(pickItem(['e4'], () => 0, ['e4', 'e4', 'e4'], random)).toBe('e4');
    expect(pickItem(['e4', 'd4'], () => 0, ['d4', 'e4'], random)).toBe('d4');
  });

  it('rencana belajar: garis dulu, dua arah, sisi Putih sebelum Hitam', () => {
    const skills: Skills = {};
    const seen: string[] = [];
    for (let plan = nextPlan(skills); plan; plan = nextPlan(skills)) {
      seen.push(`${plan.side} ${plan.area.id} ${plan.drill}`);
      for (const item of plan.area.items) skills[skillKey(plan.drill, plan.side, item)] = 5;
    }
    expect(seen.slice(0, 5)).toEqual(['w lajur find', 'w lajur name', 'w baris find', 'w baris name', 'w pusat find']);
    expect(seen.findIndex((entry) => entry.startsWith('b'))).toBe(seen.length / 2);
    // Seluruh papan sudah tertutup oleh empat perempatnya.
    expect(seen.some((entry) => entry.includes('semua'))).toBe(false);
  });

  it('mengenali pola kekeliruan', () => {
    const cases = { c4f4: 'mirror-file', e2e7: 'mirror-rank', b3g6: 'turned', b5e2: 'swapped', d4e4: 'next-file', e4e5: 'next-rank', a1c4: 'other' };
    for (const [slip, habit] of Object.entries(cases)) expect(classifySlip(slip), slip).toBe(habit);
    expect(findHabit(['c4f4', 'b3g3', 'a1h1', 'e4e5'])).toEqual({ habit: 'mirror-file', count: 3 });
    expect(findHabit(['c4f4', 'b3g3'])).toBeNull();
  });
});

describe('penyimpanan koordinat', () => {
  it('mencatat nilai, kekeliruan, dan rekor', () => {
    replaceState(sanitizeState({ version: 1 })!);
    recordSquare('c4', 'w', { right: false, ms: 900, drill: 'find', helped: false, given: 'f4' });
    recordSquare('c', 'w', { right: false, ms: 900, drill: 'find', helped: false, given: 'f4' });
    recordSquare('c4', 'b', { right: true, ms: 900, drill: 'name', helped: false, given: 'c4' });
    recordSession({ key: 'find:w', score: 12 });
    recordSession({ key: 'find:w', score: 7 });
    const state = getState();
    expect(state.squares).toEqual({ 'find:w:c4': 0, 'find:w:c': 0, 'name:b:c4': 1 });
    expect(state.slips).toEqual(['c4f4']);
    expect(state.sprints).toEqual({ 'find:w': 12 });
    expect(sanitizeState(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it('menolak data rusak', () => {
    expect(sanitizeSkills({ 'find:w:e4': 3, 'find:x:e4': 3, 'name:b:9': 1, 'color:e4': 9, 'color:e': 2 })).toEqual({ 'find:w:e4': 3 });
    expect(sanitizeSlips(['e4d4', 'zz', 4])).toEqual(['e4d4']);
    expect(sanitizeState({ version: 1, sprints: { 'find:w': 9, jahat: 4 }, endgames: ['a', 'a', 3] })).toMatchObject({
      sprints: { 'find:w': 9 },
      endgames: ['a'],
    });
  });
});

describe('dengar petak', () => {
  it('punya nilai sendiri, dan salah dengar tidak dicatat sebagai kebiasaan keliru', () => {
    replaceState(sanitizeState({ version: 1 })!);
    recordSquare('d4', 'w', { right: true, ms: 3000, drill: 'hear', helped: false, given: 'd4' });
    recordSquare('e4', 'w', { right: false, ms: 900, drill: 'hear', helped: false, given: 'd4' });
    recordSession({ key: 'hear:w', score: 12 });
    expect(getState().squares).toEqual({ 'hear:w:d4': 1, 'hear:w:e4': 0 });
    expect(getState().slips).toEqual([]);
    expect(sanitizeState(JSON.parse(JSON.stringify(getState())))).toEqual(getState());
    replaceState(sanitizeState({ version: 1 })!);
  });

  it('batas cepatnya memberi waktu untuk mendengar', () => {
    const answer = { right: true, helped: false, ms: 3200 };
    expect(grade(3, { ...answer, drill: 'hear' })).toBe(4);
    expect(grade(3, { ...answer, drill: 'find' })).toBe(3);
  });

  it('tidak ikut disarankan, karena tidak semua peramban punya suaranya', () => {
    const skills: Skills = {};
    for (const side of ['w', 'b'] as const) for (const drill of ['find', 'name'] as const) for (const item of [...FILES, ...RANKS, ...SQUARES]) skills[skillKey(drill, side, item)] = KNOWN;
    expect(nextPlan(skills)).toBeNull();
  });
});
