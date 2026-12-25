import { describe, expect, it } from 'vitest';
import { areaSupply, FILES, grade, KNOWN, RANKS, skillKey, SQUARES, type Question, type Skills } from '../src/domain/coords';
import {
  DAILY,
  dailyPlan,
  dailySide,
  dailySummary,
  dailySupply,
  HEARD,
  missedItems,
  missKey,
  sanitizeDaily,
  squareValue,
  type DailyResult,
} from '../src/domain/daily';
import { addDays } from '../src/domain/schedule';
import { getState, recordDaily, replaceState, sanitizeState } from '../src/domain/store';

const DAY = '2026-12-25';
const ITEMS = [...FILES, ...RANKS, ...SQUARES];
const dailyQuestions = (skills: Skills, day: string, previous: DailyResult | null = null) => dailyPlan(skills, day, previous).questions;
const keyOf = ({ drill, side, item }: Question) => skillKey(drill, side, item);
const fill = (value: number, side: 'w' | 'b' = 'w', items: readonly string[] = ITEMS): Skills =>
  Object.fromEntries(items.flatMap((item) => [[`find:${side}:${item}`, value], [`name:${side}:${item}`, value]]));

function seededRandom(seed: number) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}

describe('soal harian', () => {
  it('selalu 20 soal berbeda, dan sama persis sepanjang hari', () => {
    for (const skills of [{}, fill(1), fill(5), { ...fill(5), 'find:w:g4': 0 }]) {
      const questions = dailyQuestions(skills, DAY);
      expect(new Set(questions.map(keyOf)).size).toBe(DAILY);
      expect(dailyQuestions(skills, DAY)).toEqual(questions);
      expect(new Set(questions.map(({ side }) => side)).size).toBe(1);
    }
    expect(dailyQuestions(fill(1), addDays(DAY, 1))).not.toEqual(dailyQuestions(fill(1), DAY));
  });

  it('hari pertama mulai dari lajur dan baris', () => {
    const questions = dailyQuestions({}, DAY);
    expect(questions.every(({ item }) => item.length === 1)).toBe(true);
    expect(questions.filter(({ item }) => FILES.includes(item))).toHaveLength(16);
  });

  it('petak terlemah pasti ikut', () => {
    const weak = ['g4', 'b5', 'f6', 'c2'];
    const skills = { ...fill(3), ...Object.fromEntries(weak.map((item) => [`find:w:${item}`, 0])) };
    const questions = dailyQuestions(skills, DAY);
    for (const item of weak) expect(questions).toContainEqual({ drill: 'find', side: 'w', item });
    expect(dailySummary(skills, dailyPlan(skills, DAY)).weakest.every((item) => weak.includes(item))).toBe(true);
  });

  it('yang meleset kemarin pasti kembali hari ini, walau nilainya sudah naik lagi', () => {
    const skills = { ...fill(1, 'w', SQUARES.slice(0, 40)), 'find:w:c': 1, 'name:w:g': 5 };
    const previous = { day: DAY, side: 'w' as const, right: 18, total: 20, missed: ['find:c', 'name:g'] };
    for (let ahead = 1; ahead <= 10; ahead++) {
      const questions = dailyQuestions(skills, addDays(DAY, ahead), previous);
      expect(questions).toContainEqual({ drill: 'find', side: 'w', item: 'c' });
      expect(questions).toContainEqual({ drill: 'name', side: 'w', item: 'g' });
      expect(questions).toHaveLength(DAILY);
      expect(dailySummary(skills, dailyPlan(skills, addDays(DAY, ahead), previous), previous).weakest).toEqual(expect.arrayContaining(['c', 'g']));
    }
  });

  it('memberi tempat untuk soal baru dan yang sudah hafal, kecuali yang lemah menumpuk', () => {
    const some = { ...fill(1, 'w', SQUARES.slice(0, 12)), ...fill(5, 'w', FILES.split('')) };
    const kinds = (skills: Skills) => {
      const values = dailyQuestions(skills, DAY).map((question) => skills[keyOf(question)]);
      return {
        fresh: values.filter((value) => value === undefined).length,
        known: values.filter((value) => value !== undefined && value >= KNOWN).length,
      };
    };
    expect(kinds(some)).toEqual({ fresh: 4, known: 2 });
    expect(kinds(fill(1, 'w', SQUARES.slice(0, 30)))).toEqual({ fresh: 0, known: 0 });
  });

  it('memilih sisi yang paling lemah, lalu yang belum selesai', () => {
    expect(dailySide({}, DAY)).toBe('w');
    expect(dailySide(fill(2, 'b', ['e4']), DAY)).toBe('b');
    expect(dailySide(fill(5), DAY)).toBe('b');
    const all = { ...fill(5), ...fill(5, 'b') };
    expect(dailySide(all, DAY)).not.toBe(dailySide(all, addDays(DAY, 1)));
  });

  it('semua soal mencari datang sebelum menyebut', () => {
    const drills = dailyQuestions(fill(2), DAY).map(({ drill }) => drill);
    expect(drills).toEqual([...drills].sort());
  });
});

