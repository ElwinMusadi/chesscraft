import { Chess } from 'chess.js';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Missing } from '../App';
import { Board, type BoardArrow, type BoardMove } from '../components/Board';
import { ALSO, ENDGAMES, taskId, type EndgameLesson, type EndgameTask } from '../data/endgames';
import { boardKey, countPieces, endingOf, holding, randomTask, reply, taskSide, valueOf, type Ending } from '../domain/endgame';
import { play } from '../domain/sound';
import { recordEndgame, useApp } from '../domain/store';
import type { Tables } from '../engine/table';
import { useEngine } from '../engine/useEngine';
import { useTables } from '../engine/useTables';

export function EndgameLessonPage() {
  const { slug } = useParams();
  const lesson = ENDGAMES.find((item) => item.slug === slug);
  if (!lesson) return <Missing text="Endgame ini tidak ditemukan." />;
  return <Lesson key={lesson.slug} lesson={lesson} />;
}

function Lesson({ lesson }: { lesson: EndgameLesson }) {
  const solved = useApp((state) => state.endgames);
  const { tables, failed } = useTables();
  const isDone = (index: number) => solved.includes(taskId(lesson, index));
  const [index, setIndex] = useState(() => Math.max(0, lesson.tasks.findIndex((_, at) => !solved.includes(taskId(lesson, at)))));
  const [attempt, setAttempt] = useState(0);
  const [free, setFree] = useState<EndgameTask | null>(null);

  useEffect(() => {
    document.title = `${lesson.name} | ChessCraft`;
  }, [lesson.name]);

  const open = (target: number) => {
    setFree(null);
    setIndex(target);
    setAttempt(attempt + 1);
  };

  const shuffleTask = () => {
    if (!tables || !lesson.random) return;
    const { kind, side } = lesson.random;
    setFree({
      fen: randomTask(tables, kind, side),
      ask: side === 'w' ? 'Posisi acak. Putih menang.' : 'Posisi acak. Kamu Hitam, tahan remis.',
      hint: lesson.ideas[0],
    });
    setAttempt(attempt + 1);
  };

  const task = free ?? lesson.tasks[index];
  const following = ENDGAMES[ENDGAMES.indexOf(lesson) + 1];
  const shared = {
    task,
    onRestart: () => setAttempt(attempt + 1),
    onSolved: () => {
      if (!free) recordEndgame(taskId(lesson, index));
    },
    more: free ? (
      <button type="button" className="button" onClick={shuffleTask}>
        Posisi acak lagi
      </button>
    ) : index + 1 < lesson.tasks.length ? (
      <button type="button" className="button" onClick={() => open(index + 1)}>
        Soal berikutnya
      </button>
    ) : following ? (
      <Link className="button" to={`/endgame/${following.slug}`}>
        Berikutnya: {following.name}
      </Link>
    ) : (
      <Link className="button" to="/endgame">
        Kembali ke daftar
      </Link>
    ),
  };

  return (
    <div className="page endgame">
      <div className="training-head">
        <div>
          <h1>{lesson.name}</h1>
          <Link to="/endgame">Semua endgame</Link>
        </div>
        <div className="row">
          <div className="segmented tasks" role="group" aria-label="Pilih soal">
            {lesson.tasks.map((_, at) => (
              <button
                key={at}
                type="button"
                aria-pressed={!free && index === at}
                aria-label={`Soal ${at + 1}${isDone(at) ? ', selesai' : ''}`}
                className={isDone(at) ? 'done' : undefined}
                onClick={() => open(at)}
              >
                {at + 1}
              </button>
            ))}
          </div>
          {lesson.random && (
            <button type="button" className="button quiet" disabled={!tables} onClick={shuffleTask}>
              Posisi acak
            </button>
          )}
        </div>
      </div>
      {task.line ? (
        <LinePlay key={attempt} also={ALSO[taskId(lesson, index)]} {...shared} ideas={lesson.ideas} />
      ) : tables ? (
        <TablePlay key={attempt} tables={tables} {...shared} ideas={lesson.ideas} />
      ) : (
        <p role="status">{failed ? 'Lawan gagal disiapkan. Muat ulang halaman ini.' : 'Menyiapkan lawan yang sempurna, sebentar.'}</p>
      )}
    </div>
  );
}

