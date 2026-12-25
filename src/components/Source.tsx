import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAllCourses } from '../domain/library';
import { useApp } from '../domain/store';
import type { Course, Line } from '../domain/types';

export interface Source {
  value: string;
  set: (value: string) => void;
  courses: Course[];
  /** Kursus yang masuk pilihan saat ini. */
  chosen: Course[];
  lines: Line[];
  studied: Line[];
}

/**
 * Bahan latihan: varian yang sudah dipelajari, semua pembukaan, atau satu kursus.
 * Halaman pembukaan mengisinya lewat `?dari=slug`.
 */
export function useSource(): Source {
  const [params] = useSearchParams();
  const progress = useApp((state) => state.lines);
  const courses = useAllCourses();
  const studied = useMemo(
    () => courses.flatMap((course) => course.lines).filter((line) => (progress[line.id]?.copies ?? 0) > 0),
    [courses, progress],
  );
  const asked = params.get('dari');
  const [value, set] = useState(() =>
    asked && courses.some((course) => course.slug === asked) ? asked : studied.length ? 'mine' : 'all',
  );
  return useMemo(() => {
    const known = new Set(studied.map((line) => line.id.split('/')[0]));
    const chosen = courses.filter((course) => value === 'all' || (value === 'mine' ? known.has(course.slug) : course.slug === value));
    const lines = value === 'mine' ? studied : chosen.flatMap((course) => course.lines);
    return { value, set, courses, chosen, lines, studied };
  }, [value, courses, studied]);
}

export function SourceField({ source, label = 'Bahan latihan' }: { source: Source; label?: string }) {
  const count = source.studied.length;
  return (
    <label className="field">
      <span>{label}</span>
      <select value={source.value} onChange={(event) => source.set(event.target.value)}>
        <option value="mine" disabled={!count}>
          {count ? `Yang sudah kupelajari (${count} varian)` : 'Yang sudah kupelajari (belum ada)'}
        </option>
        <option value="all">Semua pembukaan</option>
        {source.courses.map((course) => (
          <option key={course.slug} value={course.slug}>
            {course.name}
          </option>
        ))}
      </select>
    </label>
  );
}
