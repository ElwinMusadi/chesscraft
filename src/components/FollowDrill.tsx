import { useMemo, useRef, useState } from 'react';
import { checkpoints, makeAsk, optionName, plyLabel, type Ask, type BlindSheet } from '../domain/blind';
import { SQUARES } from '../domain/coords';
import { describe } from '../domain/notation';
import { play } from '../domain/sound';
import { aloud, answerWords, plyWords, recapWords, verdictWords, type Outcome } from '../domain/spoken';
import { useApp } from '../domain/store';
import type { Line, Ply } from '../domain/types';
import { TEMPOS } from '../domain/voice';
import { Board } from './Board';
import { Count, useKeys } from './drillParts';
import { SquareGrid } from './SquareGrid';
import { SquarePad } from './SquarePad';
import { useAwake, useNarration } from './useVoice';
import { SILENT } from './VoicePicker';

export interface FollowResult {
  right: number;
  skipped: number;
  total: number;
  /** Langkah terjauh tanpa salah dan tanpa bantuan. */
  reach: number;
  clean: boolean;
}

interface FollowProps {
  line: Line;
  sheet: BlindSheet;
  edges: boolean;
  /** `null` kalau suaranya dimatikan. */
  speaker: SpeechSynthesisVoice | null;
  onDone: (result: FollowResult) => void;
  onQuit: () => void;
}

