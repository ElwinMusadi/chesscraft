import { Chess } from 'chess.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { moveSupply } from '../domain/chase';
import { notationKey, turnOf, type NotationItem, type Topic } from '../domain/notation';
import { play } from '../domain/sound';
import { aloud, correctionWords, lower, moveWords, type Tried } from '../domain/spoken';
import { getState, recordNotation, useApp } from '../domain/store';
import { Board, type BoardArrow } from './Board';
import { Correction } from './Correction';
import { Count } from './drillParts';
import { useNarration } from './useVoice';
import { SILENT } from './VoicePicker';

/** Jeda setelah jawaban benar, cukup untuk melihat bidaknya sampai dan membaca notasinya. */
const REST = 1300;

interface HearMovesProps {
  pool: Map<Topic, NotationItem[]>;
  total: number;
  edges: boolean;
  speaker: SpeechSynthesisVoice | null;
  /** `missed` berisi petak yang diminta tetapi tidak dituju. */
  onDone: (right: number, total: number, missed: string[]) => void;
  onQuit: () => void;
}

/** Satu langkah disebut, lalu dimainkan di papan. Notasinya baru ditulis setelah dijawab. */
export function HearMoves({ pool, total, edges, speaker, onDone, onQuit }: HearMovesProps) {
  const { callNames, sayOrigin } = useApp((state) => state.settings);
  const [session] = useState(() => {
    const supply = moveSupply(pool, getState);
    return { supply, first: supply.next() };
  });
  const [item, setItem] = useState<NotationItem>(session.first);
  const missed = useRef<string[]>([]);
  const [count, setCount] = useState(1);
  const [right, setRight] = useState(0);
  /** Langkah yang keliru, atau `null` kalau jawabannya benar. */
  const [verdict, setVerdict] = useState<{ tried: Tried | null } | null>(null);
  /** Papan baru bisa disentuh setelah langkahnya terdengar. */
  const [ready, setReady] = useState(false);
  const [repeat, setRepeat] = useState(0);
  const [silent, setSilent] = useState(false);
  const side = turnOf(item.fen);
  const tried = verdict?.tried ?? null;
  const [said, asked] = tried ? correctionWords(item, tried, sayOrigin) : ['', moveWords(item, sayOrigin)];

  const next = () => {
    if (count >= total) return onDone(right, total, [...new Set(missed.current)]);
    setCount(count + 1);
    setItem(session.supply.next());
    setVerdict(null);
    setReady(false);
  };

  const answer = (move: Tried) => {
    const ok = move.san === item.san;
    recordNotation(notationKey('hear', item.topic), ok, sayOrigin);
    play(ok ? 'move' : 'wrong');
    if (ok) setRight(right + 1);
    else if (move.to !== item.to && item.topic !== 'rokade') {
      missed.current.push(item.to);
      session.supply.missed(item);
    }
    setVerdict({ tried: ok ? null : move });
  };

  useNarration({
    speaker,
    step: [count, verdict ? (tried ? 'salah' : 'benar') : 'soal', repeat].join('/'),
    lines: (tried ? [`Itu ${lower(said)}`, `Yang diminta ${lower(asked)}`] : verdict ? [] : [asked]).map((text) =>
      aloud(text, callNames),
    ),
    gap: null,
    onStart: () => setReady(true),
    onFail: () => setSilent(true),
  });

  const latest = useRef(next);
  latest.current = next;
  const passed = verdict !== null && !tried;
  useEffect(() => {
    if (!passed) return;
    const timer = setTimeout(() => latest.current(), REST);
    return () => clearTimeout(timer);
  }, [passed]);

  const after = useMemo(() => {
    const chess = new Chess(item.fen);
    chess.move(item.san);
    return chess.fen();
  }, [item]);

  const move: BoardArrow = { from: item.from, to: item.to };

  return (
    <div className="page drill drill-notation">
      <div className="drill-prompt">
        <Count now={count} total={total} right={right} onQuit={onQuit} />
        <p className="target-name" aria-live="polite">
          {verdict ? item.san : 'Dengarkan'}
        </p>
        <p className="drill-ask">Mainkan langkah {side === 'w' ? 'Putih' : 'Hitam'} yang disebut.</p>
      </div>
      <div className="drill-board">
        <Board
          fen={passed ? after : item.fen}
          orientation={side}
          edges={edges}
          hints={false}
          movable={ready && !verdict ? side : null}
          lastMove={passed ? move : null}
          arrows={tried ? [{ from: tried.from, to: tried.to, tone: 'bad' }, move] : []}
          onMove={answer}
          onMiss={answer}
          label="Papan latihan mendengar"
        />
      </div>
      <div className="drill-answer">
        {!passed && (
          <button
            type="button"
            className="button quiet"
            onClick={() => {
              setSilent(false);
              setRepeat(repeat + 1);
            }}
          >
            {silent ? 'Coba lagi' : 'Ulangi suara'}
          </button>
        )}
        {silent && <p className="status status-bad">{SILENT}</p>}
        <div className="drill-feedback" role="status">
          {passed && (
            <>
              <p className="status">Benar.</p>
              <p>{asked}</p>
            </>
          )}
          {tried && (
            <>
              <Correction item={item} tried={tried} />
              <button type="button" className="button" autoFocus onClick={next}>
                {count >= total ? 'Lihat hasil' : 'Lanjut'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
