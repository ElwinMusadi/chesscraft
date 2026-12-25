import { Chess } from 'chess.js';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Board, type BoardMove } from '../components/Board';
import { focusQuietly } from '../components/focus';
import { SourceField, useSource } from '../components/Source';
import { MISSTEPS } from '../data/missteps';
import { shuffle } from '../domain/blitz';
import { findCourse, findLine } from '../domain/library';
import { misstepCourse, orderMissteps, THEME_TEXT, type Misstep } from '../domain/misstep';
import { play } from '../domain/sound';
import { getState, recordSolved, useApp } from '../domain/store';

export function Missteps() {
  const source = useSource();
  const solved = useApp((state) => state.solved);
  const pool = useMemo(() => {
    const slugs = new Set(source.chosen.map((course) => course.slug));
    return MISSTEPS.filter((item) => slugs.has(misstepCourse(item)));
  }, [source.chosen]);
  const [queue, setQueue] = useState<Misstep[]>([]);
  const [round, setRound] = useState(0);

  // Urutan dibuat saat bahan berganti, bukan setiap kali sebuah soal terpecahkan.
  useEffect(() => setQueue(orderMissteps(pool, getState().solved, shuffle)), [pool]);

  const current = queue[0];
  const done = pool.filter((item) => solved.includes(item.id)).length;
  const field = <SourceField source={source} label="Soal dari" />;

  if (!current) {
    return (
      <div className="page mode-start">
        <h1>Salah Langkah</h1>
        <p className="lede">Belum ada soal untuk pilihan ini. Kursus buatan sendiri tidak punya soal bawaan.</p>
        {field}
      </div>
    );
  }
  return (
    <Puzzle
      key={`${current.id}-${round}`}
      item={current}
      onNext={(clean) => {
        const rest = queue.slice(1);
        // Soal yang belum bersih kembali beberapa giliran kemudian.
        setQueue(clean ? [...rest, current] : [...rest.slice(0, 3), current, ...rest.slice(3)]);
        setRound(round + 1);
      }}
    >
      {field}
      <p>
        {done} dari {pool.length} soal terpecahkan.
      </p>
    </Puzzle>
  );
}

function Puzzle({ item, onNext, children }: { item: Misstep; onNext: (clean: boolean) => void; children: React.ReactNode }) {
  // -1: posisi sebelum lawan melangkah. Setelah itu jumlah langkah solusi yang sudah dimainkan.
  const [step, setStep] = useState(-1);
  const [wrong, setWrong] = useState('');
  const [shown, setShown] = useState(false);
  const [clean, setClean] = useState(true);
  /** Skakmat lewat jalan lain juga menyelesaikan soal. */
  const [mate, setMate] = useState<BoardMove | null>(null);

  const track = useMemo(() => {
    const chess = new Chess(item.fen);
    const moves = [item.slip, ...item.solution].map((lan) => chess.move(lan));
    return moves.map((move) => ({ from: move.from, to: move.to, san: move.san, promotion: move.promotion, fen: move.after }));
  }, [item]);

  const side = item.fen.split(' ')[1] === 'w' ? 'b' : 'w';
  const number = Number(item.fen.split(' ')[5]);
  const finished = mate !== null || step === item.solution.length;
  const myTurn = step >= 0 && step % 2 === 0 && !finished;
  const expected = track[step + 1];
  const last = step >= 0 ? track[step] : null;
  const line = findLine(item.line);

  // Lawan membuat kesalahannya, lalu membalas setiap langkahmu.
  useEffect(() => {
    if (myTurn || finished) return;
    const timer = setTimeout(() => {
      setStep(step + 1);
      play('move');
    }, step < 0 ? 900 : 520);
    return () => clearTimeout(timer);
  }, [step, myTurn, finished]);

  const finish = () => {
    play('done');
    if (clean) recordSolved(item.id);
  };

  const onMove = (move: BoardMove) => {
    const right = move.from === expected.from && move.to === expected.to && move.promotion === expected.promotion;
    if (!right && move.san.endsWith('#')) {
      setMate(move);
      finish();
      return;
    }
    if (!right) {
      play('wrong');
      setWrong(move.san);
      setClean(false);
      return;
    }
    setWrong('');
    setShown(false);
    setStep(step + 1);
    if (step + 1 === item.solution.length) finish();
    else play('move');
  };

  const slip = `${number}${side === 'b' ? '.' : '...'} ${track[0].san}`;
  const fen = mate ? afterMove(last!.fen, mate) : (last?.fen ?? item.fen);
  return (
    <div className="page blitz">
      <div className="blitz-board">
        <Board
          fen={fen}
          orientation={side}
          movable={myTurn ? side : null}
          lastMove={mate ?? last}
          arrow={myTurn && shown ? expected : null}
          label="Papan soal"
          onMove={onMove}
        />
      </div>
      <div className="blitz-side">
        <h1>Salah Langkah</h1>
        <p>
          <strong>{findCourse(misstepCourse(item))?.name}</strong>
          <br />
          {line?.name}
        </p>
        {step < 0 ? (
          <p className="status" role="status">
            Lawan sedang melangkah.
          </p>
        ) : (
          <>
            <p className="slip ink-moves">{slip}?</p>
            <p className={`status${wrong ? ' status-bad' : ''}`} role="status">
              {finished
                ? `${clean ? 'Terpecahkan.' : 'Selesai, soal ini akan muncul lagi.'} ${mate ? 'Skakmat.' : THEME_TEXT[item.theme]}`
                : wrong
                  ? `${wrong} membiarkan lawan lolos. Cari yang lebih keras.`
                  : step > 0
                    ? 'Tepat. Lanjutkan.'
                    : 'Lawan keluar dari teori. Hukum langkahnya.'}
            </p>
          </>
        )}
        {finished && (
          <>
            <p className="ink-moves">{describe(track.slice(1, mate ? step + 1 : undefined).map((move) => move.san).concat(mate ? mate.san : []), number, side)}</p>
            <p>
              Teorinya {item.book.join(' atau ')}. {line && <Link to={`/latihan/${line.id}`}>Latih variannya</Link>}
            </p>
            <button type="button" className="button" ref={focusQuietly} onClick={() => onNext(clean)}>
              Soal berikutnya
            </button>
          </>
        )}
        {myTurn && !shown && (
          <button
            type="button"
            className="button quiet"
            onClick={() => {
              setShown(true);
              setClean(false);
              setWrong('');
            }}
          >
            Tunjukkan jawabannya
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

function afterMove(fen: string, move: BoardMove): string {
  return new Chess(fen).move(move).after;
}

/** Tulis solusi dengan nomor langkah yang meneruskan posisi soal. */
function describe(sans: string[], number: number, side: 'w' | 'b'): string {
  let count = side === 'w' ? number + 1 : number;
  let white = side === 'w';
  return sans
    .map((san, index) => {
      const text = white ? `${count}. ${san}` : index === 0 ? `${count}... ${san}` : san;
      if (!white) count++;
      white = !white;
      return text;
    })
    .join(' ');
}
