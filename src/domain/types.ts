export type Side = 'w' | 'b';
export type Level = 'dasar' | 'menengah' | 'lanjut';

/** Sumber varian: PGN biasa, komentar di dalam kurung kurawal. */
export interface LineSource {
  id: string;
  name: string;
  summary: string;
  pgn: string;
}

export interface OpeningSource {
  slug: string;
  name: string;
  side: Side;
  level: Level;
  /** Langkah yang menentukan posisi khas pembukaan, dipakai untuk diagram katalog. */
  signature: string;
  summary: string;
  ideas: string[];
  lines: LineSource[];
}

export interface Ply {
  san: string;
  from: string;
  to: string;
  promotion?: string;
  color: Side;
  /** Nomor langkah penuh, mulai dari 1. */
  number: number;
  fenBefore: string;
  fenAfter: string;
  comment?: string;
}

export interface Line {
  id: string;
  name: string;
  summary: string;
  side: Side;
  plies: Ply[];
}

export interface Course {
  slug: string;
  name: string;
  side: Side;
  lines: Line[];
}

/** Lembar tempat varian sedang ditulis. */
export type Sheet = 'white' | 'yellow' | 'pink' | 'review';
