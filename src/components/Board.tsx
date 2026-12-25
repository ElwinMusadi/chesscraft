import { Chess, type Square } from 'chess.js';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Side } from '../domain/types';
import { Piece, PIECE_NAMES, type PieceKind } from './Piece';

export interface BoardMove {
  from: string;
  to: string;
  promotion?: string;
  san: string;
}

interface Placed {
  id: number;
  kind: PieceKind;
  color: Side;
  square: string;
}

export interface BoardArrow {
  from: string;
  to: string;
  tone?: 'bad';
}

interface BoardProps {
  fen: string;
  orientation?: Side;
  /** Sisi yang boleh digerakkan. `null` membuat papan hanya bisa dilihat. */
  movable?: Side | 'both' | null;
  onMove?: (move: BoardMove) => void;
  /** Bidak sendiri dibawa ke petak yang tidak sah. Tanpa ini, percobaannya diabaikan. */
  onMiss?: (move: { from: string; to: string }) => void;
  lastMove?: { from: string; to: string } | null;
  arrow?: { from: string; to: string } | null;
  /** Beberapa panah sekaligus, yang terakhir digambar paling atas. */
  arrows?: BoardArrow[];
  markSquare?: string | null;
  wrongSquare?: string | null;
  /** Petak yang diwarnai sebagai petunjuk. */
  zone?: readonly string[];
  /** Huruf dan angka di tepi papan. */
  edges?: boolean;
  /** Titik di petak tujuan yang sah. */
  hints?: boolean;
  label?: string;
}

const FILES = 'abcdefgh';
const PROMOTIONS: PieceKind[] = ['q', 'r', 'b', 'n'];

function readPieces(fen: string): Omit<Placed, 'id'>[] {
  const result: Omit<Placed, 'id'>[] = [];
  fen
    .split(' ')[0]
    .split('/')
    .forEach((row, rowIndex) => {
      let file = 0;
      for (const char of row) {
        if (/\d/.test(char)) file += Number(char);
        else {
          result.push({
            kind: char.toLowerCase() as PieceKind,
            color: char === char.toUpperCase() ? 'w' : 'b',
            square: `${FILES[file]}${8 - rowIndex}`,
          });
          file++;
        }
      }
    });
  return result;
}

let nextId = 1;

/** Cocokkan bidak lama dengan posisi baru, supaya bidak yang sama bergeser, bukan muncul ulang. */
function matchPieces(before: Placed[], fen: string): Placed[] {
  const pool = [...before];
  const take = (test: (piece: Placed) => boolean) => {
    const index = pool.findIndex(test);
    return index < 0 ? undefined : pool.splice(index, 1)[0];
  };
  const wanted = readPieces(fen);
  const placed: (Placed | null)[] = wanted.map((piece) => {
    const same = take((old) => old.square === piece.square && old.kind === piece.kind && old.color === piece.color);
    return same ?? null;
  });
  return wanted.map((piece, index) => {
    const kept = placed[index];
    if (kept) return kept;
    const moved =
      take((old) => old.kind === piece.kind && old.color === piece.color) ??
      take((old) => old.color === piece.color && old.kind === 'p' && piece.kind !== 'p');
    return { ...piece, id: moved?.id ?? nextId++ };
  });
}

function squareToCell(square: string, orientation: Side): { col: number; row: number } {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  return orientation === 'w' ? { col: file, row: 7 - rank } : { col: 7 - file, row: rank };
}

function cellToSquare(col: number, row: number, orientation: Side): string {
  return orientation === 'w' ? `${FILES[col]}${8 - row}` : `${FILES[7 - col]}${row + 1}`;
}

