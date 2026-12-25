import { useEffect, useMemo, useRef, useState } from 'react';
import { ANCHORS } from '../data/anchors';
import {
  answers,
  colorReason,
  FILES,
  isDark,
  itemName,
  KNOWN,
  partOf,
  RANKS,
  skillKey,
  squaresOf,
  type Question,
  type Supply,
} from '../domain/coords';
import { play } from '../domain/sound';
import { aloud, hearWords, soundsAlike } from '../domain/spoken';
import { getState, recordSquare, useApp } from '../domain/store';
import { unlockVoice } from '../domain/voice';
import { SquareGrid } from './SquareGrid';
import { SquarePad } from './SquarePad';
import { useNarration } from './useVoice';
import { SILENT, SpellTip } from './VoicePicker';

export const SECONDS = 60;

/** Satu jawaban pertama untuk satu soal. */
export interface Entry extends Question {
  right: boolean;
  ms: number;
}

export type Pace = 'calm' | 'sprint';

interface DrillProps {
  pace: Pace;
  /** Jumlah soal, Infinity untuk sesi yang dibatasi waktu. */
  total: number;
  /** Dipanggil sekali saat sesi dibuka. */
  supply: () => Supply;
  edges: boolean;
  /** Pembaca petak untuk soal suara. `undefined` selama daftar suaranya belum datang, `null` kalau tidak ada. */
  speaker?: SpeechSynthesisVoice | null;
  onDone: (log: Entry[]) => void;
  onQuit: () => void;
}

