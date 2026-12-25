import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { plyLabel } from '../domain/blind';
import { topicOf } from '../domain/notation';
import { START_FEN } from '../domain/pgn';
import { play } from '../domain/sound';
import { aloud, correctionWords, lower, plyWords, type Tried } from '../domain/spoken';
import { useApp } from '../domain/store';
import type { Line } from '../domain/types';
import { Board, type BoardArrow } from './Board';
import { Correction } from './Correction';
import { MissedList } from './MissedList';
import { Scoresheet, SIDE_NAMES } from './Sheet';
import { useNarration } from './useVoice';
import { SILENT } from './VoicePicker';

export interface DictationResult {
  /** Langkah yang keliru di percobaan pertama, dihitung dari 0. */
  missed: number[];
  /** Petak yang diminta tetapi tidak dituju. */
  squares: string[];
}

interface DictationProps {
  line: Line;
  opening: string;
  edges: boolean;
  speaker: SpeechSynthesisVoice | null;
  onDone: (result: DictationResult) => void;
  onQuit: () => void;
}

/** Satu varian disebut dari langkah pertama. Langkah yang benar langsung tertulis di lembar, lalu langkah berikutnya disebut. */
export function Dictation({ line, opening, edges, speaker, onDone, onQuit }: DictationProps) {
  const { callNames, sayOrigin } = useApp((state) => state.settings);
  const { plies } = line;
  const [at, setAt] = useState(0);
  /** Langkah keliru yang terakhir. Langkah yang diminta tetap harus dimainkan, supaya posisinya benar untuk langkah berikutnya. */
  const [tried, setTried] = useState<Tried | null>(null);
  const [tries, setTries] = useState(0);
  const [missed, setMissed] = useState<number[]>([]);
  const squares = useRef(new Set<string>());
  /** Papan baru bisa disentuh setelah langkahnya terdengar. */
  const [ready, setReady] = useState(false);
  const [repeat, setRepeat] = useState(0);
  const [silent, setSilent] = useState(false);
  const ply = plies[at];
  const item = { fen: ply.fenBefore, san: ply.san, from: ply.from, to: ply.to, topic: topicOf(ply.san) };

  const answer = (move: Tried) => {
    if (move.san !== ply.san) {
      play('wrong');
      if (!missed.includes(at)) setMissed([...missed, at]);
      if (move.to !== ply.to && item.topic !== 'rokade') squares.current.add(ply.to);
      setTried(move);
      setTries(tries + 1);
      return;
    }
    play('move');
    if (at + 1 >= plies.length) return onDone({ missed, squares: [...squares.current] });
    setAt(at + 1);
    setTried(null);
    setTries(0);
    setReady(false);
  };

  const words = () => {
    if (!tried) return [plyWords(ply, sayOrigin)];
    const [said, asked] = correctionWords(item, tried, sayOrigin);
    return [`Itu ${lower(said)}`, `Yang diminta ${lower(asked)}`];
  };
  useNarration({
    speaker,
    step: [at, tries, repeat].join('/'),
    lines: words().map((text) => aloud(text, callNames)),
    gap: null,
    onStart: () => setReady(true),
    onFail: () => setSilent(true),
  });

  const move: BoardArrow = { from: ply.from, to: ply.to };
  return (
    <div className="page drill drill-notation drill-dictation">
      <div className="drill-prompt">
        <div className="drill-count">
          <span>
            {at} dari {plies.length} tertulis
          </span>
          {missed.length > 0 && <span>{missed.length} meleset</span>}
          <button type="button" className="link-button" onClick={onQuit}>
            Berhenti
          </button>
        </div>
        <p className="target-name" aria-live="polite">
          Langkah {ply.number}, {SIDE_NAMES[ply.color]}
        </p>
        <p className="drill-ask">{at ? `Tertulis: ${plyLabel(plies[at - 1])}` : 'Mainkan langkah yang disebut, untuk kedua sisi.'}</p>
      </div>
      <div className="drill-board">
        <Board
          fen={ply.fenBefore}
          orientation={line.side}
          edges={edges}
          hints={false}
          movable={ready || tried ? ply.color : null}
          lastMove={tried ? null : plies[at - 1]}
          arrows={tried ? [{ from: tried.from, to: tried.to, tone: 'bad' }, move] : []}
          onMove={answer}
          onMiss={answer}
          label="Papan dikte"
        />
      </div>
      <div className="drill-answer">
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
        {silent && <p className="status status-bad">{SILENT}</p>}
        <div className="drill-feedback" role="status">
          {tried && (
            <>
              <Correction item={item} tried={tried} />
              <p className="drill-next">Mainkan panah biru untuk lanjut.</p>
            </>
          )}
        </div>
        <Scoresheet sheet="white" opening={opening} variation={line.name} side={line.side} plies={plies} written={at} missed={missed} head={headOf(opening, line)} />
      </div>
    </div>
  );
}

interface DictationDoneProps {
  line: Line;
  opening: string;
  result: DictationResult;
  onAgain: () => void;
  onOther: () => void;
  onBack: () => void;
}

/** Lembar yang sudah penuh. Setiap langkahnya bisa disentuh untuk melihat posisinya. */
export function DictationDone({ line, opening, result, onAgain, onOther, onBack }: DictationDoneProps) {
  const { plies } = line;
  const { missed, squares } = result;
  // Langkah pertama yang meleset paling perlu dilihat lagi.
  const [at, setAt] = useState(missed.length ? missed[0] + 1 : plies.length);
  const shown = plies[at - 1];
  return (
    <div className="page drill drill-notation drill-dictation">
      <div className="drill-prompt">
        <h1>{missed.length ? 'Varian selesai' : 'Tertulis tanpa salah'}</h1>
        <p className="blitz-score">
          <strong>{plies.length - missed.length}</strong> benar dari {plies.length}
        </p>
      </div>
      <div className="drill-board">
        <Board fen={shown?.fenAfter ?? START_FEN} orientation={line.side} lastMove={shown} label={`Posisi setelah ${plyLabel(shown)}`} />
      </div>
      <div className="drill-answer">
        <div className="row">
          {missed.length > 0 ? (
            <>
              <button type="button" className="button" onClick={onAgain}>
                Ulangi varian ini
              </button>
              <button type="button" className="button quiet" onClick={onOther}>
                Varian lain
              </button>
            </>
          ) : (
            <>
              <button type="button" className="button" onClick={onOther}>
                Varian lain
              </button>
              <Link className="button quiet" to={`/latihan/${line.id}`}>
                Latih varian ini
              </Link>
            </>
          )}
          <button type="button" className="button quiet" onClick={onBack}>
            Ganti bahan
          </button>
        </div>
        <Scoresheet
          sheet="white"
          opening={opening}
          variation={line.name}
          side={line.side}
          plies={plies}
          written={plies.length}
          viewing={at}
          missed={missed}
          onSelect={setAt}
          head={headOf(opening, line)}
        >
          <p className="sheet-hint">{missed.length ? 'Yang merah meleset di percobaan pertama. ' : ''}Sentuh langkah untuk melihat posisinya.</p>
        </Scoresheet>
        {squares.length > 0 && (
          <div>
            <p>Petak tujuan yang meleset:</p>
            <MissedList items={squares} />
          </div>
        )}
      </div>
    </div>
  );
}

const headOf = (opening: string, line: Line): Array<[string, string]> => [
  ['Pembukaan', opening],
  ['Varian', line.name],
];
