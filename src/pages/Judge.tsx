import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Board } from '../components/Board';
import { riddle, type Riddle } from '../domain/endgame';
import { play } from '../domain/sound';
import { recordJudge, useApp } from '../domain/store';
import type { Tables } from '../engine/table';
import { useTables } from '../engine/useTables';

export function JudgePage() {
  const { tables, failed } = useTables();
  return (
    <div className="page">
      {tables ? (
        <Quiz tables={tables} />
      ) : (
        <p role="status">{failed ? 'Posisi gagal disiapkan. Muat ulang halaman ini.' : 'Menyiapkan posisi, sebentar.'}</p>
      )}
    </div>
  );
}

function Quiz({ tables }: { tables: Tables }) {
  const best = useApp((state) => state.judgeBest);
  const [item, setItem] = useState<Riddle>(() => riddle(tables));
  const [guess, setGuess] = useState<boolean | null>(null);
  const [run, setRun] = useState(0);
  const white = item.fen.split(' ')[1] === 'w';
  const right = guess === item.win;

  const answer = (win: boolean) => {
    const ok = win === item.win;
    setGuess(win);
    play(ok ? 'move' : 'wrong');
    if (ok) {
      recordJudge(run + 1);
      setRun(run + 1);
    } else setRun(0);
  };

  const reason = () => {
    const mate = item.plies === null ? '' : ` Mat paling cepat dalam ${Math.ceil(item.plies / 2)} langkah.`;
    if (item.win) {
      return item.key
        ? `Putih menang${item.only ? ', tetapi hanya' : ', misalnya'} dengan ${item.key.san}.${mate}`
        : `Putih menang, ke mana pun raja Hitam melangkah.${mate}`;
    }
    return item.key
      ? `Remis${item.only ? ', tetapi hanya' : ', misalnya'} dengan ${item.key.san}.`
      : 'Remis. Tidak ada langkah Putih yang bisa menembus.';
  };

  return (
    <div className="blitz">
      <div className="blitz-board">
        <Board fen={item.fen} arrow={guess === null ? null : item.key} label="Posisi yang ditebak" />
      </div>
      <div className="blitz-side">
        <h1>Menang atau remis?</h1>
        <p className="status">{white ? 'Giliran Putih.' : 'Giliran Hitam.'}</p>
        <p>Dengan langkah terbaik dari kedua pihak, apa hasilnya?</p>
        {guess === null ? (
          <div className="row">
            <button type="button" className="button" onClick={() => answer(true)}>
              Putih menang
            </button>
            <button type="button" className="button" onClick={() => answer(false)}>
              Remis
            </button>
          </div>
        ) : (
          <>
            <div role="status">
              <p className={right ? 'status' : 'status status-bad'}>{right ? 'Benar.' : 'Keliru.'}</p>
              <p>{reason()}</p>
            </div>
            <button
              type="button"
              className="button"
              autoFocus
              onClick={() => {
                setItem(riddle(tables));
                setGuess(null);
              }}
            >
              Posisi berikutnya
            </button>
          </>
        )}
        <p>
          Beruntun {run}. Terpanjang {best}.
        </p>
        <Link to="/endgame">Semua endgame</Link>
      </div>
    </div>
  );
}
