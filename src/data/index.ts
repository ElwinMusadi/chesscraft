import type { OpeningSource } from '../domain/types';
import { BLACK_OPENINGS } from './black';
import { MORE_BLACK_OPENINGS } from './more-black';
import { MORE_WHITE_OPENINGS } from './more-white';
import { WHITE_OPENINGS } from './white';

export const OPENINGS: OpeningSource[] = [
  ...WHITE_OPENINGS,
  ...MORE_WHITE_OPENINGS,
  ...BLACK_OPENINGS,
  ...MORE_BLACK_OPENINGS,
];

export function findOpening(slug: string | undefined): OpeningSource | undefined {
  return OPENINGS.find((opening) => opening.slug === slug);
}
