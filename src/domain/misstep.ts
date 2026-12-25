/** Soal Salah Langkah: lawan keluar dari teori dengan langkah yang wajar tetapi keliru. */
export interface Misstep {
  id: string;
  /** Varian asal, misalnya `italia/pianissimo`. */
  line: string;
  /** Posisi sebelum lawan melangkah. */
  fen: string;
  /** Langkah keliru lawan, dalam bentuk asal-tujuan. */
  slip: string;
  /** Langkah pemain dan balasan lawan bergantian, dimulai dari pemain. */
  solution: string[];
  theme: Theme;
  /** Langkah teori yang seharusnya dimainkan lawan. */
  book: string[];
}

/** Selisih materi setelah garis terbaik, dibanding sebelum lawan keliru. */
export type Theme = 'besar' | 'perwira' | 'materi' | 'pion' | 'posisi';

export const THEME_TEXT: Record<Theme, string> = {
  besar: 'Kamu untung materi besar.',
  perwira: 'Kamu untung setara satu perwira.',
  materi: 'Kamu untung setara dua pion.',
  pion: 'Kamu untung satu pion dan memegang inisiatif.',
  posisi: 'Materinya tidak berubah, tetapi posisimu jauh lebih baik.',
};

export const misstepCourse = (item: Misstep) => item.line.split('/')[0];

/** Soal yang belum terpecahkan lebih dulu, lalu ulang yang sudah. */
export function orderMissteps(
  items: readonly Misstep[],
  solved: readonly string[],
  shuffle: <T>(items: readonly T[]) => T[],
): Misstep[] {
  const done = new Set(solved);
  return [...shuffle(items.filter((item) => !done.has(item.id))), ...shuffle(items.filter((item) => done.has(item.id)))];
}