describe('jalannya sesi harian', () => {
  it('yang meleset kembali tiga soal kemudian, dan jumlahnya tetap 20', () => {
    const supply = dailySupply(dailyPlan({}, DAY), {});
    const asked: Question[] = [];
    for (let question = supply.next(0); question; question = supply.next(asked.length)) {
      asked.push(question);
      if (asked.length === 1 || asked.length === 7) supply.missed(question, asked.length);
    }
    expect(asked).toHaveLength(DAILY);
    expect(asked[4]).toEqual(asked[0]);
    expect(asked[10]).toEqual(asked[6]);
  });

  it('tetap selesai walau semua jawaban salah', () => {
    const supply = dailySupply(dailyPlan(fill(1), DAY), fill(1));
    let count = 0;
    let last = '';
    for (let question = supply.next(0); question; question = supply.next(count)) {
      expect(keyOf(question)).not.toBe(last);
      last = keyOf(question);
      supply.missed(question, ++count);
    }
    expect(count).toBe(DAILY);
  });

  it('yang dikorbankan untuk ulangan adalah yang sudah hafal', () => {
    const skills = { ...fill(1, 'w', SQUARES.slice(0, 12)), ...fill(5, 'w', FILES.split('')) };
    const supply = dailySupply(dailyPlan(skills, DAY), skills);
    const asked: Question[] = [];
    for (let question = supply.next(0); question; question = supply.next(asked.length)) {
      asked.push(question);
      if (asked.length === 1) supply.missed(question, 1);
    }
    const known = (questions: Question[]) => questions.filter((question) => (skills[keyOf(question)] ?? 0) >= KNOWN).length;
    expect(known(asked)).toBe(1);
  });

  it('latihan bebas tetap mengembalikan soal yang salah', () => {
    const supply = areaSupply({ drill: 'find', side: 'w' }, SQUARES, 20, () => ({}), seededRandom(3));
    const asked = [supply.next(0)!];
    supply.missed(asked[0], 1);
    while (asked.length < 20) asked.push(supply.next(asked.length)!);
    expect(asked[4]).toEqual(asked[0]);
    expect(supply.next(20)).toBeNull();
  });

  it('latihan harian saja cukup untuk menghafal satu sisi papan', () => {
    const random = seededRandom(7);
    const skills: Skills = {};
    const last: Record<string, number> = {};
    let day = DAY;
    let finished = 0;
    let wait = 0;
    let previous: DailyResult | null = null;
    for (let count = 1; count <= 90 && !finished; count++, day = addDays(day, 1)) {
      const supply = dailySupply(dailyPlan(skills, day, previous), { ...skills });
      const missed: string[] = [];
      let answered = 0;
      for (let question = supply.next(0); question; question = supply.next(answered)) {
        const key = keyOf(question);
        const right = random() < 0.85;
        skills[key] = grade(skills[key], { right, ms: 900, drill: question.drill, helped: false });
        last[key] = count;
        answered++;
        if (!right) {
          supply.missed(question, answered);
          missed.push(missKey(question));
        }
      }
      previous = { day, side: 'w', right: DAILY - missed.length, total: DAILY, missed };
      const white = Object.keys(skills).filter((key) => key.includes(':w:'));
      const weak = white.filter((key) => skills[key] < KNOWN);
      wait = Math.max(wait, ...weak.map((key) => count - last[key]));
      if (white.length === 160 && !weak.length) finished = count;
    }
    expect(finished).toBeGreaterThan(0);
    // Tidak ada petak lemah yang menunggu lebih dari dua minggu.
    expect(wait).toBeLessThanOrEqual(14);
  });
});

