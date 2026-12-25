import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { START_FEN } from '../domain/pgn';
import { INTERVALS, type LineProgress } from '../domain/schedule';
import { play } from '../domain/sound';
import { recordMistake, recordRun } from '../domain/store';
import {
  canHint,
  expectedPly,
  isClean,
  isDone,
  isUserTurn,
  startTrainer,
  trainerReducer,
} from '../domain/trainer';
import type { Line, Sheet } from '../domain/types';
import { Board, type BoardMove } from './Board';
import { Scoresheet, SHEET_NAMES } from './Sheet';

interface TrainerProps {
  courseName: string;
  line: Line;
  sheet: Sheet;
  startPly?: number;
  onFinish?: (progress: LineProgress, clean: boolean) => void;
  /** Tombol setelah lembar selesai. */
  actions: (result: { progress: LineProgress; clean: boolean; restart: () => void }) => React.ReactNode;
}

const INTRO: Record<Sheet, string> = {
  white: 'Ikuti panah dan baca alasannya.',
  yellow: 'Panahnya hilang. Petunjuk masih boleh dipakai.',
  pink: 'Murni dari ingatan. Satu kesalahan berarti tulis ulang.',
  review: 'Ulasan berkala. Mainkan dari ingatan.',
};

export function Trainer({ courseName, line, sheet, startPly = 0, onFinish, actions }: TrainerProps) {
  const [state, dispatch] = useReducer(trainerReducer, undefined, () => startTrainer(line, sheet, startPly));
  const [viewing, setViewing] = useState<number | null>(null);
  const [result, setResult] = useState<{ progress: LineProgress; clean: boolean } | null>(null);
  const recorded = useRef(false);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const done = isDone(state);
  const userTurn = isUserTurn(state);
  const expected = expectedPly(state);
  const shown = viewing ?? state.ply;
  const live = shown === state.ply;
  const lastPly = shown > 0 ? line.plies[shown - 1] : null;
  const fen = lastPly?.fenAfter ?? START_FEN;

  // Balasan lawan dimainkan otomatis dengan jeda singkat supaya sempat terlihat.
  useEffect(() => {
    if (done || userTurn) return;
    const timer = setTimeout(() => {
      dispatch({ type: 'opponent' });
      play('move');
    }, state.ply === 0 ? 700 : 480);
    return () => clearTimeout(timer);
  }, [done, userTurn, state.ply]);

  useEffect(() => {
    if (!done || recorded.current) return;
    recorded.current = true;
    const clean = isClean(state);
    const progress = recordRun(line.id, sheet, clean);
    setResult({ progress, clean });
    play('done');
    finishRef.current?.(progress, clean);
  }, [done, state, line.id, sheet]);

  const restart = () => {
    recorded.current = false;
    setResult(null);
    setViewing(null);
    dispatch({ type: 'restart' });
  };

  const onMove = (move: BoardMove) => {
    const right = expected?.from === move.from && expected.to === move.to && expected.promotion === move.promotion;
    play(right ? 'move' : 'wrong');
    // Lembar putih masih belajar, jadi salahnya belum perlu diperbaiki.
    if (!right && sheet !== 'white') recordMistake(line.id, state.ply);
    dispatch({ type: 'attempt', ...move });
  };

  // Pintasan: panah kiri/kanan menelusuri langkah yang sudah ditulis (di luar papan).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.board, input, textarea, select')) return;
      if (event.key === 'ArrowLeft') setViewing((now) => Math.max(0, (now ?? state.ply) - 1));
      if (event.key === 'ArrowRight') {
        setViewing((now) => (now === null || now + 1 >= state.ply ? null : now + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.ply]);

  const status = useMemo(() => {
    if (!live) return { tone: 'info', text: 'Kamu sedang melihat posisi sebelumnya.' };
    if (done) return { tone: 'info', text: '' };
    if (state.lastWrong && expected) {
      return {
        tone: 'bad',
        text:
          state.reveal === 2
            ? `${state.lastWrong} bukan langkah varian ini. Yang benar ${expected.san}. Mainkan untuk melanjutkan.`
            : `${state.lastWrong} bukan langkah varian ini. Coba lagi.`,
      };
    }
    if (!userTurn) return { tone: 'info', text: 'Lawan sedang melangkah.' };
    if (sheet === 'white' && expected) return { tone: 'go', text: `Mainkan ${expected.san}` };
    if (state.reveal === 1) return { tone: 'go', text: 'Gerakkan bidak yang ditandai.' };
    if (state.reveal === 2 && expected) return { tone: 'go', text: `Mainkan ${expected.san}` };
    return { tone: 'go', text: 'Giliranmu. Apa langkahnya?' };
  }, [live, done, state.lastWrong, state.reveal, expected, userTurn, sheet]);

  // Lembar putih menjelaskan langkah yang akan dimainkan, lembar lain setelah dimainkan.
  const note = useMemo(() => {
    if (!live) return lastPly?.comment ?? null;
    if (sheet === 'white' && userTurn && expected?.comment) return expected.comment;
    if (sheet === 'review' || sheet === 'pink') return null;
    for (let index = state.ply - 1; index >= Math.max(0, state.ply - 2); index--) {
      const ply = line.plies[index];
      if (ply.comment) return `${ply.san}: ${ply.comment}`;
    }
    return null;
  }, [live, lastPly, sheet, userTurn, expected, state.ply, line.plies]);

  const remark =
    done && result ? (
      <Outcome sheet={sheet} mistakes={state.mistakes} hints={state.hints} progress={result.progress} />
    ) : (
      <p>{note ?? (state.ply === startPly ? INTRO[sheet] : '\u00a0')}</p>
    );

  return (
    <div className="trainer">
      <div className="trainer-board">
        <Board
          fen={fen}
          orientation={line.side}
          movable={live && userTurn ? line.side : null}
          onMove={onMove}
          lastMove={lastPly}
          arrow={live && userTurn && state.reveal === 2 ? expected : null}
          markSquare={live && userTurn && state.reveal === 1 ? expected?.from : null}
          label={`Papan latihan ${line.name}`}
        />
        {/* Di ponsel lembar notasi ada di bawah layar, jadi catatannya ikut papan. */}
        <div className="board-note" role={done ? 'status' : undefined}>
          {remark}
        </div>
        <div className="under-board">
          {status.text && (
            <p className={`status status-${status.tone}`} role="status">
              {status.text}
            </p>
          )}
          {done && live && result && (
            <div className="outcome-actions">
              {actions({ ...result, restart })}
              <Link
                className="button quiet"
                to={`/main?sisi=${line.side}&fen=${encodeURIComponent(line.plies.at(-1)!.fenAfter)}`}
              >
                Lanjutkan lawan komputer
              </Link>
            </div>
          )}
          <div className="row">
            {!live && (
              <button type="button" className="button quiet" onClick={() => setViewing(null)}>
                Kembali ke giliranmu
              </button>
            )}
            {live && userTurn && canHint(sheet) && state.reveal < 2 && (
              <button type="button" className="button quiet" onClick={() => dispatch({ type: 'hint' })}>
                {state.reveal === 0 ? 'Beri petunjuk' : 'Tunjukkan langkahnya'}
              </button>
            )}
            {!done && state.ply > 0 && (
              <button type="button" className="button quiet" onClick={restart}>
                Ulang dari awal
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="trainer-side">
        <Scoresheet
          sheet={sheet}
          opening={courseName}
          variation={line.name}
          side={line.side}
          plies={line.plies}
          written={state.ply}
          viewing={shown}
          missed={state.missed}
          onSelect={(ply) => setViewing(ply === state.ply ? null : ply)}
        >
          <div className="sheet-note" role={done ? 'status' : undefined}>
            {remark}
          </div>
        </Scoresheet>
      </div>
    </div>
  );
}

function Outcome({
  sheet,
  mistakes,
  hints,
  progress,
}: {
  sheet: Sheet;
  mistakes: number;
  hints: number;
  progress: LineProgress;
}) {
  const clean = mistakes === 0 && hints === 0;
  const slips = [mistakes ? `${mistakes} langkah salah` : '', hints ? `${hints} petunjuk` : '']
    .filter(Boolean)
    .join(' dan ');
  let text: string;
  if (sheet === 'white') text = 'Sekarang tulis sekali lagi tanpa panah.';
  else if (sheet === 'yellow') {
    text = clean ? 'Bersih. Kamu siap untuk lembar terakhir.' : `Selesai dengan ${slips}. Lembar terakhir harus bersih.`;
  } else if (sheet === 'pink') {
    text = clean
      ? progress.step === 0
        ? 'Varian ini kamu kuasai. Ulasan pertamanya besok.'
        : 'Bersih, varian ini masih kamu kuasai.'
      : `Ada ${slips}. Lembar merah muda harus bersih, jadi tulis ulang.`;
  } else {
    text = clean
      ? `Masih ingat. Ulasan berikutnya ${INTERVALS[progress.step]} hari lagi.`
      : `Ada ${slips}. Varian ini diulang lagi hari ini.`;
  }
  return (
    <p>
      <strong>{SHEET_NAMES[sheet]} selesai.</strong> {text}
    </p>
  );
}
