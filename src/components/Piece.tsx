import type { Side } from '../domain/types';

/**
 * Set bidak buatan sendiri untuk ChessCraft: siluet datar dengan alas yang sama,
 * seperti dipotong dari satu lembar bahan.
 */
export type PieceKind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export const PIECE_NAMES: Record<PieceKind, string> = {
  p: 'pion',
  n: 'kuda',
  b: 'gajah',
  r: 'benteng',
  q: 'menteri',
  k: 'raja',
};

function Shape({ kind }: { kind: PieceKind }) {
  switch (kind) {
    case 'p':
      return (
        <>
          <path d="M25 29 H35 C35 37 40 41 42 47 H18 C20 41 25 37 25 29 Z" />
          <circle cx="30" cy="21" r="8.5" />
        </>
      );
    case 'r':
      return (
        <>
          <path d="M16 11 H23 V16 H27 V11 H33 V16 H37 V11 H44 V22 L39 27 V39 L43 47 H17 L21 39 V27 L16 22 Z" />
          <path className="detail" d="M21 27 H39" />
        </>
      );
    case 'n':
      return (
        <>
          <path d="M18 47 C18 37 28 34 28 27.5 L20.5 31 C16.5 32.5 12.5 30 12.5 26.5 C12.5 24.5 14 23 15.5 21 L23 11.5 L23.5 6 L29.5 10 C40 11.5 45.5 20 45.5 32 C45.5 39 43 42 43 47 Z" />
          <path className="detail" d="M34 16 C38.5 20 40 26 39 34" />
          <circle className="dot" cx="24.5" cy="18.5" r="1.9" />
        </>
      );
    case 'b':
      return (
        <>
          <path d="M30 10 C38 16 42.5 23 42.5 29 C42.5 34 39 37 36 39 L41 47 H19 L24 39 C21 37 17.5 34 17.5 29 C17.5 23 22 16 30 10 Z" />
          <circle cx="30" cy="8" r="3.2" />
          <path className="detail" d="M33 18 L27 27 M24 39 H36" />
        </>
      );
    case 'q':
      return (
        <>
          <path d="M11 17 L20 28 L22 11 L30 25 L38 11 L40 28 L49 17 L43 47 H17 Z" />
          <circle cx="11" cy="15" r="3" />
          <circle cx="22" cy="9.5" r="3" />
          <circle cx="38" cy="9.5" r="3" />
          <circle cx="49" cy="15" r="3" />
          <path className="detail" d="M18.5 39 H41.5" />
        </>
      );
    case 'k':
      return (
        <>
          <path d="M27.5 4 H32.5 V8 H37 V13 H32.5 V19 H27.5 V13 H23 V8 H27.5 Z" />
          <path d="M14 19 H46 L41 47 H19 Z" />
          <path className="detail" d="M17.5 27 H42.5 M19.5 39 H40.5" />
        </>
      );
  }
}

export function Piece({ kind, color }: { kind: PieceKind; color: Side }) {
  return (
    <svg className={`piece piece-${color}`} viewBox="0 0 60 60" aria-hidden="true" focusable="false">
      <Shape kind={kind} />
      <rect x="14" y="47" width="32" height="7" rx="2" />
    </svg>
  );
}
