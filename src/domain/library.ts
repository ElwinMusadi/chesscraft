import { useMemo } from 'react';
import { findOpening, OPENINGS } from '../data';
import { compileOpening, compileTree } from './course';
import { buildTheory, dissect, findPunishment, type Finding, type Punishment } from './dissect';
import { gamePlies, type SavedGame } from './games';
import type { Misstep } from './misstep';
import { buildPlies, parsePgn, positionKey, treeToPaths } from './pgn';
import { dayKey, isDue } from './schedule';
import { getState, useApp, type AppState, type CustomCourse } from './store';
import type { Course, Line, Ply } from './types';

const customCache = new WeakMap<CustomCourse, Course>();

export function compileCustom(custom: CustomCourse): Course {
  let course = customCache.get(custom);
  if (!course) {
    course = compileTree(custom.slug, custom.name, custom.side, custom.tree);
    customCache.set(custom, course);
  }
  return course;
}

export function findCourse(slug: string | undefined, state: AppState = getState()): Course | null {
  const opening = findOpening(slug);
  if (opening) return compileOpening(opening);
  const custom = state.custom.find((item) => item.slug === slug);
  return custom ? compileCustom(custom) : null;
}

export function useCourse(slug: string | undefined): Course | null {
  const custom = useApp((state) => state.custom.find((item) => item.slug === slug));
  return useMemo(() => {
    const opening = findOpening(slug);
    if (opening) return compileOpening(opening);
    return custom ? compileCustom(custom) : null;
  }, [slug, custom]);
}

export function findLine(lineId: string, state: AppState = getState()): Line | null {
  return findCourse(lineId.split('/')[0], state)?.lines.find((line) => line.id === lineId) ?? null;
}

/** Semua kursus yang bisa dilatih, bawaan maupun buatan sendiri. */
export function useAllCourses(): Course[] {
  const custom = useApp((state) => state.custom);
  return useMemo(
    () => [...OPENINGS.map(compileOpening), ...custom.map(compileCustom)].filter((course) => course.lines.length > 0),
    [custom],
  );
}

export interface QueueItem {
  course: Course;
  line: Line;
}

/** Varian yang jatuh tempo hari ini, yang paling lama menunggu lebih dulu. */
export function dueLines(state: AppState, today = dayKey(new Date())): QueueItem[] {
  return Object.entries(state.lines)
    .filter(([, progress]) => isDue(progress, today))
    .sort(([, a], [, b]) => (a.due! < b.due! ? -1 : a.due! > b.due! ? 1 : 0))
    .flatMap(([id]) => {
      const course = findCourse(id.split('/')[0], state);
      const line = course?.lines.find((item) => item.id === id);
      return course && line ? [{ course, line }] : [];
    });
}

let positionIndex: Map<string, Set<string>> | null = null;

/** Pembukaan yang pernah melewati posisi ini, termasuk lewat transposisi. */
export function openingsThrough(fen: string): Set<string> {
  if (!positionIndex) {
    positionIndex = new Map();
    for (const opening of OPENINGS) {
      for (const line of compileOpening(opening).lines) {
        for (const ply of line.plies) {
          const key = positionKey(ply.fenAfter);
          const slugs = positionIndex.get(key) ?? new Set<string>();
          slugs.add(opening.slug);
          positionIndex.set(key, slugs);
        }
      }
    }
  }
  return positionIndex.get(positionKey(fen)) ?? new Set();
}

let signatures: Map<string, string[]> | null = null;

/** Posisi khas setiap pembukaan bawaan, tempat sebuah partai mulai bisa disebut pembukaan itu. */
export function signatureIndex(): Map<string, string[]> {
  if (!signatures) {
    signatures = new Map();
    for (const opening of OPENINGS) {
      const [path] = treeToPaths(parsePgn(opening.signature));
      const key = positionKey(buildPlies(path).at(-1)!.fenAfter);
      signatures.set(key, [...(signatures.get(key) ?? []), opening.slug]);
    }
  }
  return signatures;
}

export interface Dissected {
  game: SavedGame;
  plies: Ply[];
  finding: Finding | null;
  punishment: Punishment | null;
  /** Kursus dan varian terdekat, untuk menyebut nama pembukaannya. */
  course: Course | null;
  line: Line | null;
  title: string | null;
}

/** Bedah semua partai terhadap kursus bawaan dan buatan sendiri. */
export function dissectAll(
  games: readonly SavedGame[],
  courses: readonly Course[],
  mine: (slug: string) => boolean,
  missteps: readonly Misstep[],
): Dissected[] {
  const theories = { w: buildTheory(courses, 'w'), b: buildTheory(courses, 'b') };
  const familiar = { mine, signatures: signatureIndex() };
  const lines = new Map(courses.flatMap((course) => course.lines.map((line) => [line.id, { course, line }] as const)));
  return games.map((game) => {
    const plies = gamePlies(game);
    const finding = dissect(plies, theories[game.side], familiar);
    const punishment = findPunishment(plies, finding, game.side, missteps);
    // Sebelum pembukaannya jelas, menyebut salah satu kursus hanya akan menyesatkan.
    const id = !finding || finding.kind === 'uncovered' ? undefined : 'lineId' in finding ? finding.lineId : finding.taught[0].lineId;
    const near = id ? lines.get(punishment?.item.line ?? id) : undefined;
    return {
      game,
      plies,
      finding,
      punishment,
      course: near?.course ?? null,
      line: near?.line ?? null,
      title: near ? `${near.course.name}, ${near.line.name}` : null,
    };
  });
}

export function useDissected(games: readonly SavedGame[], missteps: readonly Misstep[]): Dissected[] {
  const courses = useAllCourses();
  const progress = useApp((state) => state.lines);
  const custom = useApp((state) => state.custom);
  return useMemo(() => {
    const mine = new Set([
      ...custom.map((course) => course.slug),
      ...Object.entries(progress).flatMap(([id, line]) => (line.copies > 0 ? [id.split('/')[0]] : [])),
    ]);
    return dissectAll(games, courses, (slug) => mine.has(slug), missteps);
  }, [games, courses, progress, custom, missteps]);
}
