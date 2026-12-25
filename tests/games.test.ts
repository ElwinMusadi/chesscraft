import { describe, expect, it } from 'vitest';
import { OPENINGS } from '../src/data';
import { MISSTEPS } from '../src/data/missteps';
import { compileOpening, compileTree } from '../src/domain/course';
import { buildTheory, dissect, findLeaks, findPunishment, lossAgainstTheory, taughtMoves } from '../src/domain/dissect';
import { claimGames, gamePlies, MAX_GAMES, MAX_PLIES, mergeGames, ownResult, playerNames, readGames } from '../src/domain/games';
import { signatureIndex } from '../src/domain/library';
import { buildPlies, normalizeTree, parsePgn } from '../src/domain/pgn';
import { addDays } from '../src/domain/schedule';
import { getState, replaceState, sanitizeState, saveGames } from '../src/domain/store';
import type { Course, Side } from '../src/domain/types';

const courses = OPENINGS.map(compileOpening);
const signatures = signatureIndex();
const plies = (moves: string) => buildPlies(moves.split(' ').map((san) => ({ san })));
const look = (moves: string, side: Side, mine: string[] = [], list: Course[] = courses) =>
  dissect(plies(moves), buildTheory(list, side), { mine: (slug) => mine.includes(slug), signatures });

const LICHESS = `[Event "Rated blitz game [arena]"]
[Site "https://lichess.org/abcd1234"]
[Date "2026.12.20"]
[White "Budi"]
[Black "lawan1"]
[Result "1-0"]
[Variant "Standard"]

1. e4 { [%eval 0.2] [%clk 0:03:00] } 1... e5 { [%clk 0:03:00] } 2. Nf3 $1 Nc6 (2... d6 3. d4 (3. Bc4 Be7) 3... exd4) 3. Bc4!? Bc5 4. O-O { mencoba (hal
lain) } 4... Nf6 1-0

[Event "Rated blitz game"]
[White "lawan2"]
[Black "budi"]
[Date "2026.12.22"]
[Result "1/2-1/2"]

1.e4 c6 2.d4 d5 3.e5 Bf5 1/2-1/2


[White "Budi"]
[Black "lawan3"]
[Variant "Chess960"]
[FEN "bnrkqrbn/pppppppp/8/8/8/8/PPPPPPPP/BNRKQRBN w - - 0 1"]

1. e4 *

[White "Budi"]
[Black "lawan4"]

1. e4 e5 2. Ke3 *

[White "Budi"]
[Black "tidak datang"]
[Result "1-0"]

1-0
`;

describe('membaca partai', () => {
  it('memisahkan banyak partai dan mengabaikan jam, evaluasi, serta variasi', () => {
    const { games, skipped, more } = readGames(LICHESS);
    expect(games.map((game) => game.sans.join(' '))).toEqual(['e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6', 'e4 c6 d4 d5 e5 Bf5']);
    expect(games[0]).toMatchObject({ white: 'Budi', black: 'lawan1', date: '2026-12-20', result: '1-0' });
    expect(skipped.map((item) => item.label)).toEqual(['Budi lawan lawan3', 'Budi lawan lawan4', 'Budi lawan tidak datang']);
    expect(more).toBe(false);
  });

  it('menerima langkah tanpa tag, baris Windows, dan tag yang menempel di satu baris', () => {
    expect(readGames('1. d4 d5 2. c4 e6').games[0]).toMatchObject({ white: '', black: '', date: '', result: '*' });
    expect(readGames(LICHESS.replace(/\n/g, '\r\n')).games).toHaveLength(2);
    expect(readGames('[White "A \\"x\\""] [Black "B"] [Date "????.??.??"] 1. e4 e5 0-1').games[0]).toMatchObject({
      white: 'A "x"',
      black: 'B',
      date: '',
      result: '0-1',
    });
    expect(readGames('')).toEqual({ games: [], skipped: [], more: false });
    expect(readGames('halo, ini bukan partai').games).toEqual([]);
  });

  it('membatasi panjang partai dan jumlahnya, serta membuang salinan', () => {
    const shuffle = Array.from({ length: 30 }, () => 'Nf3 Nf6 Ng1 Ng8').join(' ');
    expect(readGames(shuffle).games[0].sans).toHaveLength(MAX_PLIES);
    const many = Array.from({ length: MAX_GAMES + 5 }, (_, index) => `[White "p${index}"]\n\n1. e4 *\n`).join('\n');
    expect(readGames(many)).toMatchObject({ more: true });
    expect(readGames(many).games).toHaveLength(MAX_GAMES);
    expect(readGames(LICHESS + LICHESS).games).toHaveLength(2);
  });

  it('mengenali pemain tanpa peduli huruf besar dan menentukan sisinya', () => {
    const { games } = readGames(LICHESS);
    expect(playerNames(games)[0]).toEqual({ name: 'Budi', count: 2 });
    const mine = claimGames(games, { name: 'BUDI' });
    expect(mine.map((game) => game.side)).toEqual(['w', 'b']);
    expect(mine.map(ownResult)).toEqual(['1', '½']);
    expect(claimGames(games, { name: 'lawan1' }).map(ownResult)).toEqual(['0']);
    expect(claimGames(games, { side: 'b' })).toHaveLength(2);
    const merged = mergeGames(mine.slice(0, 1), mine);
    expect(merged.map((game) => game.date)).toEqual(['2026-12-22', '2026-12-20']);
  });
});

