import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { FILES, isDark } from '../domain/coords';
import type { Side } from '../domain/types';
import { Arrow, type BoardArrow } from './Board';

interface SquareGridProps {
  orientation: Side;
  label: string;
  onPick?: (square: string) => void;
  /** Huruf dan angka di tepi papan. */
  edges?: boolean;
  /** Kelas tambahan untuk satu petak. */
  classOf?: (square: string) => string;
  /** Tulisan di dalam petak. */
  textOf?: (square: string) => ReactNode;
  arrows?: readonly BoardArrow[];
  /** Sebut nama petak ke pembaca layar. Dimatikan saat namanya justru yang ditanyakan. */
  named?: boolean;
}

const at = (col: number, row: number, orientation: Side) =>
  orientation === 'w' ? `${FILES[col]}${8 - row}` : `${FILES[7 - col]}${row + 1}`;

/** Papan tanpa bidak untuk latihan koordinat. */
export function SquareGrid({ orientation, label, onPick, edges = false, classOf, textOf, arrows = [], named = true }: SquareGridProps) {
  const root = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState({ col: 3, row: 4 });

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    const col = Math.min(7, Math.max(0, cursor.col + step[0]));
    const row = Math.min(7, Math.max(0, cursor.row + step[1]));
    setCursor({ col, row });
    root.current?.querySelectorAll<HTMLElement>('.square')[row * 8 + col]?.focus();
  };

  return (
    <div
      ref={root}
      className={onPick ? 'board grid-board active' : 'board grid-board'}
      role="group"
      aria-label={label}
      onKeyDown={onPick ? onKeyDown : undefined}
    >
      <div className="squares">
        {Array.from({ length: 64 }, (_, index) => {
          const col = index % 8;
          const row = Math.floor(index / 8);
          const square = at(col, row, orientation);
          const className = `square ${isDark(square) ? 'dark' : 'light'} ${classOf?.(square) ?? ''}`;
          const content = (
            <>
              {edges && col === 0 && <span className="coord rank">{square[1]}</span>}
              {edges && row === 7 && <span className="coord file">{square[0]}</span>}
              {textOf && <span className="square-text">{textOf(square)}</span>}
            </>
          );
          if (!onPick) {
            return (
              <span key={square} className={className}>
                {content}
              </span>
            );
          }
          return (
            <button
              key={square}
              type="button"
              className={className}
              tabIndex={cursor.col === col && cursor.row === row ? 0 : -1}
              aria-label={named ? square : `Petak ke-${col + 1} dari kiri, ke-${8 - row} dari bawah`}
              onClick={() => {
                setCursor({ col, row });
                onPick(square);
              }}
            >
              {content}
            </button>
          );
        })}
      </div>
      {arrows.map((arrow) => (
        <Arrow key={`${arrow.from}${arrow.to}`} {...arrow} orientation={orientation} />
      ))}
    </div>
  );
}

/** Papan kecil yang menunjukkan letak satu wilayah. */
export function AreaMark({ squares, orientation }: { squares: readonly string[]; orientation: Side }) {
  const chosen = new Set(squares);
  return (
    <svg className="area-mark" viewBox="0 0 8 8" aria-hidden="true">
      {Array.from({ length: 64 }, (_, index) => {
        const square = at(index % 8, Math.floor(index / 8), orientation);
        return (
          <rect
            key={square}
            x={index % 8}
            y={Math.floor(index / 8)}
            width="1.02"
            height="1.02"
            className={`${isDark(square) ? 'dark' : 'light'}${chosen.has(square) ? ' in' : ''}`}
          />
        );
      })}
    </svg>
  );
}
