import { Chess, validateFen } from 'chess.js';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Board } from '../components/Board';
import { numbered } from '../components/Catalog';
import { START_FEN } from '../domain/pgn';
import { play } from '../domain/sound';
import type { Side } from '../domain/types';
import { useEngine } from '../engine/useEngine';

export function PlayPage() {
  const [params] = useSearchParams();
  const requested = params.get('fen');
  const startFen = requested && validateFen(requested).ok ? requested : START_FEN;
  const initialSide: Side = params.get('sisi') === 'b' ? 'b' : 'w';
  return <Game key={`${startFen}-${initialSide}`} startFen={startFen} initialSide={initialSide} />;
}

function Game({ startFen, initialSide }: { startFen: string; initialSide: Side }) {
  const [side, setSide] = useState<Side>(initialSide);
  const [moves, setMoves] = useState<string[]>([]);
  const [resigned, setResigned] = useState(false);
  const ask = useEngine();

  // Dibangun ulang dari daftar langkah supaya aturan pengulangan posisi tetap terhitung.
  const game = useMemo(() => {
    const chess = new Chess(startFen);
    for (const move of moves) chess.move(move);
    const history = chess.history({ verbose: true });
    return { chess, fen: chess.fen(), last: history.at(-1) ?? null, over: chess.isGameOver() };
  }, [startFen, moves]);

  const over = game.over || resigned;
  const myTurn = game.chess.turn() === side;

  useEffect(() => {
    if (over || myTurn) return;
    let stale = false;
    void ask(game.fen).then(({ move }) => {
      if (stale || !move) return;
      play('move');
      setMoves((list) => [...list, move]);
    });
    return () => {
      stale = true;
    };
  }, [ask, game.fen, myTurn, over]);

  const result = (() => {
    if (resigned) return 'Kamu menyerah.';
    if (game.chess.isCheckmate()) return myTurn ? 'Skakmat. Komputer menang.' : 'Skakmat. Kamu menang.';
    if (game.chess.isStalemate()) return 'Remis karena pat.';
    if (game.chess.isThreefoldRepetition()) return 'Remis karena posisi berulang tiga kali.';
    if (game.chess.isInsufficientMaterial()) return 'Remis, bidak tidak cukup untuk mat.';
    if (game.chess.isDraw()) return 'Remis karena aturan 50 langkah.';
    return null;
  })();

  const restart = () => {
    setMoves([]);
    setResigned(false);
  };

  const sans = game.chess.history();
  return (
    <div className="page play">
      <Board
        fen={game.fen}
        orientation={side}
        movable={over || !myTurn ? null : side}
        lastMove={game.last}
        label="Papan lawan komputer"
        onMove={(move) => {
          play('move');
          setMoves([...moves, move.from + move.to + (move.promotion ?? '')]);
        }}
      />
      <div className="play-side">
        <h1>Lawan komputer</h1>
        <p>
          {startFen === START_FEN
            ? 'Partai penuh dari posisi awal.'
            : 'Partai dimulai dari ujung varianmu. Uji apakah kamu paham rencananya, bukan hanya langkahnya.'}
        </p>
        <p className="status" role="status">
          {result ?? (myTurn ? 'Giliranmu.' : 'Komputer berpikir.')}
        </p>
        {sans.length > 0 && <p className="ink-moves">{describeMoves(startFen, sans)}</p>}
        <div className="row">
          {!over && (
            <button
              type="button"
              className="button quiet"
              disabled={moves.length < 2 || !myTurn}
              onClick={() => setMoves(moves.slice(0, -2))}
            >
              Batalkan langkah
            </button>
          )}
          {!over && moves.length > 0 && (
            <button type="button" className="button quiet" onClick={() => setResigned(true)}>
              Menyerah
            </button>
          )}
          <button type="button" className={over ? 'button' : 'button quiet'} onClick={restart}>
            Ulang dari awal
          </button>
          <button
            type="button"
            className="button quiet"
            onClick={() => {
              setSide(side === 'w' ? 'b' : 'w');
              restart();
            }}
          >
            Tukar warna
          </button>
        </div>
      </div>
    </div>
  );
}

function describeMoves(startFen: string, sans: string[]): string {
  if (startFen === START_FEN) return numbered(sans);
  const [, turn, , , , number] = startFen.split(' ');
  let count = Number(number);
  let white = turn === 'w';
  return sans
    .map((san, index) => {
      const text = white ? `${count}. ${san}` : index === 0 ? `${count}... ${san}` : san;
      if (!white) count++;
      white = !white;
      return text;
    })
    .join(' ');
}