export function FollowDrill({ line, sheet, edges, speaker, onDone, onQuit }: FollowProps) {
  const { plies } = line;
  const stops = useMemo(() => checkpoints(plies.length), [plies]);
  /** Banyaknya langkah yang sudah disebut. */
  const [count, setCount] = useState(0);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [verdict, setVerdict] = useState<{ outcome: Outcome; given: string } | null>(null);
  const [typed, setTyped] = useState('');
  const [reminded, setReminded] = useState(false);
  const [right, setRight] = useState(0);
  const [turn, setTurn] = useState(0);
  const [reach, setReach] = useState(0);
  const [clean, setClean] = useState(true);
  const [skipped, setSkipped] = useState(0);
  const [paused, setPaused] = useState(false);
  const [silent, setSilent] = useState(false);
  const [repeat, setRepeat] = useState(0);
  const { voice, tempo, callNames } = useApp((state) => state.settings);
  const auto = speaker !== null && voice === 'auto';
  const asked = useRef(new Set<string>());

  const ply: Ply | undefined = plies[count - 1];
  const atStop = stops[turn] === count;
  const revealed = verdict !== null && verdict.outcome !== 'right';

  const forward = () => {
    if (!atStop) return setCount(count + 1);
    const next = makeAsk(plies, count, turn, asked.current);
    asked.current.add(next.key);
    setReminded(false);
    setTyped('');
    setAsk(next);
  };

  const answer = (given: string) => {
    if (!ask || verdict) return;
    const ok = given === ask.answer;
    play(ok ? 'move' : 'wrong');
    setVerdict({ outcome: ok ? 'right' : 'wrong', given });
    if (ok) setRight(right + 1);
    if (ok && !reminded && clean) setReach(count);
    if (!ok || reminded) setClean(false);
  };

  /** Waktunya habis saat berjalan sendiri: jawabannya disebut, tetapi tidak dihitung salah. */
  const skip = () => {
    setVerdict({ outcome: 'skipped', given: '' });
    setSkipped(skipped + 1);
    setClean(false);
  };

  const proceed = () => {
    if (turn + 1 >= stops.length) return onDone({ right, skipped, total: stops.length, reach, clean });
    setTurn(turn + 1);
    setAsk(null);
    setVerdict(null);
    setCount(count + 1);
  };

  const press = (char: string) => {
    if (ask?.kind !== 'where' || verdict) return;
    if (/[a-h]/.test(char)) setTyped(char);
    else if (typed) answer(typed + char);
  };

  useKeys((char) => {
    if (ask?.kind === 'take') {
      if (char === 'b' || char === 't') answer(char === 'b' ? 'yes' : 'no');
    } else if (/[a-h1-8]/.test(char)) press(char);
  });

  const words = verdict
    ? verdictWords(ask!, verdict.outcome)
    : ask
      ? [...(reminded ? recapWords(plies, count) : []), ask.text]
      : [ply ? plyWords(ply) : 'Posisi awal. Semua bidak masih di rumahnya.'];
  useNarration({
    speaker: paused ? null : speaker,
    step: [count, ask?.key, verdict?.outcome, reminded, repeat].join('/'),
    lines: words.map((text) => aloud(text, callNames)),
    gap: auto ? TEMPOS[tempo][ask && !verdict ? 'think' : 'move'] : null,
    busy: ask !== null && !verdict && typed !== '',
    onNext: verdict ? proceed : ask ? skip : forward,
    onFail: () => {
      setSilent(true);
      setPaused(true);
    },
  });
  useAwake(auto && !paused);

  const castle = ply && /^O-O/.test(ply.san) ? rookHop(ply) : null;
  const shown = sheet === 'white' && ply && !ask ? [{ from: ply.from, to: ply.to }, ...(castle ? [castle] : [])] : [];
  // Jawaban benar menggambar jejak bidaknya di papan kosong, supaya bayangannya langsung dicocokkan.
  const arrows = verdict?.outcome === 'right' ? ask!.path : shown;
  const givenSquare = verdict && ask?.kind === 'where' && SQUARES.includes(verdict.given) ? verdict.given : null;

  return (
    <div className={`page drill drill-blind drill-${sheet}${revealed ? ' revealed' : ''}`}>
      <div className="drill-prompt">
        <Count now={Math.min(turn + 1, stops.length)} total={stops.length} right={right} onQuit={onQuit} />
        {ask ? (
          <h1 className="blind-ask">{ask.text}</h1>
        ) : (
          <>
            <p className="target-name" aria-live="polite">
              {ply ? plyLabel(ply) : 'Posisi awal'}
            </p>
            <p className="drill-ask">
              {ply ? (sheet === 'white' ? describe(ply.san) : ply.color === 'w' ? 'Putih melangkah.' : 'Hitam melangkah.') : 'Semua bidak masih di rumahnya.'}
            </p>
          </>
        )}
      </div>

      <div className="drill-board">
        {revealed ? (
          <Board
            fen={ply!.fenAfter}
            arrows={ask!.path}
            markSquare={ask!.square}
            wrongSquare={givenSquare}
            label={`Posisi setelah ${plyLabel(ply!)}`}
          />
        ) : sheet === 'pink' ? (
          <div className="covered" role="img" aria-label="Papan ditutup">
            <span>Papan ditutup</span>
          </div>
        ) : (
          <SquareGrid orientation="w" edges={edges} arrows={arrows} label="Papan kosong dari sisi Putih" />
        )}
      </div>

      <div className="drill-answer">
        {!ask && (!auto || silent) && (
          <button key={count} type="button" className="button blind-next" autoFocus onClick={forward}>
            {count === 0 ? 'Langkah pertama' : atStop ? 'Siap ditanya' : 'Langkah berikutnya'}
          </button>
        )}
        {ask && !verdict && (
          <>
            {ask.kind === 'where' && (
              <>
                <SquarePad typed={typed} locked={!typed} onPress={press} />
                <button type="button" className="button quiet" onClick={() => answer('taken')}>
                  Sudah diambil
                </button>
              </>
            )}
            {ask.kind === 'what' && (
              <div className="pair" role="group" aria-label="Jawaban">
                {ask.options!.map((option) => (
                  <button key={option} type="button" onClick={() => answer(option)}>
                    {optionName(option)}
                  </button>
                ))}
              </div>
            )}
            {ask.kind === 'take' && (
              <div className="pair" role="group" aria-label="Jawaban">
                <button type="button" onClick={() => answer('yes')}>
                  Bisa
                </button>
                <button type="button" onClick={() => answer('no')}>
                  Tidak
                </button>
              </div>
            )}
            {reminded ? (
              <p className="ink-moves">{plies.slice(0, count).map((item) => (item.color === 'w' ? plyLabel(item) : item.san)).join(' ')}</p>
            ) : (
              <button type="button" className="link-button blind-remind" onClick={() => setReminded(true)}>
                Ingatkan langkahnya
              </button>
            )}
          </>
        )}
        {ask && verdict && (
          <div className="drill-feedback" role="status">
            <p className={verdict.outcome === 'wrong' ? 'status status-bad' : 'status'}>
              {{ right: 'Benar, ', wrong: 'Belum tepat, jawabannya ', skipped: 'Jawabannya ' }[verdict.outcome]}
              {answerWords(ask)}.
            </p>
            <p>{ask.explain}</p>
            <button type="button" className="button" autoFocus onClick={proceed}>
              {turn + 1 >= stops.length ? 'Lihat hasil' : revealed ? 'Tutup papan, lanjut' : 'Lanjut'}
            </button>
          </div>
        )}
        {speaker && (
          <div className="row">
            {auto && (
              <button
                type="button"
                className={ask || silent ? 'button quiet' : 'button'}
                onClick={() => {
                  setSilent(false);
                  setPaused(!paused);
                }}
              >
                {paused ? 'Lanjutkan' : 'Jeda'}
              </button>
            )}
            {!(auto && paused) && (
              <button
                type="button"
                className="button quiet"
                onClick={() => {
                  setSilent(false);
                  setPaused(false);
                  setRepeat(repeat + 1);
                }}
              >
                Ulangi suara
              </button>
            )}
          </div>
        )}
        {silent && <p className="status status-bad">{SILENT}</p>}
      </div>
    </div>
  );
}

const rookHop = ({ to }: Ply) => (to[0] === 'g' ? { from: `h${to[1]}`, to: `f${to[1]}` } : { from: `a${to[1]}`, to: `d${to[1]}` });