describe('batas penyimpanan', () => {
  it('partai baru selalu masuk, dan yang terlama yang dilepas', () => {
    const make = (id: string, date: string) => ({ id, white: '', black: '', date, result: '*' as const, side: 'w' as const, sans: ['e4'] });
    const full = Array.from({ length: MAX_GAMES }, (_, index) => make(`g${index}`, addDays('2026-01-01', index)));
    replaceState(sanitizeState({ version: 1, games: full })!);
    expect(saveGames([make('baru', ''), make('kuno', '1999-01-01')], 'Rani')).toBe(2);
    const ids = getState().games.map((game) => game.id);
    expect(ids).toHaveLength(MAX_GAMES);
    expect([ids[0], ids[1], ids.at(-1)]).toEqual(['baru', 'g199', 'kuno']);
    expect(ids).not.toContain('g0');
    expect(ids).not.toContain('g1');
    expect(saveGames([make('baru', '')], '')).toBe(0);
    expect(getState().settings.player).toBe('Rani');
  });
});

describe('membedah partai', () => {
  it('menemukan langkahmu yang keluar, dengan jawaban dari kursus', () => {
    const finding = look('e4 e5 Nf3 Nc6 Bc4 Bc5 a3 Nf6', 'w')!;
    expect(finding).toMatchObject({ kind: 'you', at: 6 });
    if (finding.kind !== 'you') throw new Error();
    expect(taughtMoves(finding.taught).map((item) => item.ply.san)).toEqual(['c3']);
    expect(finding.taught[0].lineId).toMatch(/^italia\//);
  });

  it('tidak menyalahkan urutan langkah yang tertukar', () => {
    const line = courses.find((course) => course.slug === 'gambit-menteri')!.lines[0].plies.map((ply) => ply.san);
    expect(line.slice(0, 3)).toEqual(['d4', 'd5', 'c4']);
    const swapped = ['c4', line[1] === 'd5' ? 'e6' : '', 'd4', 'd5'].join(' ');
    expect(look(swapped, 'w', ['gambit-menteri'])).toMatchObject({ kind: 'inside', at: 4 });
  });

  it('membedakan lawan yang keluar, varian yang habis, dan partai yang berhenti di teori', () => {
    expect(look('e4 e5 Nf3 Nc6 Bc4 a5 O-O', 'w')).toMatchObject({ kind: 'opponent', at: 5 });
    const line = courses[0].lines[0];
    const sans = line.plies.map((ply) => ply.san);
    expect(look(sans.join(' '), 'w')).toMatchObject({ kind: 'inside', at: sans.length });
    const full = courses.flatMap((course) => course.lines).find((entry) => entry.id === courses[0].lines[1].id)!;
    const played = full.plies.map((ply) => ply.san).join(' ');
    expect(look(`${played} a5`, 'w')).toMatchObject({ kind: 'end', at: full.plies.length, lineId: full.id });
    expect(look(sans.slice(0, 4).join(' '), 'w')).toMatchObject({ kind: 'inside', at: 4 });
  });

  it('setiap varian bawaan dikenali utuh, dan habis tepat di ujungnya', () => {
    for (const side of ['w', 'b'] as const) {
      const theory = buildTheory(courses, side);
      for (const line of courses.filter((course) => course.side === side).flatMap((course) => course.lines)) {
        const finding = dissect(line.plies, theory, { mine: () => false, signatures });
        expect(finding, line.id).toMatchObject({ kind: 'inside', at: line.plies.length });
      }
    }
  });

  it('pembukaan yang tidak ada kursusnya bukan kesalahan, kecuali kursusnya sedang dipelajari', () => {
    expect(look('e4 d6 d4 Nf6', 'b')).toMatchObject({ kind: 'uncovered', at: 1 });
    const studied = look('e4 d6 d4 Nf6', 'b', ['caro-kann'])!;
    expect(studied).toMatchObject({ kind: 'you', at: 1 });
    if (studied.kind === 'you') expect(studied.taught.map((item) => item.ply.san)).toEqual(['c6']);
  });

  it('kursus buatan sendiri ikut diperiksa', () => {
    const own = compileTree('bengkel-x', 'Bird', 'w', normalizeTree(parsePgn('1. f4 d5 2. Nf3 Nf6 3. e3')));
    expect(look('f4 d5 e3', 'w', ['bengkel-x'], [...courses, own])).toMatchObject({ kind: 'you', at: 2 });
  });

  it('mengenali kesalahan lawan yang ada di soal Salah Langkah', () => {
    for (const item of MISSTEPS) {
      const slug = item.line.split('/')[0];
      const course = courses.find((entry) => entry.slug === slug)!;
      const at = Number(item.id.match(/#(\d+)-/)![1]);
      const line = course.lines.find((entry) => entry.id === item.line)!;
      const before = line.plies.slice(0, at).map((ply) => ply.san);
      const { games } = readGames(before.join(' '));
      const start = gamePlies({ ...games[0], side: course.side });
      expect(start.at(-1)!.fenAfter).toBe(item.fen);
    }
    const slip = MISSTEPS.find((item) => item.id === 'caro-kann/bc4#4-d2d4')!;
    const game = plies('e4 c6 Bc4 d5 d4 dxc4');
    const finding = look('e4 c6 Bc4 d5 d4 dxc4', 'b');
    expect(finding).toMatchObject({ kind: 'opponent', at: 4 });
    expect(findPunishment(game, finding, 'b', MISSTEPS)).toEqual({ item: slip, found: true });
    expect(findPunishment(plies('e4 c6 Bc4 d5 d4 e6'), finding, 'b', MISSTEPS)).toMatchObject({ found: false });
    expect(findPunishment(game.slice(0, 5), finding, 'b', MISSTEPS)).toMatchObject({ found: false });
  });

  it('mengurutkan posisi yang paling sering terlewat', () => {
    const games = ['e4 e5 Nf3 Nc6 Bc4 Bc5 a3', 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O', 'e4 e5 Nf3 Nc6 Bc4 Bc5 a3', 'd4 d5 Bf4 Nf6 e3 c5 a3'];
    const items = games.map((moves) => ({ plies: plies(moves), finding: look(moves, 'w') }));
    const leaks = findLeaks(items);
    expect(leaks.map((leak) => leak.count)).toEqual([3, 1]);
    expect(leaks[0].played).toEqual([{ san: 'a3', count: 2 }, { san: 'O-O', count: 1 }]);
    expect(lossAgainstTheory(40, -160, 'w')).toBe(200);
    expect(lossAgainstTheory(40, -160, 'b')).toBe(-200);
  });
});

describe('partai tersimpan', () => {
  it('dipulihkan dari cadangan, yang rusak dibuang', () => {
    const [good] = claimGames(readGames('1. e4 e5').games, { side: 'w' });
    const state = sanitizeState({ version: 1, games: [good, { ...good, side: 'x' }, { ...good, sans: [3] }], settings: { player: 7 } })!;
    expect(state.games).toEqual([good]);
    expect(state.settings.player).toBe('');
    expect(gamePlies({ ...good, sans: ['Ke5'] })).toEqual([]);
  });
});
