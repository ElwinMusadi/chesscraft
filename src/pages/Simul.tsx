import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Board, Diagram, type BoardMove } from '../components/Board';
import { SourceField, useSource } from '../components/Source';
import { shuffle } from '../domain/blitz';
import { findCourse } from '../domain/library';
import { START_FEN } from '../domain/pgn';
import { isSimulOver, pickBoards, simulMove, startSimul, walk, type SimulBoard, type SimulState } from '../domain/simul';
import { play } from '../domain/sound';
import { recordMistake, recordSimul, useApp } from '../domain/store';

const SIZES = [3, 5, 8];

interface Pause {
  fen: string;
  lastMove: { from: string; to: string } | null;
  arrow: { from: string; to: string } | null;
  text: string;
  bad: boolean;
}

const openingName = (board: SimulBoard) => findCourse(board.line.id.split('/')[0])?.name ?? board.line.name;
const boardFen = (board: SimulBoard) => (board.ply ? board.line.plies[board.ply - 1].fenAfter : START_FEN);

export function Simul() {
  const best = useApp((state) => state.simulBest);
  const source = useSource();
  const [size, setSize] = useState(5);
  const [state, setState] = useState<SimulState | null>(null);
  const [pause, setPause] = useState<Pause | null>(null);
  const [record, setRecord] = useState(false);
  const table = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);

  const over = state ? isSimulOver(state) : false;
  const current = state?.boards[state.active];
  const won = state?.boards.filter((board) => board.status === 'won').length ?? 0;

  // Setelah melangkah, beri waktu melihat hasilnya, lalu pindah ke papan berikutnya.
  useEffect(() => {
    if (!pause) return;
    const timer = setTimeout(() => {
      setPause(null);
      setState((now) => now && walk(now));
    }, pause.bad ? 1900 : 520);
    return () => clearTimeout(timer);
  }, [pause]);

  // Papan baru dipasang ulang, jadi fokus papan ketik dikembalikan ke sana.
  useEffect(() => {
    if (pause || !refocus.current) return;
    refocus.current = false;
    table.current?.querySelector<HTMLElement>('.square[tabindex="0"]')?.focus();
  }, [pause, state?.active]);

  const start = () => {
    const boards = pickBoards(source.lines, size, shuffle);
    if (!boards.length) return;
    setPause(null);
    setRecord(false);
    setState(startSimul(boards));
  };

  const onMove = (move: BoardMove) => {
    if (!state || !current || pause) return;
    const expected = current.line.plies[current.ply];
    const next = simulMove(state, move);
    const fallen = next.boards[state.active].status === 'fallen';
    refocus.current = Boolean(table.current?.contains(document.activeElement));
    play(fallen ? 'wrong' : 'move');
    if (fallen) recordMistake(current.line.id, current.ply);
    setPause(
      fallen
        ? {
            fen: expected.fenBefore,
            lastMove: null,
            arrow: expected,
            text: `Papan ini jatuh. ${move.san} bukan variannya, yang benar ${expected.san}.`,
            bad: true,
          }
        : { fen: expected.fenAfter, lastMove: expected, arrow: null, text: 'Tepat. Lanjut ke papan berikutnya.', bad: false },
    );
    setState(next);
    if (isSimulOver(next)) {
      const total = next.boards.filter((board) => board.status === 'won').length;
      setRecord(total > best);
      recordSimul(total);
      play('done');
    }
  };

  if (!state) {
    return (
      <div className="page mode-start">
        <h1>Simultan</h1>
        <p className="lede">
          Kamu melayani beberapa papan sekaligus, satu langkah di setiap papan, seperti seorang master di pameran. Satu
          langkah salah menjatuhkan papan itu, yang lain jalan terus.
        </p>
        <SourceField source={source} />
        <div className="field">
          <span id="jumlah-papan">Jumlah papan</span>
          <div className="segmented" role="group" aria-labelledby="jumlah-papan">
            {SIZES.map((count) => (
              <button key={count} type="button" aria-pressed={size === count} onClick={() => setSize(count)}>
                {count} papan
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="button" onClick={start} disabled={!source.lines.length}>
          Buka pameran
        </button>
        {source.lines.length < size && (
          <p>
            Pilihan ini hanya punya {source.lines.length} varian, jadi papannya juga {source.lines.length}.
          </p>
        )}
        {best > 0 && <p>Rekormu {best} papan selesai.</p>}
      </div>
    );
  }

  const finished = over && !pause;
  return (
    <div className="page simul">
      <div className="simul-main" ref={table}>
        {current && (
          <Board
            key={`${state.active}-${current.line.id}`}
            fen={pause?.fen ?? boardFen(current)}
            orientation={current.line.side}
            movable={pause || current.status !== 'live' ? null : current.line.side}
            lastMove={pause ? pause.lastMove : current.ply ? current.line.plies[current.ply - 1] : null}
            arrow={pause?.arrow}
            label={`Papan ${state.active + 1}, ${openingName(current)}`}
            onMove={onMove}
          />
        )}
      </div>
      <div className="simul-side">
        {finished ? (
          <>
            <h1>
              {won} dari {state.boards.length} papan selesai
            </h1>
            <p role="status">
              {record ? 'Rekor barumu.' : `Rekormu ${best} papan.`}{' '}
              {won === state.boards.length ? 'Tidak ada yang jatuh.' : 'Langkah yang salah sudah masuk Perbaikan.'}
            </p>
            <div className="row">
              <button type="button" className="button" onClick={start}>
                Main lagi
              </button>
              <button type="button" className="button quiet" onClick={() => setState(null)}>
                Ganti bahan
              </button>
            </div>
          </>
        ) : (
          current && (
            <>
              <h1>Papan {state.active + 1}</h1>
              <p className="simul-name">
                <strong>{openingName(current)}</strong> {current.line.name}
              </p>
              <p className={`status${pause?.bad ? ' status-bad' : ''}`} role="status">
                {pause?.text ?? 'Giliranmu di papan ini.'}
              </p>
            </>
          )
        )}
        <ol className="simul-boards">
          {state.boards.map((board, index) => {
            const active = !finished && index === state.active;
            const expected = board.line.plies[board.ply];
            return (
              <li key={board.line.id} className={`simul-${board.status}${active ? ' active' : ''}`} aria-current={active || undefined}>
                <Diagram
                  fen={boardFen(board)}
                  orientation={board.line.side}
                  label={`Papan ${index + 1}, ${openingName(board)}, ${board.line.name}`}
                />
                <span>
                  {board.status === 'won' ? 'Selesai' : board.status === 'fallen' ? 'Jatuh' : `Langkah ${expected.number}`}
                </span>
                {finished && board.status === 'fallen' && (
                  <Link to={`/latihan/${board.line.id}`}>
                    Latih {board.line.name}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
