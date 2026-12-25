import { Chess } from 'chess.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Board } from '../components/Board';
import { numbered } from '../components/Catalog';
import { focusQuietly } from '../components/focus';
import { SIDE_NAMES } from '../components/Sheet';
import { SourceField, useSource } from '../components/Source';
import { shuffle } from '../domain/blitz';
import {
  buildBook,
  cupScore,
  drawRounds,
  formatScore,
  LEVELS,
  MOVE_LIMIT,
  RESULT_TEXT,
  ROUNDS,
  verdict,
  type CupRound,
  type Result,
} from '../domain/cup';
import { findCourse } from '../domain/library';
import { positionKey } from '../domain/pgn';
import { play } from '../domain/sound';
import { recordCupRound, startCup, useApp } from '../domain/store';
import type { Course } from '../domain/types';
import { useEngine } from '../engine/useEngine';

/** Meja 5 di babak pertama, meja 1 di babak terakhir. */
const tableOf = (round: number) => ROUNDS - round;

export function CupPage() {
  const rounds = useApp((state) => state.cup);
  const best = useApp((state) => state.cupBest);
  const [seated, setSeated] = useState<number | null>(null);
  const source = useSource();
  const valid = rounds.length === ROUNDS && rounds.every((round) => findCourse(round.slug));

  if (!valid) {
    return (
      <div className="page mode-start">
        <h1>Turnamen</h1>
        <p className="lede">
          Lima babak, masing-masing dari satu pembukaanmu. Lawan mengikuti teori selama bisa, lalu bermain sendiri. Babak
          pertama di meja 5, dan lawan makin kuat sampai meja 1.
        </p>
        <p>
          Partai yang belum selesai setelah {MOVE_LIMIT} langkah dinilai komputer: menang, remis, atau kalah.
        </p>
        <SourceField source={source} label="Pembukaan yang diundi" />
        <button
          type="button"
          className="button"
          disabled={!source.chosen.length}
          onClick={() => startCup(drawRounds(source.chosen, shuffle))}
        >
          Undi lima babak
        </button>
        {best > 0 && (
          <p>
            Skor terbaikmu {formatScore(best)} dari {ROUNDS}.
          </p>
        )}
      </div>
    );
  }

  if (seated !== null) {
    return (
      <CupGame
        key={seated}
        course={findCourse(rounds[seated].slug)!}
        round={seated}
        rounds={rounds}
        onLeave={() => setSeated(null)}
      />
    );
  }

  const next = rounds.findIndex((round) => round.result === null);
  const score = cupScore(rounds);
  return (
    <div className="page cup">
      <h1>{next < 0 ? `Skor akhir ${formatScore(score)} dari ${ROUNDS}` : 'Turnamen'}</h1>
      <p className="lede">
        {next < 0
          ? score >= best
            ? 'Ini skor terbaikmu.'
            : `Skor terbaikmu ${formatScore(best)}.`
          : `Babak ${next + 1} di meja ${tableOf(next)}. Partai yang kamu tinggalkan di tengah jalan dimulai ulang.`}
      </p>
      <table className="course-table cup-table">
        <thead>
          <tr>
            <th scope="col">Pembukaan</th>
            <th scope="col">Meja</th>
            <th scope="col">Warna</th>
            <th scope="col">Hasil</th>
          </tr>
        </thead>
        <tbody>
          {rounds.map((round, index) => {
            const course = findCourse(round.slug)!;
            return (
              <tr key={index} className={index === next ? 'next' : undefined}>
                <th scope="row">{course.name}</th>
                <td>{tableOf(index)}</td>
                <td>{SIDE_NAMES[course.side]}</td>
                <td className="ink-moves">{round.result === null ? '' : RESULT_TEXT[round.result]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="row">
        {next >= 0 && (
          <button type="button" className="button" onClick={() => setSeated(next)}>
            Mulai babak {next + 1}
          </button>
        )}
        <button type="button" className={next < 0 ? 'button' : 'button quiet'} onClick={() => startCup([])}>
          {next < 0 ? 'Turnamen baru' : 'Mundur dari turnamen'}
        </button>
      </div>
    </div>
  );
}

interface Ending {
  result: Result;
  reason: string;
}

function CupGame({
  course,
  round,
  rounds,
  onLeave,
}: {
  course: Course;
  round: number;
  rounds: CupRound[];
  onLeave: () => void;
}) {
  const [moves, setMoves] = useState<string[]>([]);
  const [ending, setEnding] = useState<Ending | null>(null);
  const saved = useRef(false);
  const ask = useEngine();
  const book = useMemo(() => buildBook(course), [course]);
  const side = course.side;

  const game = useMemo(() => {
    const chess = new Chess();
    for (const move of moves) chess.move(move);
    const history = chess.history({ verbose: true });
    // Langkah pertamamu yang berbeda dari teori kursus, untuk dibahas setelah partai.
    const left = history.find((move) => {
      const known = book.get(positionKey(move.before));
      return move.color === side && known && !known.some((item) => item.san === move.san);
    });
    return { chess, fen: chess.fen(), history, last: history.at(-1) ?? null, left };
  }, [moves, book, side]);

  const myTurn = game.chess.turn() === side;
  const limit = moves.length >= MOVE_LIMIT * 2;

  useEffect(() => {
    if (ending) return;
    let stale = false;
    const { chess, fen } = game;
    if (chess.isCheckmate()) {
      setEnding(myTurn ? { result: 0, reason: 'Kamu kena skakmat.' } : { result: 1, reason: 'Skakmat, kamu menang.' });
      return;
    }
    if (chess.isGameOver()) {
      setEnding({ result: 0.5, reason: 'Partai berakhir remis.' });
      return;
    }
    if (limit) {
      void ask(fen, { depth: 5, budget: 1800 }).then(({ score }) => {
        if (stale) return;
        const result = verdict(score, side);
        const text = { 1: 'posisimu lebih baik, jadi kamu menang', 0.5: 'posisinya seimbang, jadi remis', 0: 'posisi lawan lebih baik, jadi kamu kalah' };
        setEnding({ result, reason: `Setelah ${MOVE_LIMIT} langkah ${text[result]}.` });
      });
      return () => {
        stale = true;
      };
    }
    if (myTurn) return;
    const reply = (move: string | null) => {
      if (stale || !move) return;
      play('move');
      setMoves((list) => [...list, move]);
    };
    const known = book.get(positionKey(fen));
    if (known) {
      const timer = setTimeout(() => reply(known[Math.floor(Math.random() * known.length)].lan), 480);
      return () => clearTimeout(timer);
    }
    const level = LEVELS[round];
    void ask(fen, level).then(({ move }) => reply(move));
    return () => {
      stale = true;
    };
  }, [ask, book, ending, game, limit, myTurn, round, side]);

  useEffect(() => {
    if (!ending || saved.current) return;
    saved.current = true;
    recordCupRound(round, ending.result);
    play('done');
  }, [ending, round]);

  const teori = game.left && book.get(positionKey(game.left.before));
  return (
    <div className="page play">
      <Board
        fen={game.fen}
        orientation={side}
        movable={ending || limit || !myTurn ? null : side}
        lastMove={game.last}
        label="Papan turnamen"
        onMove={(move) => {
          play('move');
          setMoves([...moves, move.from + move.to + (move.promotion ?? '')]);
        }}
      />
      <div className="play-side">
        <h1>
          Babak {round + 1}, meja {tableOf(round)}
        </h1>
        <p>
          <strong>{course.name}</strong>, kamu {SIDE_NAMES[side]}
        </p>
        <ol className="cup-cells" aria-label="Hasil per babak">
          {rounds.map((item, index) => (
            <li key={index} aria-current={index === round || undefined}>
              <span className="visually-hidden">Babak {index + 1}: </span>
              {item.result === null ? <span className="visually-hidden">belum dimainkan</span> : RESULT_TEXT[item.result]}
            </li>
          ))}
        </ol>
        <p className="status" role="status">
          {ending
            ? ending.reason
            : limit
              ? 'Batas langkah tercapai. Komputer sedang menilai posisi.'
              : myTurn
                ? `Giliranmu. Langkah ${game.chess.moveNumber()} dari ${MOVE_LIMIT}.`
                : 'Lawan berpikir.'}
        </p>
        {ending && (
          <>
            <p>
              {game.left && teori
                ? `Kamu keluar dari teori di langkah ${game.left.before.split(' ')[5]} dengan ${game.left.san}. Teorinya ${teori.map((item) => item.san).join(' atau ')}.`
                : 'Kamu mengikuti teori sampai habis.'}
            </p>
            <button type="button" className="button" ref={focusQuietly} onClick={onLeave}>
              Lihat papan skor
            </button>
          </>
        )}
        {game.history.length > 0 && <p className="ink-moves">{numbered(game.history.map((move) => move.san))}</p>}
        {!ending && (
          <button
            type="button"
            className="button quiet"
            disabled={!moves.length}
            onClick={() => setEnding({ result: 0, reason: 'Kamu menyerah.' })}
          >
            Menyerah
          </button>
        )}
      </div>
    </div>
  );
}
