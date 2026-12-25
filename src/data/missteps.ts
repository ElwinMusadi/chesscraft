import type { Misstep } from '../domain/misstep';
import items from './missteps.json';

/** Dibuat dari varian ChessCraft sendiri: setiap jawaban sudah diperiksa Stockfish sebagai satu-satunya yang jelas menang. */
export const MISSTEPS = items as Misstep[];