describe('soal harian dengan suara', () => {
  const some: Skills = { ...fill(1, 'w', SQUARES.slice(0, 12)), ...fill(5, 'w', [...FILES, ...RANKS]) };
  const heardIn = (questions: readonly Question[]) => questions.filter(({ drill }) => drill === 'hear');
  const run = (skills: Skills, act: (supply: ReturnType<typeof dailySupply>, question: Question, answered: number) => boolean | void) => {
    const plan = dailyPlan(skills, DAY, null, true);
    const supply = dailySupply(plan, skills);
    const asked: Question[] = [];
    for (let question = supply.next(0); question && asked.length < 60; question = supply.next(asked.length)) {
      // Soal yang dilewati karena suaranya tidak keluar tidak dihitung.
      if (act(supply, question, asked.length + 1) !== false) asked.push(question);
    }
    return { plan, asked };
  };

  it('tetap 20 soal berbeda, lima di antaranya didengar, dan soal pertama selalu tertulis', () => {
    const named = Object.fromEntries(ITEMS.map((item) => [`name:w:${item}`, 1]));
    for (const skills of [{}, some, fill(1), fill(5), { ...fill(5), ...fill(5, 'b') }, named, { 'color:e4': 3 }]) {
      const { questions } = dailyPlan(skills, DAY, null, true);
      expect(new Set(questions.map(keyOf)).size).toBe(DAILY);
      expect(heardIn(questions)).toHaveLength(HEARD);
      expect(questions[0].drill).not.toBe('hear');
      expect(new Set(questions.map(({ side }) => side)).size).toBe(1);
      expect(dailyPlan(skills, DAY, null, true).questions).toEqual(questions);
    }
  });

  it('yang didengar sudah dikenal lewat tulisan, yang terkuat lebih dulu', () => {
    for (const { item } of heardIn(dailyPlan(some, DAY, null, true).questions)) expect(some[`find:w:${item}`]).toBe(5);
    const first = dailyPlan({}, DAY, null, true).questions;
    const written = first.filter(({ drill }) => drill !== 'hear').map(({ item }) => item);
    for (const { item } of heardIn(first)) expect(written).toContain(item);
  });

  it('yang salah didengar kembali di hari berikutnya, tetapi tidak menentukan sisi papan', () => {
    const skills = { ...some, 'hear:w:e4': 0, 'hear:w:d5': 1 };
    const previous = { day: DAY, side: 'w' as const, right: 19, total: 20, missed: ['hear:d5'] };
    const next = dailyPlan(skills, addDays(DAY, 1), previous, true).questions.map(missKey);
    expect(next).toEqual(expect.arrayContaining(['hear:e4', 'hear:d5']));
    const black = Object.fromEntries(SQUARES.map((item) => [`hear:b:${item}`, 0]));
    expect(dailySide({ ...some, ...black }, DAY)).toBe('w');
  });

  it('tanpa suara, soalnya persis soal tertulis hari itu', () => {
    for (const skills of [{}, some, fill(1), fill(5)]) {
      const plain = dailyPlan(skills, DAY);
      const voiced = dailyPlan(skills, DAY, null, true);
      expect(heardIn(plain.questions)).toHaveLength(0);
      expect(plain.spare).toHaveLength(0);
      const { asked } = run(skills, (supply, question) => {
        if (question.drill !== 'hear') return;
        supply.unheard!(question);
        return false;
      });
      expect(voiced.spare).toHaveLength(HEARD);
      expect(asked.map(keyOf).sort()).toEqual(plain.questions.map(keyOf).sort());
    }
  });

  it('suara yang mati di tengah sesi tidak mengubah jumlah soal, juga setelah ada yang diulang', () => {
    let spoken = 0;
    const { asked } = run(some, (supply, question, answered) => {
      if (question.drill !== 'hear') return;
      if (++spoken <= 2) return supply.missed(question, answered);
      supply.unheard!(question);
      return false;
    });
    expect(asked).toHaveLength(DAILY);
    expect(heardIn(asked)).toHaveLength(2);
    // Jawaban salah diselesaikan dulu, jadi hanya soal sesudahnya yang diganti.
    const later = run(some, (supply, question) => {
      if (question.drill === 'hear') supply.unheard!(null);
    });
    expect(later.asked).toHaveLength(DAILY);
    expect(heardIn(later.asked)).toHaveLength(1);
  });

  it('salah di soal tertulis tidak mengurangi soal suara', () => {
    const { asked } = run(some, (supply, question, answered) => {
      if (question.drill === 'find' && answered <= 3) supply.missed(question, answered);
    });
    expect(asked).toHaveLength(DAILY);
    expect(heardIn(asked)).toHaveLength(HEARD);
  });

  it('beranda menyebut jumlah soal suara, dan sisa kalimatnya tidak bergantung pada suara', () => {
    const skills = { ...some, 'find:w:g7': 0, 'hear:w:a': 0 };
    const [plain, voiced] = [false, true].map((voice) => dailySummary(skills, dailyPlan(skills, DAY, null, voice)));
    expect(plain.heard).toBe(0);
    expect(voiced.heard).toBe(HEARD);
    expect(voiced.weakest[0]).toBe('g7');
    expect(voiced.weakest).toEqual(plain.weakest);
  });

  it('hasilnya tersimpan, dan nama yang sama hanya disebut sekali', () => {
    const result = { day: DAY, side: 'w' as const, right: 18, total: 20, missed: ['find:g4', 'hear:g4'] };
    expect(sanitizeDaily(result)).toEqual(result);
    expect(missedItems(result)).toEqual(['g4']);
  });
});