interface PlayProps {
  task: EndgameTask;
  ideas: string[];
  more: React.ReactNode;
  onSolved: () => void;
  onRestart: () => void;
}

interface Slip {
  san: string;
  fen: string;
  move: { from: string; to: string };
  text: string;
  fixes: { from: string; to: string }[];
}

const keepWord = (side: 'w' | 'b') => (side === 'w' ? 'menang' : 'remis');

function TablePlay({ task, tables, ideas, more, onSolved, onRestart }: PlayProps & { tables: Tables }) {
  const side = taskSide(task);
  const withPawn = /p/i.test(task.fen.split(' ')[0]);
  const ask = useEngine();
  const [moves, setMoves] = useState<string[]>([]);
  const [slip, setSlip] = useState<Slip | null>(null);
  const [clean, setClean] = useState(true);
  const [hint, setHint] = useState(false);
  const [shown, setShown] = useState<BoardArrow | null>(null);
  const [ending, setEnding] = useState<Ending | null>(null);

  const game = useMemo(() => {
    const chess = new Chess(task.fen);
    for (const move of moves) chess.move(move);
    const seen = new Set<string>();
    const past = new Chess(task.fen);
    for (const move of moves) seen.add(boardKey(past.move(move).after));
    return { chess, fen: chess.fen(), last: chess.history({ verbose: true }).at(-1) ?? null, seen };
  }, [task.fen, moves]);

  const mine = moves.filter((_, at) => (at % 2 === 0) === (task.fen.split(' ')[1] === side)).length;
  const myTurn = game.chess.turn() === side;
  const fastest = useMemo(() => {
    const plies = countPieces(task.fen) === 3 ? valueOf(tables, task.fen) : null;
    return plies === null || withPawn ? null : Math.ceil(plies / 2);
  }, [tables, task.fen, withPawn]);

  const advance = (list: string[]) => {
    const chess = new Chess(task.fen);
    for (const move of list) chess.move(move);
    const made = list.filter((_, at) => (at % 2 === 0) === (task.fen.split(' ')[1] === side)).length;
    const end = endingOf(chess, side, withPawn, made);
    setMoves(list);
    setShown(null);
    if (!end) return;
    setEnding(end);
    if (end.kind === 'spoiled') {
      setClean(false);
      play('wrong');
    } else {
      play('done');
      if (clean) onSolved();
    }
  };

  useEffect(() => {
    if (myTurn || ending || slip) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const san =
        countPieces(game.fen) === 3
          ? reply(tables, game.fen, game.seen)?.san
          : (await ask(game.fen, { budget: 300 })).move;
      if (stale || !san) return;
      play('move');
      advance([...moves, san]);
    }, 380);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [game, myTurn, ending, slip]);

  const onMove = (move: BoardMove) => {
    const exact = countPieces(game.fen) === 3;
    if (exact) {
      const right = holding(tables, game.fen);
      const kept = right.find(
        ({ move: item }) => item.from === move.from && item.to === move.to && (item.promotion ?? '') === (move.promotion ?? ''),
      );
      if (!kept) {
        const after = new Chess(game.fen);
        after.move(move);
        const why = after.isStalemate() ? 'Itu pat.' : side === 'w' ? `${move.san} melepas kemenangan.` : `${move.san} kalah.`;
        const names = right.slice(0, 3).map((item) => item.move.san);
        const fix =
          right.length === 1
            ? `Hanya ${names[0]} yang ${keepWord(side)}.`
            : right.length <= 3
              ? `Yang ${keepWord(side)}: ${names.join(', ')}.`
              : `Yang terbaik ${names[0]}.`;
        play('wrong');
        setClean(false);
        setShown(null);
        setSlip({
          san: move.san,
          fen: after.fen(),
          move,
          text: `${why} ${fix}`,
          fixes: right.slice(0, right.length <= 3 ? 3 : 1).map((item) => ({ from: item.move.from, to: item.move.to })),
        });
        return;
      }
    }
    play('move');
    advance([...moves, move.san]);
  };

  const result = () => {
    if (!ending) return '';
    if (ending.kind === 'spoiled') return `Remis, ${ending.why}.`;
    if (ending.kind === 'mate') return `Mat dalam ${mine} langkah.${fastest && fastest < mine ? ` Tercepatnya ${fastest}.` : fastest ? ' Tidak bisa lebih cepat.' : ''}`;
    if (ending.kind === 'promoted') return 'Pion berpromosi dan tidak bisa diambil. Sisanya tinggal mat dasar.';
    if (ending.kind === 'stalemate') return 'Pat. Lawan tidak bisa menembus.';
    if (ending.kind === 'bare') return 'Tidak ada lagi bidak yang bisa memberi mat. Remis.';
    return `Kamu bertahan ${mine} langkah tanpa salah. Remis.`;
  };

  return (
    <div className="trainer">
      <div className="trainer-board">
        <Board
          fen={game.fen}
          orientation={side}
          movable={ending || slip || !myTurn ? null : side}
          lastMove={game.last}
          arrows={slip ? [{ ...slip.move, tone: 'bad' }, ...slip.fixes] : shown ? [shown] : []}
          zone={hint && moves.length === 0 && task.zone ? task.zone.split(' ') : undefined}
          onMove={onMove}
          label={`Papan endgame, kamu ${side === 'w' ? 'Putih' : 'Hitam'}`}
        />
      </div>
      <div className="trainer-side endgame-side">
        <p className="status">{task.ask}</p>
        {!ending && !slip && (
          <p role="status">
            {myTurn ? 'Giliranmu.' : 'Lawan melangkah.'}
            {fastest && !moves.length ? ` Paling cepat mat dalam ${fastest} langkah.` : ''}
            {moves.length > 0 && side === 'b' ? ` Langkah ${mine} dari 12.` : ''}
          </p>
        )}
        {slip && (
          <>
            <p className="status status-bad" role="status">
              {slip.text}
            </p>
            <div className="row">
              <button type="button" className="button" autoFocus onClick={() => setSlip(null)}>
                Ulangi langkah ini
              </button>
              <button type="button" className="button quiet" onClick={onRestart}>
                Mulai dari awal
              </button>
            </div>
          </>
        )}
        {ending && (
          <>
            <p className={ending.kind === 'spoiled' ? 'status status-bad' : 'status'} role="status">
              {result()}
            </p>
            {ending.kind !== 'spoiled' && !clean && <p>Selesai, tetapi belum bersih. Ulangi tanpa salah supaya soalnya ditandai.</p>}
            <div className="row">
              {ending.kind !== 'spoiled' && clean ? (
                <>
                  {more}
                  <button type="button" className="button quiet" onClick={onRestart}>
                    Ulangi
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="button" onClick={onRestart}>
                    Ulangi
                  </button>
                  {ending.kind !== 'spoiled' && <span className="quiet-more">{more}</span>}
                </>
              )}
            </div>
          </>
        )}
        {!ending && !slip && (
          <Help
            hint={hint}
            text={task.hint}
            onHint={() => setHint(!hint)}
            onShow={
              countPieces(game.fen) !== 3
                ? null
                : myTurn
                  ? () => {
                      const [best] = holding(tables, game.fen);
                      setClean(false);
                      setShown({ from: best.move.from, to: best.move.to });
                    }
                  : undefined
            }
          />
        )}
        <Ideas ideas={ideas} />
      </div>
    </div>
  );
}

