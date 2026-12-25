import { useMemo, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Board } from '../components/Board';
import { Catalog } from '../components/Catalog';
import { DailySlip } from '../components/DailySlip';
import { Scoresheet } from '../components/Sheet';
import { buildPlies, START_FEN } from '../domain/pgn';
import { play } from '../domain/sound';

const DEMO = buildPlies([
  { san: 'e4', comment: 'Mulai dari pusat.' },
  { san: 'e5' },
  { san: 'Nf3', comment: 'Serang pion e5.' },
  { san: 'Nc6' },
  { san: 'Bc4', comment: 'Bidik f7, titik terlemah Hitam.' },
  { san: 'Bc5' },
  { san: 'c3', comment: 'Siapkan d4. Inilah Pembukaan Italia.' },
]);

export function Home() {
  const [ply, setPly] = useState(0);
  const [wrong, setWrong] = useState(false);
  const next = DEMO[ply];
  const userTurn = next?.color === 'w';

  useEffect(() => {
    if (!next || userTurn) return;
    const timer = setTimeout(() => {
      setPly((value) => value + 1);
      play('move');
    }, 480);
    return () => clearTimeout(timer);
  }, [next, userTurn]);

  const last = ply ? DEMO[ply - 1] : null;
  const note = useMemo(() => {
    if (!next) return 'Empat langkah pertamamu sudah tertulis.';
    if (wrong) return `Belum tepat. Ikuti panah ke ${next.to}.`;
    return userTurn ? next.comment : '';
  }, [next, wrong, userTurn]);

  return (
    <>
      <DailySlip />
      <section className="hero">
        <div className="hero-text">
          <h1>Master Every Move</h1>
          <p>
            Tulis satu varian pembukaan tiga kali: dipandu, tanpa panah, lalu dari ingatan. ChessCraft mengulangnya tepat
            sebelum kamu lupa.
          </p>
          <div className="row">
            <Link className="button" to="/latihan/italia/pianissimo">
              Mulai dari Italia
            </Link>
            <a className="button quiet" href="#pembukaan">
              Pilih pembukaan
            </a>
          </div>
        </div>
        <div className="hero-board">
          <Board
            fen={last?.fenAfter ?? START_FEN}
            movable={userTurn ? 'w' : null}
            lastMove={last}
            arrow={userTurn ? next : null}
            label="Papan coba"
            onMove={(move) => {
              const right = move.from === next?.from && move.to === next.to;
              setWrong(!right);
              play(right ? 'move' : 'wrong');
              if (right) setPly(ply + 1);
            }}
          />
        </div>
        <Scoresheet sheet="white" opening="Pembukaan Italia" variation="Giuoco Pianissimo" side="w" plies={DEMO} written={ply}>
          <div className="sheet-note">
            <p role="status">{note || ' '}</p>
            {!next && (
              <Link className="button" to="/latihan/italia/pianissimo">
                Lanjutkan variannya
              </Link>
            )}
          </div>
        </Scoresheet>
      </section>

      <section className="method" aria-labelledby="judul-cara">
        <h2 id="judul-cara">Satu varian, tiga lembar</h2>
        <ol>
          <li className="method-white">
            <h3>Putih, dipandu</h3>
            <p>Panah menunjukkan langkahnya, catatan menjelaskan alasannya.</p>
          </li>
          <li className="method-yellow">
            <h3>Kuning, tanpa panah</h3>
            <p>Cari sendiri langkahnya. Petunjuk tersedia kalau kamu buntu.</p>
          </li>
          <li className="method-pink">
            <h3>Merah muda, dari ingatan</h3>
            <p>Harus bersih. Setelah itu varian kembali dalam 1, 3, 7, 16, lalu 35 hari.</p>
          </li>
        </ol>
        <p className="method-next">
          Sudah hafal? Uji di bawah tekanan: blitz 60 detik, simultan delapan papan, soal hukuman, dan turnamen lima babak.{' '}
          <Link to="/latihan">Lihat semua latihan</Link>
        </p>
      </section>

      <Catalog />
    </>
  );
}