describe('hasil harian', () => {
  const result = { day: DAY, side: 'w' as const, right: 17, total: 20, missed: ['find:g4', 'name:c'] };

  it('skornya sekali per hari, yang meleset di putaran tambahan ikut dicatat', () => {
    replaceState(sanitizeState({ version: 1 })!);
    recordDaily(result);
    recordDaily({ ...result, right: 19, missed: ['find:g4', 'find:a1'] });
    recordDaily({ ...result, day: '2026-12-24', missed: ['find:h8'] });
    expect(getState().daily).toEqual({ ...result, missed: ['find:g4', 'name:c', 'find:a1'] });
    expect(Object.values(getState().days)).toEqual([3]);
    recordDaily({ ...result, day: '2026-12-26' });
    expect(getState().daily?.day).toBe('2026-12-26');
    expect(sanitizeState(JSON.parse(JSON.stringify(getState())))).toEqual(getState());
  });

  it('data rusak dan cadangan lama diterima tanpa galat', () => {
    expect(sanitizeState({ version: 1 })!.daily).toBeNull();
    for (const bad of [null, 'x', { ...result, day: 'kemarin' }, { ...result, right: 30 }, { ...result, side: 'x' }, { ...result, total: 0 }]) {
      expect(sanitizeDaily(bad)).toBeNull();
    }
    expect(sanitizeDaily({ ...result, missed: ['find:g4', 'find:g4', 'g4', 'find:z9', 3] })?.missed).toEqual(['find:g4']);
  });

  it('peta memakai nilai yang lebih lemah dari dua arah', () => {
    expect(squareValue({ 'find:w:e4': 5, 'name:w:e4': 1 }, 'w', 'e4')).toBe(1);
    expect(squareValue({ 'find:w:e4': 5 }, 'w', 'e4')).toBe(5);
    expect(squareValue({}, 'w', 'e4')).toBeUndefined();
  });
});