export function Board({
  fen,
  orientation = 'w',
  movable = null,
  onMove,
  onMiss,
  lastMove,
  arrow,
  arrows = [],
  markSquare,
  wrongSquare,
  zone,
  edges = true,
  hints = true,
  label = 'Papan catur',
}: BoardProps) {
  const root = useRef<HTMLDivElement>(null);
  const memory = useRef<{ fen: string; pieces: Placed[] }>({ fen: '', pieces: [] });
  const pieces = useMemo(() => {
    if (memory.current.fen !== fen) memory.current = { fen, pieces: matchPieces(memory.current.pieces, fen) };
    return memory.current.pieces;
  }, [fen]);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const turn = chess.turn();
  const active = Boolean(onMove) && (movable === 'both' || movable === turn);
  const bySquare = useMemo(() => new Map(pieces.map((piece) => [piece.square, piece])), [pieces]);

  const [selected, setSelected] = useState<string | null>(null);
  const [cursor, setCursor] = useState(orientation === 'w' ? 'e2' : 'e7');
  const [drag, setDrag] = useState<{ square: string; x: number; y: number; over: string | null } | null>(null);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);
  const press = useRef<{ square: string; x: number; y: number; wasSelected: boolean } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    setSelected(null);
    setDrag(null);
    setPromotion(null);
    press.current = null;
  }, [fen, active]);

  const targets = useMemo(() => {
    if (!selected || !active || !hints) return new Map<string, boolean>();
    return new Map(
      chess.moves({ square: selected as Square, verbose: true }).map((move) => [move.to as string, Boolean(move.captured)]),
    );
  }, [chess, selected, active, hints]);

  const canPick = (square: string) => active && bySquare.get(square)?.color === turn;

  const tryMove = (from: string, to: string, promote?: string): boolean => {
    const options = chess.moves({ square: from as Square, verbose: true }).filter((move) => move.to === to);
    if (!options.length) return false;
    if (options[0].promotion && !promote) {
      setPromotion({ from, to });
      return true;
    }
    const move = options.find((option) => option.promotion === promote) ?? options[0];
    setSelected(null);
    setPromotion(null);
    onMove?.({ from, to, san: move.san, ...(move.promotion ? { promotion: move.promotion } : {}) });
    return true;
  };

  /** Petak bidak sendiri berarti ganti pilihan, bukan tujuan yang keliru. */
  const miss = (from: string, to: string) => {
    if (!onMiss || canPick(to)) return false;
    setSelected(null);
    onMiss({ from, to });
    return true;
  };

  const choose = (square: string) => {
    if (!active || promotion) return;
    setCursor(square);
    if (selected && selected !== square && (tryMove(selected, square) || miss(selected, square))) return;
    setSelected(canPick(square) && selected !== square ? square : null);
  };

  const squareAt = (clientX: number, clientY: number): string | null => {
    const box = root.current?.getBoundingClientRect();
    if (!box) return null;
    const col = Math.floor(((clientX - box.left) / box.width) * 8);
    const row = Math.floor(((clientY - box.top) / box.height) * 8);
    return col < 0 || col > 7 || row < 0 || row > 7 ? null : cellToSquare(col, row, orientation);
  };

  const onPointerDown = (event: PointerEvent, square: string) => {
    suppressClick.current = false;
    if (event.button !== 0 || !canPick(square) || promotion) return;
    press.current = { square, x: event.clientX, y: event.clientY, wasSelected: selected === square };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    const start = press.current;
    if (!start) return;
    if (!drag && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5) return;
    const box = root.current!.getBoundingClientRect();
    if (selected !== start.square) setSelected(start.square);
    setDrag({
      square: start.square,
      x: ((event.clientX - box.left) / box.width) * 8 - 0.5,
      y: ((event.clientY - box.top) / box.height) * 8 - 0.5,
      over: squareAt(event.clientX, event.clientY),
    });
  };

  const onPointerUp = (event: PointerEvent) => {
    const start = press.current;
    press.current = null;
    if (!start || !drag) return;
    suppressClick.current = true;
    setDrag(null);
    const target = squareAt(event.clientX, event.clientY);
    if (target && target !== start.square && (tryMove(start.square, target) || miss(start.square, target))) return;
    setSelected(null);
  };

  const cancelPress = () => {
    press.current = null;
    setDrag(null);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (event.key === 'Escape') {
      setSelected(null);
      setPromotion(null);
      return;
    }
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const { col, row } = squareToCell(cursor, orientation);
    const next = cellToSquare(
      Math.min(7, Math.max(0, col + step[0])),
      Math.min(7, Math.max(0, row + step[1])),
      orientation,
    );
    setCursor(next);
    root.current?.querySelector<HTMLElement>(`[data-square="${next}"]`)?.focus();
  };

  const checkSquare = chess.inCheck()
    ? pieces.find((piece) => piece.kind === 'k' && piece.color === turn)?.square
    : undefined;

  const cells = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const square = cellToSquare(col, row, orientation);
      const piece = bySquare.get(square);
      const dark = (FILES.indexOf(square[0]) + Number(square[1])) % 2 === 1;
      const target = targets.get(square);
      const classes = ['square', dark ? 'dark' : 'light'];
      if (lastMove && (lastMove.from === square || lastMove.to === square)) classes.push('last');
      if (selected === square) classes.push('selected');
      if (markSquare === square) classes.push('mark');
      if (wrongSquare === square) classes.push('wrong');
      if (zone?.includes(square)) classes.push('zone');
      if (checkSquare === square) classes.push('check');
      if (drag?.over === square && target !== undefined) classes.push('over');
      if (target !== undefined) classes.push(target ? 'capture' : 'target');
      cells.push(
        <button
          key={square}
          type="button"
          className={classes.join(' ')}
          data-square={square}
          tabIndex={active && cursor === square ? 0 : -1}
          aria-label={`${edges ? square : `Petak ke-${col + 1} dari kiri, ke-${8 - row} dari bawah`}${piece ? `, ${PIECE_NAMES[piece.kind]} ${piece.color === 'w' ? 'putih' : 'hitam'}` : ', kosong'}`}
          aria-pressed={selected === square || undefined}
          onPointerDown={(event) => onPointerDown(event, square)}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={cancelPress}
          onClick={() => {
            if (suppressClick.current) suppressClick.current = false;
            else choose(square);
          }}
        >
          {edges && col === 0 && <span className="coord rank">{square[1]}</span>}
          {edges && row === 7 && <span className="coord file">{square[0]}</span>}
        </button>,
      );
    }
  }

  return (
    <div
      ref={root}
      className={`board${active ? ' active' : ''}${drag ? ' dragging' : ''}`}
      role="group"
      aria-label={label}
      onKeyDown={onKeyDown}
    >
      <div className="squares">{cells}</div>
      {pieces.map((piece) => {
        const cell = squareToCell(piece.square, orientation);
        const held = drag?.square === piece.square;
        const col = held ? drag.x : cell.col;
        const row = held ? drag.y : cell.row;
        return (
          <div
            key={piece.id}
            className={`placed${held ? ' held' : ''}`}
            style={{ transform: `translate(${col * 100}%, ${row * 100}%)` }}
          >
            <Piece kind={piece.kind} color={piece.color} />
          </div>
        );
      })}
      {(arrow ? [...arrows, arrow] : arrows).map((item: BoardArrow) => (
        <Arrow key={`${item.from}${item.to}`} from={item.from} to={item.to} tone={item.tone} orientation={orientation} />
      ))}
      {promotion && (
        <div className="promotion" role="dialog" aria-label="Pilih bidak promosi">
          {PROMOTIONS.map((kind) => (
            <button
              key={kind}
              type="button"
              autoFocus={kind === 'q'}
              aria-label={`Promosi menjadi ${PIECE_NAMES[kind]}`}
              onClick={() => tryMove(promotion.from, promotion.to, kind)}
            >
              <Piece kind={kind} color={turn} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Arrow({ from, to, tone, orientation }: BoardArrow & { orientation: Side }) {
  const start = squareToCell(from, orientation);
  const end = squareToCell(to, orientation);
  const x1 = start.col + 0.5;
  const y1 = start.row + 0.5;
  const x2 = end.col + 0.5;
  const y2 = end.row + 0.5;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const tip = length - 0.12;
  return (
    <svg className={tone ? `arrow arrow-${tone}` : 'arrow'} viewBox="0 0 8 8" aria-hidden="true">
      <path
        transform={`translate(${x1} ${y1}) rotate(${angle})`}
        d={`M0.3 -0.09 H${tip - 0.38} V-0.27 L${tip} 0 L${tip - 0.38} 0.27 V0.09 H0.3 Z`}
      />
    </svg>
  );
}

/** Diagram diam untuk katalog: tanpa tombol, murah dirender berulang kali. */
export function Diagram({ fen, orientation = 'w', label }: { fen: string; orientation?: Side; label: string }) {
  const pieces = useMemo(() => readPieces(fen), [fen]);
  return (
    <div className="board diagram" role="img" aria-label={label}>
      <div className="squares">
        {Array.from({ length: 64 }, (_, index) => (
          <span key={index} className={`square ${(Math.floor(index / 8) + index) % 2 ? 'dark' : 'light'}`} />
        ))}
      </div>
      {pieces.map((piece) => {
        const { col, row } = squareToCell(piece.square, orientation);
        return (
          <div key={piece.square} className="placed" style={{ transform: `translate(${col * 100}%, ${row * 100}%)` }}>
            <Piece kind={piece.kind} color={piece.color} />
          </div>
        );
      })}
    </div>
  );
}
