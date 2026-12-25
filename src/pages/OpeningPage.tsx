import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Missing } from '../App';
import { Board } from '../components/Board';
import { LEVEL_NAMES, numbered } from '../components/Catalog';
import { Copies, SIDE_NAMES } from '../components/Sheet';
import { findOpening } from '../data';
import { useCourse } from '../domain/library';
import { START_FEN } from '../domain/pgn';
import { dayKey, isDue, nextSheet } from '../domain/schedule';
import { useApp } from '../domain/store';

const ACTION = { white: 'Mulai', yellow: 'Lanjut ke kuning', pink: 'Lanjut ke merah muda', review: 'Latih lagi' };

export function OpeningPage() {
  const { slug } = useParams();
  const course = useCourse(slug);
  const opening = findOpening(slug);
  const progress = useApp((state) => state.lines);
  const [chosen, setChosen] = useState(0);
  const [ply, setPly] = useState<number | null>(null);

  useEffect(() => {
    if (course) document.title = `${course.name} | ChessCraft`;
  }, [course]);

  if (!course || !course.lines.length) return <Missing text="Pembukaan ini tidak ditemukan." />;

  const line = course.lines[Math.min(chosen, course.lines.length - 1)];
  const at = ply ?? line.plies.length;
  const last = at ? line.plies[at - 1] : null;
  const today = dayKey(new Date());
  const upNext = course.lines.find((item) => (progress[item.id]?.copies ?? 0) < 3) ?? course.lines[0];

  return (
    <article className="opening-page">
      <header>
        <h1>{course.name}</h1>
        <p className="lede">
          {opening?.summary ?? 'Kursus buatanmu sendiri.'}{' '}
          <span>
            Kamu bermain sebagai {SIDE_NAMES[course.side]}
            {opening ? `, tingkat ${LEVEL_NAMES[opening.level].toLowerCase()}` : ''}.
          </span>
        </p>
        <div className="row">
          <Link className="button" to={`/latihan/${upNext.id}`}>
            Latih {upNext.name}
          </Link>
          {!opening && (
            <Link className="button quiet" to={`/bengkel/${course.slug}`}>
              Ubah kursus
            </Link>
          )}
        </div>
      </header>

      <div className="preview">
        <Board
          fen={last?.fenAfter ?? START_FEN}
          orientation={course.side}
          lastMove={last}
          label={`Pratinjau ${line.name}`}
        />
        <div className="stepper">
          <button type="button" className="button quiet" disabled={at === 0} onClick={() => setPly(at - 1)}>
            Mundur
          </button>
          <span>
            Langkah {at} dari {line.plies.length}
          </span>
          <button
            type="button"
            className="button quiet"
            disabled={at === line.plies.length}
            onClick={() => setPly(at + 1)}
          >
            Maju
          </button>
        </div>
        <p className="preview-note">{last?.comment ? `${last.san}: ${last.comment}` : ' '}</p>
      </div>

      <div className="opening-body">
        <section aria-labelledby="judul-varian">
          <h2 id="judul-varian">Varian</h2>
          <ul className="lines">
            {course.lines.map((item, index) => {
              const own = progress[item.id];
              const due = isDue(own, today);
              return (
                <li key={item.id} className={item === line ? 'chosen' : undefined}>
                  <button
                    type="button"
                    className="line-pick"
                    aria-pressed={item === line}
                    onClick={() => {
                      setChosen(index);
                      setPly(null);
                    }}
                  >
                    <strong>{item.name}</strong>
                    <span>{item.summary}</span>
                    <span className="ink-moves">{numbered(item.plies.slice(0, 10).map((move) => move.san))}</span>
                  </button>
                  <Copies progress={own} due={due} />
                  <Link className="button quiet" to={`/latihan/${item.id}`} aria-label={`${ACTION[nextSheet(own)]}: ${item.name}`}>
                    {due ? 'Ulas' : ACTION[nextSheet(own)]}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
        <section aria-labelledby="judul-uji">
          <h2 id="judul-uji">Uji pembukaan ini</h2>
          <p>Tidak perlu menunggu semua varian hafal. Langkah yang salah masuk ke Perbaikan.</p>
          <div className="row">
            <Link className="button quiet" to={`/blitz?dari=${course.slug}`}>
              Blitz
            </Link>
            <Link className="button quiet" to={`/simultan?dari=${course.slug}`}>
              Simultan
            </Link>
            {opening && (
              <Link className="button quiet" to={`/salah-langkah?dari=${course.slug}`}>
                Salah Langkah
              </Link>
            )}
          </div>
        </section>
        {opening && (
          <section aria-labelledby="judul-rencana">
            <h2 id="judul-rencana">Yang perlu diingat</h2>
            <ul className="ideas">
              {opening.ideas.map((idea) => (
                <li key={idea}>{idea}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}
