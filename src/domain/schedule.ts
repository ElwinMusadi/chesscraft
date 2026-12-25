/** Jarak ulasan dalam hari. Setiap ulasan bersih naik satu anak tangga. */
export const INTERVALS = [1, 3, 7, 16, 35, 90] as const;

export interface LineProgress {
  /** Lembar yang sudah selesai: 0 belum mulai, 1 putih, 2 kuning, 3 merah muda. */
  copies: 0 | 1 | 2 | 3;
  step: number;
  /** Tanggal lokal ulasan berikutnya (YYYY-MM-DD), hanya terisi kalau copies = 3. */
  due: string | null;
  runs: number;
  cleanRuns: number;
}

export const EMPTY_PROGRESS: LineProgress = { copies: 0, step: 0, due: null, runs: 0, cleanRuns: 0 };

/** Tanggal lokal, bukan UTC: "besok" harus berarti besok bagi pemain. */
export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(day: string, amount: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return dayKey(new Date(year, month - 1, date + amount));
}

export function isDue(progress: LineProgress | undefined, today: string): boolean {
  return progress?.copies === 3 && progress.due !== null && progress.due <= today;
}

export function finishSheet(
  before: LineProgress,
  sheet: 'white' | 'yellow' | 'pink' | 'review',
  clean: boolean,
  today: string,
): LineProgress {
  const next: LineProgress = {
    ...before,
    runs: before.runs + 1,
    cleanRuns: before.cleanRuns + (clean ? 1 : 0),
  };
  if (sheet === 'white') return { ...next, copies: Math.max(before.copies, 1) as LineProgress['copies'] };
  if (sheet === 'yellow') return { ...next, copies: Math.max(before.copies, 2) as LineProgress['copies'] };
  if (sheet === 'pink') {
    if (!clean || before.copies === 3) return next;
    return { ...next, copies: 3, step: 0, due: addDays(today, INTERVALS[0]) };
  }
  // Ulasan yang belum jatuh tempo hanya latihan tambahan, jadwalnya tetap.
  if (!isDue(before, today)) return next;
  if (!clean) return { ...next, step: 0, due: today };
  const step = Math.min(before.step + 1, INTERVALS.length - 1);
  return { ...next, step, due: addDays(today, INTERVALS[step]) };
}

/** Hari berturut-turut berlatih. Hari ini belum latihan tidak langsung memutus rantai. */
export function streak(days: Record<string, number>, today: string): number {
  let cursor = days[today] ? today : addDays(today, -1);
  let count = 0;
  while (days[cursor]) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function nextSheet(progress: LineProgress | undefined): 'white' | 'yellow' | 'pink' | 'review' {
  return (['white', 'yellow', 'pink', 'review'] as const)[progress?.copies ?? 0];
}
