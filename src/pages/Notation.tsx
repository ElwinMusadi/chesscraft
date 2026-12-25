import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Board, type BoardArrow, type BoardMove } from '../components/Board';
import { Dictation, DictationDone, type DictationResult } from '../components/Dictation';
import { HearMoves } from '../components/HearMoves';
import { MissedList } from '../components/MissedList';
import { Piece, type PieceKind } from '../components/Piece';
import { SourceField, useSource } from '../components/Source';
import { useSpeaker } from '../components/useVoice';
import { NO_VOICE, VoiceCheck } from '../components/VoicePicker';
import { OPENINGS } from '../data';
import { compileOpening } from '../domain/course';
import { shuffle } from '../domain/blitz';
import { chaseTargets, memoryOf } from '../domain/chase';
import { nameList } from '../domain/coords';
import { dictationMarks, pickDictation } from '../domain/dictation';
import {
  checkNotation,
  describe,
  LETTERS,
  NOTATION_KNOWN,
  notationKey,
  notationPool,
  pickNotation,
  topicById,
  TOPICS,
  turnOf,
  type Direction,
  type NotationItem,
} from '../domain/notation';
import { play } from '../domain/sound';
import { getState, recordDictation, recordNotation, recordSession, setEdges, setVoice, useApp } from '../domain/store';
import type { Line } from '../domain/types';
import { unlockVoice } from '../domain/voice';

type Mode = Direction | 'letters' | 'dictate';

const MODES: Array<{ id: Mode; name: string; text: string }> = [
  { id: 'letters', name: 'Huruf', text: 'Pasangkan huruf dengan bidaknya. Mulai dari sini kalau K dan R masih sering tertukar.' },
  { id: 'read', name: 'Baca', text: 'Kamu mendapat notasi, lalu memainkan langkahnya di papan.' },
  { id: 'write', name: 'Tulis', text: 'Kamu melihat langkahnya, lalu menulis notasinya.' },
  { id: 'hear', name: 'Dengar', text: 'Langkahnya disebut dengan suara dan tidak ditulis. Kamu memainkannya di papan.' },
  {
    id: 'dictate',
    name: 'Dikte',
    text: 'Satu varian pembukaan disebut dari awal. Kamu memainkan kedua sisinya, dan lembar notasinya terisi sendiri.',
  },
];
const SPOKEN: readonly Mode[] = ['hear', 'dictate'];

const QUESTIONS = 15;

