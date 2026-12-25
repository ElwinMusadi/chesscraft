import { useEffect, useMemo, useRef, useState } from 'react';
import { Board } from '../components/Board';
import { SourceField, useSource } from '../components/Source';
import { blitzPool, shuffle, type BlitzPosition } from '../domain/blitz';
import { play } from '../domain/sound';
import { recordBlitz, recordMistake, useApp } from '../domain/store';

const SECONDS = 60;
const PENALTY = 3;

type Phase = 'ready' | 'running' | 'over';

export function Blitz() {
  const best = useApp((state) => state.blitzBest);
  const source = useSource();
  const pool = useMemo(() => blitzPool(source.lines), [source.lines]);

  const [phase, setPhase] = useState<Phase>('ready');
  const [queue, setQueue] = useState<BlitzPosition[]>([]);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(0);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState<BlitzPosition[]>([]);
  const [revealing, setRevealing] = useState(false);
  const [record, setRecord] = useState(false);
  const scoreRef = useRef(0);
  scoreRef.current = score;

  const current = queue[0];
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));

  useEffect(() => {
    if (phase !== 'running') return;
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'running' || now < endsAt) return;
    setPhase('over');
    setRecord(scoreRef.current > best);
    recordBlitz(scoreRef.current);
    play('done');
  }, [phase, now, endsAt, best]);

  useEffect(() => {
    if (!revealing) return;
    const timer = setTimeout(() => {
      setRevealing(false);
      advance();
    }, 900);
    return () => clearTimeout(timer);
  }, [revealing]);

  const start = () => {
    const begin = Date.now();
    setQueue(shuffle(pool));
    setScore(0);
    setMissed([]);
    setRevealing(false);
    setNow(begin);
    setEndsAt(begin + SECONDS * 1000);
    setPhase('running');
  };

  // Kalau semua posisi habis, kocok lagi supaya waktu tetap terpakai.
  const advance = () => setQueue((items) => (items.length > 1 ? items.slice(1) : shuffle(pool)));

  return (
    <div className="page blitz">
      <div className="blitz-board">
        <Board
          fen={current?.fen ?? pool[0]?.fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'}
          orientation={current?.side ?? pool[0]?.side ?? 'w'}
          movable={phase === 'running' && !revealing ? current?.side : null}
          lastMove={current?.lastMove}
          arrow={revealing ? current?.answer : null}
          label="Papan blitz"
          onMove={(move) => {
            if (!current) return;
            if (current.answers.has(move.from + move.to)) {
              play('move');
              setScore(score + 1);
              advance();
            } else {
              play('wrong');
              recordMistake(current.lineId, current.ply);
              setMissed([...missed, current]);
              setEndsAt(endsAt - PENALTY * 1000);
              setRevealing(true);
            }
          }}
        />
      </div>
      <div className="blitz-side">
        <h1>Blitz pembukaan</h1>
        {phase === 'running' ? (
          <>
            <p className="clock" role="timer" aria-label={`${left} detik tersisa`}>
              {`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
            </p>
            <p className="blitz-score">
              <strong>{score}</strong> langkah tepat
            </p>
            <p role="status">
              {revealing ? `Yang benar ${current?.answer.san}. Waktu berkurang ${PENALTY} detik.` : 'Mainkan langkah teorinya.'}
            </p>
          </>
        ) : (
          <>
            {phase === 'over' ? (
              <div className="blitz-result" role="status">
                <p className="blitz-score">
                  <strong>{score}</strong> langkah tepat
                </p>
                <p>
                  {record ? 'Rekor barumu.' : `Rekormu ${best}.`}{' '}
                  {missed.length ? `${missed.length} posisi masuk Perbaikan:` : 'Tanpa kesalahan.'}
                </p>
                {missed.length > 0 && (
                  <p className="ink-moves">
                    {[...new Set(missed.map((item) => `${item.fen.split(' ')[5]}${item.side === 'w' ? '.' : '...'} ${item.answer.san}`))].join(', ')}
                  </p>
                )}
              </div>
            ) : (
              <p>
                Posisi muncul acak selama {SECONDS} detik. Setiap langkah tepat bernilai satu, setiap kesalahan memotong{' '}
                {PENALTY} detik.
              </p>
            )}
            <SourceField source={source} label="Posisi dari" />
            <button type="button" className="button" onClick={start} disabled={!pool.length}>
              {phase === 'over' ? 'Main lagi' : 'Mulai'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