export function CoordsDrill({ pace, total, supply, edges, speaker, onDone, onQuit }: DrillProps) {
  // Pemasok dan soal pertamanya dibuat bersamaan, supaya pemanggilan ganda di mode pengembangan tidak melewatkan soal.
  const [session] = useState(() => {
    const source = supply();
    return { source, first: source.next(0)! };
  });
  const [question, setQuestion] = useState(session.first);
  const { drill, side, item } = question;
  const [wrong, setWrong] = useState<{ given: string } | null>(null);
  /** Jawaban terakhir yang benar, namanya tetap tampil sebentar di petaknya. */
  const [echo, setEcho] = useState<Question | null>(null);
  const [typed, setTyped] = useState('');
  const [left, setLeft] = useState(SECONDS);
  const log = useRef<Entry[]>([]);
  const shownAt = useRef(performance.now());
  const over = useRef(false);
  const callNames = useApp((state) => state.settings.callNames);
  const hearing = drill === 'hear';
  /** Ketukan sebelum petaknya terdengar pasti tebakan atau ketukan ganda, jadi diabaikan. */
  const heard = useRef(!hearing);
  const [repeat, setRepeat] = useState(0);
  const [silent, setSilent] = useState(false);
  /** Jumlah jawaban saat soal suara diganti soal tertulis. Kabarnya tampil sampai soal itu dijawab. */
  const [swappedAt, setSwappedAt] = useState<number | null>(null);
  /** Sesi campuran: soal tertulis dan soal suara, dan yang terakhir punya pengganti. */
  const mixed = session.source.unheard !== undefined;
  const unlocked = useRef(false);

  const finish = () => {
    if (over.current) return;
    over.current = true;
    // Waktu habis tanpa satu jawaban pun, misalnya karena suaranya tidak keluar: tidak ada yang perlu dicatat.
    if (!log.current.length) return onQuit();
    play('done');
    onDone(log.current);
  };

  const next = () => {
    setWrong(null);
    setTyped('');
    const picked = session.source.next(log.current.length);
    if (!picked) return finish();
    shownAt.current = performance.now();
    heard.current = picked.drill !== 'hear';
    setQuestion(picked);
  };

  /** Sisa soal suara diganti soal tertulis. Soal yang sudah dijawab salah tetap diselesaikan dulu. */
  const write = (broken: boolean) => {
    session.source.unheard?.(wrong ? null : question);
    if (broken) setSwappedAt(log.current.length);
    if (!wrong) next();
  };

  /** `given` adalah petak, lajur, baris, atau warna yang dijawab. */
  const submit = (given: string, right: boolean) => {
    if (over.current || !heard.current) return;
    // Di sesi campuran tidak ada tombol mulai yang pasti disentuh, jadi izin bersuara diminta di jawaban pertama.
    if (mixed && speaker && !unlocked.current) {
      unlocked.current = true;
      unlockVoice();
    }
    if (wrong) {
      // Soal yang salah baru selesai setelah dijawab dengan benar.
      if (right && pace === 'calm') {
        play('move');
        setEcho(question);
        next();
      }
      return;
    }
    const ms = performance.now() - shownAt.current;
    log.current.push({ ...question, right, ms });
    recordSquare(item, side, { right, ms, drill, helped: edges && drill !== 'color', given: drill === 'color' ? undefined : given });
    if (right) {
      play('move');
      setEcho(question);
      next();
    } else {
      play('wrong');
      setEcho(null);
      setTyped('');
      setWrong({ given });
      session.source.missed(question, log.current.length);
    }
  };

  useNarration({
    speaker: hearing ? (speaker ?? null) : null,
    step: [log.current.length, wrong ? 'salah' : 'soal', repeat].join('/'),
    // Dalam 60 detik, koreksinya hanya terlihat supaya waktunya tidak habis untuk mendengar.
    lines: (wrong && pace === 'sprint' ? [] : hearWords(item, wrong ? partOf(item, wrong.given) : undefined)).map((text) =>
      aloud(text, callNames),
    ),
    gap: null,
    onStart: () => {
      if (heard.current) return;
      heard.current = true;
      shownAt.current = performance.now();
    },
    onFail: () => (mixed ? write(true) : setSilent(true)),
  });

  const latest = useRef({ next, finish, write });
  latest.current = { next, finish, write };

  const speechless = hearing && mixed && speaker === null;
  useEffect(() => {
    if (speechless) latest.current.write(true);
  }, [speechless]);

  useEffect(() => {
    if (pace !== 'sprint') return;
    const end = Date.now() + SECONDS * 1000;
    const timer = setInterval(() => {
      const rest = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(rest);
      if (rest === 0) latest.current.finish();
    }, 200);
    return () => clearInterval(timer);
  }, [pace]);

  useEffect(() => {
    if (!wrong || pace !== 'sprint') return;
    const timer = setTimeout(() => latest.current.next(), 1300);
    return () => clearTimeout(timer);
  }, [wrong, pace]);

  const press = (char: string) => {
    if (drill !== 'name') return;
    if (item.length === 1) {
      if (FILES.includes(char) === FILES.includes(item)) submit(char, char === item);
      return;
    }
    if (FILES.includes(char)) setTyped(char);
    else if (typed) {
      submit(typed + char, typed + char === item);
      setTyped('');
    }
  };

  const keys = useRef(press);
  keys.current = (char) => {
    if (drill === 'color') {
      if (char === 't' || char === 'g') submit(char, isDark(item) === (char === 'g'));
    } else press(char);
  };
  useEffect(() => {
    const listen = (event: globalThis.KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
      const char = event.key.toLowerCase();
      if (/^[a-h1-8t]$/.test(char)) keys.current(char);
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const target = useMemo(() => new Set(squaresOf(item)), [item]);
  /** Dua latihan yang dijawab dengan menyentuh papan. */
  const tapping = drill === 'find' || hearing;
  const echoed = echo && echo.drill !== 'name' && echo.item.length === 2 ? echo.item : null;
  const givenSquare = wrong?.given.length === 2 ? wrong.given : null;
  const count = Math.min(log.current.length + (wrong ? 0 : 1), total);
  const score = log.current.filter((entry) => entry.right).length;
  const lit = drill === 'name' || (wrong && tapping);

  const explain = () => {
    if (!wrong) return null;
    if (drill === 'color') return `Bukan, ${item} ${isDark(item) ? 'gelap' : 'terang'}. ${colorReason(item)}`;
    const said = itemName(partOf(item, wrong.given));
    return tapping ? `Itu ${said}. ${upper(itemName(item))} menyala.` : `Bukan ${said}, itu ${itemName(item)}.`;
  };

  return (
    <div className={`page drill drill-${drill}`}>
      <div className="drill-prompt">
        <div className="drill-count">
          {pace === 'sprint' ? (
            <span role="timer" aria-label={`${left} detik tersisa`}>
              {`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
            </span>
          ) : (
            <span>
              Soal {count} dari {total}
            </span>
          )}
          <span>{score} benar</span>
          <button type="button" className="link-button" onClick={onQuit}>
            Berhenti
          </button>
        </div>
        <p className="target-name" aria-live="polite">
          {drill === 'name'
            ? item.length === 1 && FILES.includes(item)
              ? 'Lajur apa?'
              : item.length === 1
                ? 'Baris apa?'
                : 'Petak apa?'
            : hearing && !wrong
              ? 'Dengarkan'
              : item}
        </p>
        <p className="drill-ask">
          {drill === 'find' && (item.length === 2 ? 'Ketuk petaknya.' : `Ketuk petak mana pun di ${FILES.includes(item) ? 'lajur' : 'baris'} ini.`)}
          {hearing && (item.length === 2 ? 'Ketuk petak yang disebut.' : 'Ketuk petak mana pun di garis yang disebut.')}
          {drill === 'name' && (item.length === 2 ? 'Huruf dulu, lalu angka.' : 'Pilih jawabannya.')}
          {drill === 'color' && 'Terang atau gelap?'}
        </p>
      </div>

      {drill !== 'color' && (
        <div className="drill-board">
          <SquareGrid
            orientation={side}
            edges={edges}
            named={false}
            label={side === 'w' ? 'Papan dari sisi Putih' : 'Papan dari sisi Hitam'}
            onPick={tapping ? (square) => submit(square, answers(item, square)) : undefined}
            classOf={(square) =>
              `${lit && target.has(square) ? 'mark' : ''} ${tapping && givenSquare === square ? 'wrong' : ''}`
            }
            textOf={(square) =>
              wrong && (square === givenSquare || square === item) && (tapping || square === item)
                ? square
                : !wrong && tapping && square === echoed
                  ? square
                  : null
            }
          />
        </div>
      )}

      <div className="drill-answer">
        {drill === 'name' && (
          <SquarePad
            files={item.length === 2 || FILES.includes(item)}
            ranks={item.length === 2 || RANKS.includes(item)}
            typed={typed}
            locked={item.length === 2 && !typed}
            onPress={press}
          />
        )}
        {drill === 'color' && (
          <div className="shades" role="group" aria-label="Jawaban">
            <button type="button" className="shade-light" onClick={() => submit('t', !isDark(item))}>
              Terang
            </button>
            <button type="button" className="shade-dark" onClick={() => submit('g', isDark(item))}>
              Gelap
            </button>
          </div>
        )}
        {hearing && (
          <div className="row">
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
            {mixed && !wrong && (
              <button type="button" className="button quiet" onClick={() => write(false)}>
                Tanpa suara
              </button>
            )}
          </div>
        )}
        {silent && <p className="status status-bad">{SILENT}</p>}
        {swappedAt === log.current.length && (
          <p className="status">Suaranya tidak keluar, jadi soal suara hari ini diganti soal tertulis.</p>
        )}
        <div className="drill-feedback" role="status">
          {wrong ? (
            <>
              <p className="status status-bad">{explain()}</p>
              {hearing && !callNames && soundsAlike(item, partOf(item, wrong.given)) ? (
                <SpellTip />
              ) : (
                drill !== 'color' && <p>{ANCHORS[item]}</p>
              )}
              {pace === 'calm' && (
                <p className="drill-next">
                  {tapping && 'Ketuk yang menyala untuk lanjut.'}
                  {drill === 'name' && 'Tekan jawaban yang benar untuk lanjut.'}
                  {drill === 'color' && 'Pilih warna yang benar untuk lanjut.'}
                </p>
              )}
            </>
          ) : (
            echo && (
              <p>
                Benar, <strong>{itemName(echo.item)}</strong>.
                {pace === 'calm' && (getState().squares[skillKey(echo.drill, echo.side, echo.item)] ?? 0) >= KNOWN && ' Yang ini sudah hafal.'}
              </p>
            )
          )}
        </div>
      </div>
    </div>
  );
}

const upper = (text: string) => (text.length === 2 ? text : text[0].toUpperCase() + text.slice(1));