export function NotationPage() {
  const skills = useApp((state) => state.notation);
  const { edges, sayOrigin } = useApp((state) => state.settings);
  const speaker = useSpeaker();
  const pool = useMemo(() => notationPool(OPENINGS.flatMap((opening) => compileOpening(opening).lines)), []);
  const [mode, setMode] = useState<Mode>(() => {
    const now = getState().notation;
    if (!now.letters) return 'letters';
    return TOPICS.some((topic) => (now[notationKey('read', topic.id)] ?? 0) < NOTATION_KNOWN) ? 'read' : 'write';
  });
  const [round, setRound] = useState(0);
  const source = useSource();
  const dictated = useApp((state) => state.dictated);
  const recent = useRef<string[]>([]);
  const [sheet, setSheet] = useState<{ id: number; line: Line; result: DictationResult | null } | null>(null);
  const [result, setResult] = useState<{ right: number; total: number; missed: string[] } | null>(null);

  const done = (right: number, total: number, missed: string[] = []) => {
    recordSession();
    play('done');
    setResult({ right, total, missed });
    setRound(0);
  };

  // Tombol mulai ada di bawah layar ponsel, sedangkan latihan dan hasilnya harus terlihat dari atas.
  const stage = sheet ? `${sheet.id}${sheet.result ? '/hasil' : ''}` : round;
  const opened = useRef(stage);
  useLayoutEffect(() => {
    if (opened.current === stage) return;
    opened.current = stage;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [stage]);

  const dictate = (line = pickDictation(source.lines, getState().dictated, recent.current.slice(-20))) => {
    unlockVoice();
    recent.current.push(line.id);
    setSheet({ id: Date.now(), line, result: null });
  };

  if (sheet) {
    const { line } = sheet;
    const opening = source.courses.find((course) => line.id.startsWith(`${course.slug}/`))!.name;
    const back = () => setSheet(null);
    if (sheet.result) {
      return (
        <DictationDone
          key={sheet.id}
          line={line}
          opening={opening}
          result={sheet.result}
          onAgain={() => dictate(line)}
          onOther={() => dictate()}
          onBack={back}
        />
      );
    }
    return (
      <Dictation
        key={sheet.id}
        line={line}
        opening={opening}
        edges={edges}
        speaker={speaker ?? null}
        onQuit={back}
        onDone={(result) => {
          recordDictation(line.id, dictationMarks(line.plies, result.missed), sayOrigin);
          play('done');
          setSheet({ ...sheet, result });
        }}
      />
    );
  }

  if (round > 0 && mode !== 'dictate') {
    const quit = () => setRound(0);
    if (mode === 'letters') return <LettersDrill key={round} onDone={done} onQuit={quit} />;
    if (mode === 'hear') {
      return <HearMoves key={round} pool={pool} total={QUESTIONS} edges={edges} speaker={speaker ?? null} onDone={done} onQuit={quit} />;
    }
    return <MovesDrill key={round} pool={pool} direction={mode} edges={edges} onDone={done} onQuit={quit} />;
  }

  return (
    <div className="page notation">
      <div className="notation-start">
        <h1>Notasi catur</h1>
        {result ? (
          <div role="status">
            <p className="blitz-score">
              <strong>{result.right}</strong> benar dari {result.total}
            </p>
            {result.missed.length > 0 && <p>Petak tujuan yang meleset:</p>}
            <MissedList items={result.missed} />
          </div>
        ) : (
          <p className="lede">Notasi adalah koordinat ditambah beberapa tanda. Kalau petaknya hafal, sisanya tinggal delapan aturan.</p>
        )}
        <div className="segmented" role="group" aria-label="Jenis latihan">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={mode === item.id}
              disabled={SPOKEN.includes(item.id) && speaker === null}
              onClick={() => {
                setMode(item.id);
                setResult(null);
              }}
            >
              {item.name}
            </button>
          ))}
        </div>
        <p>
          {MODES.find((item) => item.id === mode)!.text}
          {speaker === null && ` ${NO_VOICE}`}
        </p>
        {SPOKEN.includes(mode) && (
          <>
            {mode === 'hear' ? (
              <ChaseNote />
            ) : (
              <>
                <SourceField source={source} />
                <p>
                  {source.lines.filter((line) => dictated.includes(line.id)).length} dari {source.lines.length} varian di sini pernah tertulis
                  tanpa salah.
                </p>
              </>
            )}
            <label className="check">
              <input type="checkbox" checked={sayOrigin} onChange={(event) => setVoice({ sayOrigin: event.target.checked })} />
              <span>
                Sebut petak asalnya juga
                <small>
                  “Kuda b1 ke c3”, bukan hanya “kuda ke c3”. Bagus untuk permulaan, tetapi aturannya baru dihitung dikuasai setelah ini
                  dimatikan.
                </small>
              </span>
            </label>
            <VoiceCheck speaker={speaker} sample={sayOrigin ? 'Kuda b1 ke c3.' : 'Kuda ke c3.'} />
          </>
        )}
        {mode !== 'letters' && (
          <label className="check">
            <input type="checkbox" checked={edges} onChange={(event) => setEdges(event.target.checked)} />
            <span>Tampilkan huruf dan angka di tepi</span>
          </label>
        )}
        <button
          type="button"
          className="button"
          disabled={(SPOKEN.includes(mode) && !speaker) || (mode === 'dictate' && !source.lines.length)}
          onClick={() => {
            setResult(null);
            if (mode === 'dictate') return dictate();
            if (mode === 'hear') unlockVoice();
            setRound(Date.now());
          }}
        >
          {result ? 'Sekali lagi' : mode === 'letters' ? 'Mulai' : mode === 'dictate' ? 'Mulai dikte' : `Mulai ${QUESTIONS} soal`}
        </button>
      </div>

      <section aria-labelledby="judul-huruf">
        <h2 id="judul-huruf">Huruf bidak</h2>
        <p>ChessCraft, Lichess, dan Chess.com memakai huruf internasional. Buku berbahasa Indonesia sering memakai huruf di kolom kanan.</p>
        <table className="letters">
          <thead>
            <tr>
              <th scope="col">Bidak</th>
              <th scope="col">Internasional</th>
              <th scope="col">Indonesia</th>
            </tr>
          </thead>
          <tbody>
            {LETTERS.map((item) => (
              <tr key={item.piece}>
                <th scope="row">
                  <span className="letter-piece">
                    <Piece kind={item.piece as PieceKind} color="w" />
                  </span>
                  {item.name}
                </th>
                <td>{item.world}</td>
                <td>{item.local}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>Pion tidak punya huruf di keduanya. Awas: K, R, dan B ada di dua kolom dengan arti berbeda.</p>
      </section>

      <section aria-labelledby="judul-aturan">
        <h2 id="judul-aturan">Delapan aturan</h2>
        <ul className="rules">
          {TOPICS.map((topic) => (
            <li key={topic.id}>
              <span className="rule-example">{topic.example}</span>
              <div>
                <h3>{topic.name}</h3>
                <p>{topic.rule}</p>
              </div>
              <p className="rule-skill">
                <Meter label="Baca" value={skills[notationKey('read', topic.id)]} />
                <Meter label="Tulis" value={skills[notationKey('write', topic.id)]} />
                <Meter label="Dengar" value={skills[notationKey('hear', topic.id)]} />
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Petak mana yang sedang dikejar, supaya jelas dari mana soalnya datang. */
function ChaseNote() {
  const squares = useApp((state) => state.squares);
  const targets = useMemo(() => chaseTargets(squares), [squares]);
  const weak = targets.filter((target) => memoryOf(squares, target) !== undefined).map(({ square }) => square);
  if (!targets.length) return <p>Semua petak sudah hafal, jadi soalnya dipilih menurut aturan notasi.</p>;
  return (
    <p>
      Dua dari tiga soal menuju petak yang belum kamu hafal
      {weak.length ? `, terutama ${nameList([...new Set(weak)].slice(0, 3))}.` : ', mulai dari pusat papan.'} Daftarnya diambil dari latihan{' '}
      <Link to="/koordinat">Koordinat papan</Link>.
    </p>
  );
}

function Meter({ label, value }: { label: string; value: number | undefined }) {
  const tone = value === undefined ? 'none' : value >= NOTATION_KNOWN ? 'pink' : value >= 2 ? 'yellow' : 'white';
  const words = { none: 'belum dilatih', white: 'baru dikenal', yellow: 'hampir', pink: 'dikuasai' }[tone];
  return (
    <span>
      <i className={`day-${tone}`} /> {label}
      <span className="visually-hidden"> {words}</span>
    </span>
  );
}

interface DrillProps {
  onDone: (right: number, total: number) => void;
  onQuit: () => void;
}

interface MovesDrillProps extends DrillProps {
  pool: ReturnType<typeof notationPool>;
  direction: Exclude<Direction, 'hear'>;
  edges: boolean;
}

function MovesDrill({ pool, direction, edges, onDone, onQuit }: MovesDrillProps) {
  const recent = useRef<NotationItem[]>([]);
  const pick = () => {
    const item = pickNotation(pool, getState().notation, direction, recent.current);
    recent.current.push(item);
    return item;
  };
  const [item, setItem] = useState<NotationItem>(pick);
  const [count, setCount] = useState(1);
  const [right, setRight] = useState(0);
  const [verdict, setVerdict] = useState<{ right: boolean; message: string; tried?: BoardMove } | null>(null);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const side = turnOf(item.fen);

  const next = () => {
    if (count >= QUESTIONS) return onDone(right, QUESTIONS);
    setCount(count + 1);
    setItem(pick());
    setVerdict(null);
    setText('');
  };

  const settle = (ok: boolean, message: string, tried?: BoardMove) => {
    recordNotation(notationKey(direction, item.topic), ok);
    play(ok ? 'move' : 'wrong');
    if (ok) setRight(right + 1);
    setVerdict({ right: ok, message, tried });
  };

  const onMove = (move: BoardMove) => {
    const ok = move.from === item.from && move.to === item.to && (move.promotion ?? '') === (item.promotion ?? '');
    settle(ok, ok ? describe(item.san) : `Itu ${move.san}. ${item.san} berarti: ${lower(describe(item.san))}`, move);
  };

  const write = () => {
    if (!text.trim() || verdict) return;
    const checked = checkNotation(item, text);
    settle(checked.right, checked.message || describe(item.san));
  };

  useEffect(() => {
    if (direction === 'write' && !verdict) input.current?.focus({ preventScroll: true });
  }, [direction, verdict, item]);

  const move: BoardArrow = { from: item.from, to: item.to };
  const arrows: BoardArrow[] =
    direction === 'write' || (verdict && !verdict.right)
      ? [...(verdict?.tried && !verdict.right ? [{ from: verdict.tried.from, to: verdict.tried.to, tone: 'bad' as const }] : []), move]
      : [];

  return (
    <div className="page drill drill-notation">
      <div className="drill-prompt">
        <div className="drill-count">
          <span>
            Soal {count} dari {QUESTIONS}
          </span>
          <span>{right} benar</span>
          <button type="button" className="link-button" onClick={onQuit}>
            Berhenti
          </button>
        </div>
        <p className="target-name" aria-live="polite">
          {direction === 'read' || verdict ? item.san : side === 'w' ? 'Putih melangkah' : 'Hitam melangkah'}
        </p>
        <p className="drill-ask">
          {direction === 'read'
            ? `Mainkan langkah ini untuk ${side === 'w' ? 'Putih' : 'Hitam'}.`
            : `Tulis langkah yang ditunjuk panah.${item.promotion ? ` Pionnya menjadi ${LETTERS.find((entry) => entry.piece === item.promotion)!.name}.` : ''}`}
        </p>
      </div>
      <div className="drill-board">
        <Board
          fen={item.fen}
          orientation={side}
          edges={edges}
          movable={direction === 'read' && !verdict ? side : null}
          arrows={arrows}
          onMove={onMove}
          label="Papan notasi"
        />
      </div>
      <div className="drill-answer">
        {direction === 'write' && !verdict && (
          <form
            className="writer"
            onSubmit={(event) => {
              event.preventDefault();
              write();
            }}
          >
            <div className="writer-line">
              <input
                ref={input}
                value={text}
                inputMode="none"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-label="Notasi langkah"
                onChange={(event) => setText(event.target.value.slice(0, 10))}
              />
              <button type="button" className="button quiet" disabled={!text} onClick={() => setText(eraseLast(text))}>
                Hapus
              </button>
              <button type="submit" className="button" disabled={!text.trim()}>
                Periksa
              </button>
            </div>
            <div className="pad" role="group" aria-label="Papan ketik notasi">
              {[['K', 'Q', 'R', 'B', 'N', 'x', '+', '#'], [...'abcdefgh'], [...'12345678'], ['=', 'O-O', 'O-O-O']].map((row) => (
                <div key={row[0]} className={row.length === 8 ? 'pad-row' : 'pad-row pad-wide'}>
                  {row.map((char) => (
                    <button key={char} type="button" onClick={() => setText((text + char).slice(0, 10))}>
                      {char}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </form>
        )}
        <div className="drill-feedback" role="status">
          {verdict && (
            <>
              <p className={verdict.right ? 'status' : 'status status-bad'}>
                {verdict.right ? 'Benar.' : direction === 'write' ? `Kamu menulis ${text.trim()}.` : 'Belum tepat.'}
              </p>
              <p>{verdict.message}</p>
              {!verdict.right && <p>{topicById(item.topic).rule}</p>}
              <button type="button" className="button" autoFocus onClick={next}>
                {count >= QUESTIONS ? 'Lihat hasil' : 'Lanjut'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const lower = (text: string) => text[0].toLowerCase() + text.slice(1);
/** Tanda rokade dihapus sekaligus, yang lain satu huruf. */
const eraseLast = (text: string) => (/O$/.test(text) ? text.replace(/(-?O)+$/, '') : text.slice(0, -1));

interface LetterCard {
  /** Huruf ke bidak, atau sebaliknya. */
  ask: 'piece' | 'letter';
  item: (typeof LETTERS)[number];
}

function LettersDrill({ onDone, onQuit }: DrillProps) {
  const [cards, setCards] = useState<LetterCard[]>(() =>
    shuffle([...LETTERS, ...LETTERS].map((item, index) => ({ item, ask: index < LETTERS.length ? 'piece' : 'letter' }))),
  );
  const [total] = useState(cards.length);
  const missed = useRef(new Set<string>());
  const [wrong, setWrong] = useState<string | null>(null);
  const card = cards[0];

  const answer = (piece: string) => {
    if (piece === card.item.piece) {
      play('move');
      const rest = cards.slice(1);
      // Kartu yang salah kembali di akhir tumpukan sampai benar tanpa bantuan.
      const pile = wrong === null ? rest : [...rest, card];
      setWrong(null);
      if (!pile.length) {
        recordNotation('letters', missed.current.size === 0);
        onDone(total - missed.current.size, total);
      } else setCards(pile);
      return;
    }
    play('wrong');
    missed.current.add(`${card.ask}${card.item.piece}`);
    const picked = LETTERS.find((item) => item.piece === piece)!;
    setWrong(
      card.ask === 'piece'
        ? `${card.item.world} berarti ${card.item.name}. ${upper(picked.name)} ditulis ${picked.world}${picked.local === card.item.world ? `, walau di notasi Indonesia ditulis ${picked.local}` : ''}.`
        : `${upper(card.item.name)} ditulis ${card.item.world}. ${picked.world} berarti ${picked.name}${picked.world === card.item.local ? ` di notasi internasional` : ''}.`,
    );
  };

  return (
    <div className="page drill drill-letters">
      <div className="drill-prompt">
        <div className="drill-count">
          <span>{cards.length} kartu lagi</span>
          <button type="button" className="link-button" onClick={onQuit}>
            Berhenti
          </button>
        </div>
        {card.ask === 'piece' ? (
          <p className="target-name" aria-live="polite">
            {card.item.world}
          </p>
        ) : (
          <div className="target-piece" role="img" aria-label={upper(card.item.name)}>
            <Piece kind={card.item.piece as PieceKind} color="w" />
          </div>
        )}
        <p className="drill-ask">{card.ask === 'piece' ? 'Bidak apa ini di notasi internasional?' : 'Apa hurufnya di notasi internasional?'}</p>
      </div>
      <div className="drill-answer">
        <div className="letter-choices" role="group" aria-label="Jawaban">
          {LETTERS.map((item) => (
            <button key={item.piece} type="button" onClick={() => answer(item.piece)}>
              {card.ask === 'piece' ? (
                <>
                  <span className="letter-piece">
                    <Piece kind={item.piece as PieceKind} color="w" />
                  </span>
                  {item.name}
                </>
              ) : (
                <span className="letter-big">{item.world}</span>
              )}
            </button>
          ))}
        </div>
        <div className="drill-feedback" role="status">
          {wrong && (
            <>
              <p className="status status-bad">{wrong}</p>
              <p className="drill-next">Pilih jawaban yang benar untuk lanjut.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const upper = (text: string) => text[0].toUpperCase() + text.slice(1);