function LinePlay({ task, also, ideas, more, onSolved, onRestart }: PlayProps & { also: (string[] | null)[] }) {
  const side = taskSide(task);
  const plies = useMemo(() => {
    const chess = new Chess(task.fen);
    return task.line!.split(' ').map((san) => chess.move(san));
  }, [task]);
  const [at, setAt] = useState(0);
  const [clean, setClean] = useState(true);
  const [hint, setHint] = useState(false);
  const [shown, setShown] = useState(false);
  const [message, setMessage] = useState<{ tone: 'bad' | 'same'; text: string } | null>(null);
  const [again, setAgain] = useState(0);
  const over = at >= plies.length;
  const ply = plies[at];
  const fen = at ? plies[at - 1].after : task.fen;
  const myTurn = !over && ply.color === side;

  const step = () => {
    setAt(at + 1);
    setMessage(null);
    setShown(false);
    if (at + 1 < plies.length) return play('move');
    play('done');
    if (clean) onSolved();
  };

  useEffect(() => {
    if (over || myTurn) return;
    const timer = setTimeout(step, 650);
    return () => clearTimeout(timer);
  }, [at, over, myTurn]);

  const onMove = (move: BoardMove) => {
    if (move.san === ply.san) return step();
    // Bidak yang ditarik dikembalikan dengan menggambar ulang papan.
    setAgain(again + 1);
    if (also[at]?.includes(move.san)) {
      setMessage({ tone: 'same', text: `${move.san} juga tetap ${keepWord(side)}, jadi tidak dihitung salah. Di sini kita melatih jalan yang paling mudah diingat. Coba yang lain.` });
      return;
    }
    play('wrong');
    setClean(false);
    setMessage({ tone: 'bad', text: side === 'w' ? `${move.san} melepas kemenangan.` : `${move.san} kalah.` });
  };

  const note = at ? (task.notes?.[at - 1] ?? (task.notes?.[at - 2] && plies[at - 1].color !== side ? task.notes[at - 2] : '')) : '';

  return (
    <div className="trainer">
      <div className="trainer-board">
        <Board
          key={again}
          fen={fen}
          orientation={side}
          movable={myTurn ? side : null}
          lastMove={at ? plies[at - 1] : null}
          arrow={shown && myTurn ? ply : null}
          zone={hint && task.zone ? task.zone.split(' ') : undefined}
          onMove={onMove}
          label={`Papan endgame, kamu ${side === 'w' ? 'Putih' : 'Hitam'}`}
        />
      </div>
      <div className="trainer-side endgame-side">
        <p className="status">{task.ask}</p>
        {note && <p className="line-note">{note}</p>}
        {!over && (
          <p role="status" className={message?.tone === 'bad' ? 'status-bad' : undefined}>
            {message?.text ?? (myTurn ? 'Giliranmu.' : 'Lawan melangkah.')}
          </p>
        )}
        {over && (
          <>
            <p role="status">{clean ? 'Selesai tanpa salah.' : 'Selesai, tetapi belum bersih. Ulangi tanpa salah supaya soalnya ditandai.'}</p>
            <div className="row">
              {clean ? (
                <>
                  {more}
                  <button type="button" className="button quiet" onClick={onRestart}>
                    Ulangi
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="button" onClick={onRestart}>
                    Ulangi
                  </button>
                  <span className="quiet-more">{more}</span>
                </>
              )}
            </div>
          </>
        )}
        {!over && (
          <Help
            hint={hint}
            text={task.hint}
            onHint={() => setHint(!hint)}
            onShow={
              myTurn
                ? () => {
                    setClean(false);
                    setShown(true);
                  }
                : undefined
            }
          />
        )}
        <Ideas ideas={ideas} />
      </div>
    </div>
  );
}

/** `onShow` null berarti soal ini tidak punya langkah pasti untuk ditunjukkan, jadi tombolnya tidak ada. */
function Help({ hint, text, onHint, onShow }: { hint: boolean; text: string; onHint: () => void; onShow?: (() => void) | null }) {
  return (
    <div className="help">
      <div className="row">
        <button type="button" className="button quiet" aria-expanded={hint} onClick={onHint}>
          {hint ? 'Tutup petunjuk' : 'Petunjuk'}
        </button>
        {onShow !== null && (
          <button type="button" className="button quiet" disabled={!onShow} onClick={onShow}>
            Tunjukkan langkah
          </button>
        )}
      </div>
      {hint && <p className="notice">{text}</p>}
    </div>
  );
}

function Ideas({ ideas }: { ideas: string[] }) {
  return (
    <section className="endgame-ideas" aria-label="Cara bermain">
      <h2>Cara bermain</h2>
      <ul className="ideas">
        {ideas.map((idea) => (
          <li key={idea}>{idea}</li>
        ))}
      </ul>
    </section>
  );
}
