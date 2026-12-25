import { buildPlies, positionKey, treeToPaths, type MoveTree } from './pgn';
import { parsePgn } from './pgn';
import type { Course, Line, OpeningSource, Side } from './types';

const compiled = new Map<string, Course>();

export function compileOpening(source: OpeningSource): Course {
  const cached = compiled.get(source.slug);
  if (cached) return cached;
  const lines = source.lines.map((line): Line => {
    const [path = []] = treeToPaths(parsePgn(line.pgn));
    return {
      id: `${source.slug}/${line.id}`,
      name: line.name,
      summary: line.summary,
      side: source.side,
      plies: buildPlies(path),
    };
  });
  const course: Course = { slug: source.slug, name: source.name, side: source.side, lines };
  compiled.set(source.slug, course);
  return course;
}

export function hash(text: string): string {
  let value = 5381;
  for (let i = 0; i < text.length; i++) value = ((value * 33) ^ text.charCodeAt(i)) >>> 0;
  return value.toString(36);
}

/** Kursus buatan pengguna: satu varian untuk setiap ujung cabang. */
export function compileTree(slug: string, name: string, side: Side, tree: MoveTree): Course {
  const lines = treeToPaths(tree)
    .map((path, index): Line => {
      const plies = buildPlies(path);
      // Varian harus berakhir di langkah pengguna; balasan lawan terakhir tak ada jawabannya.
      while (plies.length && plies[plies.length - 1].color !== side) plies.pop();
      return {
        id: `${slug}/${hash(plies.map((ply) => ply.san).join(' '))}`,
        name: `Varian ${index + 1}`,
        summary: plies.slice(-3).map((ply) => ply.san).join(' '),
        side,
        plies,
      };
    })
    .filter((line) => line.plies.length > 0);
  const unique = [...new Map(lines.map((line) => [line.id, line])).values()];
  return { slug, name, side, lines: unique };
}

export interface Conflict {
  fen: string;
  moves: string[];
}

/** Posisi giliran pengguna yang punya lebih dari satu jawaban. */
export function findConflicts(course: Course): Conflict[] {
  const answers = new Map<string, { fen: string; moves: Set<string> }>();
  for (const line of course.lines) {
    for (const ply of line.plies) {
      if (ply.color !== course.side) continue;
      const key = positionKey(ply.fenBefore);
      const entry = answers.get(key) ?? { fen: ply.fenBefore, moves: new Set<string>() };
      entry.moves.add(ply.san);
      answers.set(key, entry);
    }
  }
  return [...answers.values()]
    .filter((entry) => entry.moves.size > 1)
    .map((entry) => ({ fen: entry.fen, moves: [...entry.moves] }));
}

/** Jumlah langkah awal yang sama dengan salah satu varian yang sudah dikuasai. */
export function sharedPrefix(line: Line, known: readonly Line[]): number {
  let best = 0;
  for (const other of known) {
    if (other.id === line.id) continue;
    let i = 0;
    while (i < line.plies.length && i < other.plies.length && line.plies[i].san === other.plies[i].san) i++;
    best = Math.max(best, i);
  }
  // Sisakan minimal satu langkah pengguna untuk dilatih.
  const lastUser = line.plies.map((ply) => ply.color === line.side).lastIndexOf(true);
  return Math.min(best, Math.max(lastUser, 0));
}
