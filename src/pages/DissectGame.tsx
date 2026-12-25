import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Missing } from '../App';
import { Board, type BoardArrow } from '../components/Board';
import { Scoresheet, SIDE_NAMES } from '../components/Sheet';
import { MISSTEPS } from '../data/missteps';
import { lossAgainstTheory, taughtMoves } from '../domain/dissect';
import { ownResult } from '../domain/games';
import { useDissected, type Dissected } from '../domain/library';
import { THEME_TEXT } from '../domain/misstep';
import { START_FEN } from '../domain/pgn';
import { repairKey } from '../domain/repair';
import { addRepairs, deleteGames, flipGame, useApp } from '../domain/store';
import { useEngine } from '../engine/useEngine';
import { formatDate, moveLabel, taughtText, versus } from './Dissect';

/** Dari pencocokan dengan Stockfish: di atas ambang ini tandanya hampir selalu benar, di bawahnya masih bisa ada yang terlewat. */
const COSTLY = 150;

export function DissectGamePage() {
  const { id } = useParams();
  const games = useApp((state) => state.games);
  const items = useDissected(games, MISSTEPS);
  const index = items.findIndex((item) => item.game.id === id);
  const item = items[index];

  useEffect(() => {
    if (item) document.title = `${versus(item.game)} | ChessCraft`;
  }, [item]);

  if (!item?.finding) return <Missing text="Partai ini tidak ditemukan." />;
  return (
    <GameView
      key={`${item.game.id}-${item.game.side}`}
      item={item}
      previous={items[index - 1]?.game.id}
      next={items[index + 1]?.game.id}
    />
  );
}

function GameView({ item, previous, next }: { item: Dissected; previous?: string; next?: string }) {
  const navigate = useNavigate();
  const { game, plies, punishment } = item;
  const finding = item.finding!;
  // Kesalahanmu dilihat sebelum terjadi; kesalahan lawan dilihat setelahnya, saat giliranmu menjawab.
  const focus = finding.kind === 'opponent' ? finding.at + 1 : finding.at;
  const [at, setAt] = useState(focus);
  const repairs = useApp((state) => state.repairs);
  const ask = useEngine();
  const [verdict, setVerdict] = useState<'thinking' | 'costly' | 'unclear' | null>(null);

  const mistake = finding.kind === 'you' ? finding : null;
  const theory = mistake?.taught[0];
  const queued = theory ? Boolean(repairs[repairKey(theory.lineId, theory.index)]) : false;

  useEffect(() => {
    if (!mistake || !theory) return;
    let stale = false;
    setVerdict('thinking');
    const options = { depth: 5, budget: 700 };
    void (async () => {
      const good = await ask(theory.ply.fenAfter, options);
      const mine = await ask(plies[mistake.at].fenAfter, options);
      if (!stale) setVerdict(lossAgainstTheory(good.score, mine.score, game.side) >= COSTLY ? 'costly' : 'unclear');
    })();
    return () => {
      stale = true;
    };
  }, [ask, mistake, theory, plies, game.side]);

  const arrows: BoardArrow[] = [];
  if (at === focus) {
    if (mistake) {
      arrows.push({ ...plies[mistake.at], tone: 'bad' });
      for (const move of taughtMoves(mistake.taught)) arrows.push({ from: move.ply.from, to: move.ply.to });
    } else if (punishment) {
      const [answer] = punishment.item.solution;
      if (!punishment.found && plies[focus]) arrows.push({ ...plies[focus], tone: 'bad' });
      arrows.push({ from: answer.slice(0, 2), to: answer.slice(2, 4) });
    }
  }

  const fen = at ? plies[at - 1].fenAfter : START_FEN;
  const focusFen = focus ? plies[focus - 1].fenAfter : START_FEN;
  const result = ownResult(game);

  return (
    <div className="page dissect-game">
      <div className="training-head">
        <div>
          <h1>{versus(game)}</h1>
          <p>
            Kamu {SIDE_NAMES[game.side]}, {formatDate(game.date)}
            {result && `, ${{ '1': 'menang', '½': 'remis', '0': 'kalah' }[result]}`}
          </p>
        </div>
        <nav className="row" aria-label="Partai lain">
          <Link className="button quiet" to="/bedah">
            Semua partai
          </Link>
          {previous && (
            <Link className="button quiet" to={`/bedah/${previous}`}>
              Sebelumnya
            </Link>
          )}
          {next && (
            <Link className="button quiet" to={`/bedah/${next}`}>
              Berikutnya
            </Link>
          )}
        </nav>
      </div>

      <div className="trainer">
        <div className="trainer-board">
          <Board
            fen={fen}
            orientation={game.side}
            lastMove={at ? plies[at - 1] : null}
            arrows={arrows}
            label="Papan partai"
          />
          <div className="stepper">
            <button type="button" className="button quiet" disabled={at === 0} onClick={() => setAt(at - 1)}>
              Mundur
            </button>
            {at === focus ? (
              <span>{at ? `Setelah ${moveLabel(item, at - 1)}` : 'Posisi awal'}</span>
            ) : (
              <button type="button" className="link-button back-to-focus" onClick={() => setAt(focus)}>
                Kembali ke titik keluar
              </button>
            )}
            <button type="button" className="button quiet" disabled={at === plies.length} onClick={() => setAt(at + 1)}>
              Maju
            </button>
          </div>
        </div>

        <div className="trainer-side">
          <div className="finding">
            <Story item={item} />
            {verdict && (
              <p role="status">
                {verdict === 'thinking' && 'Komputer sedang membandingkan kedua langkah.'}
                {verdict === 'costly' && 'Menurut penilaian singkat komputer, langkahmu juga jelas merugikan dibanding teorinya.'}
                {verdict === 'unclear' &&
                  'Penilaian singkat komputer tidak menemukan kerugian besar. Itu belum berarti langkahmu sama baiknya, jadi pelajari alasan teorinya.'}
              </p>
            )}
            <div className="row">
              {theory &&
                (queued ? (
                  <Link className="button" to="/perbaikan">
                    Perbaiki sekarang
                  </Link>
                ) : (
                  <button type="button" className="button" onClick={() => addRepairs([{ lineId: theory.lineId, ply: theory.index }])}>
                    Masukkan ke Perbaikan
                  </button>
                ))}
              {item.line && (
                <Link className="button quiet" to={`/latihan/${item.line.id}`}>
                  Latih {item.line.name}
                </Link>
              )}
              {finding.kind === 'uncovered' && (
                <Link className="button quiet" to="/bengkel">
                  Buat kursusnya di Bengkel
                </Link>
              )}
              <Link className="button quiet" to={`/main?sisi=${game.side}&fen=${encodeURIComponent(focusFen)}`}>
                Mainkan dari posisi ini
              </Link>
            </div>
          </div>
          <Scoresheet
            sheet="white"
            opening={item.course?.name ?? 'Di luar kursus'}
            variation={item.line?.name ?? ''}
            side={game.side}
            plies={plies}
            written={plies.length}
            viewing={at}
            missed={mistake ? [mistake.at] : punishment && !punishment.found && plies[focus] ? [focus] : []}
            onSelect={setAt}
            label={`Lembar partai. ${versus(game)}`}
            head={[
              ['Putih', game.white || 'tanpa nama'],
              ['Hitam', game.black || 'tanpa nama'],
              ['Pembukaan', item.title ?? 'Di luar kursus'],
            ]}
          >
            <div className="sheet-note row">
              <button type="button" className="button quiet" onClick={() => flipGame(game.id)}>
                Aku main {SIDE_NAMES[game.side === 'w' ? 'b' : 'w']}
              </button>
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  deleteGames([game.id]);
                  navigate('/bedah');
                }}
              >
                Hapus partai ini
              </button>
            </div>
          </Scoresheet>
        </div>
      </div>
    </div>
  );
}

function Story({ item }: { item: Dissected }) {
  const { punishment, plies } = item;
  const finding = item.finding!;
  const moves = 'taught' in finding ? taughtText(finding) : '';
  switch (finding.kind) {
    case 'you': {
      const { comment } = finding.taught[0].ply;
      return (
        <>
          <p className="status">
            Kamu keluar dari teori dengan {moveLabel(item, finding.at)}. Teorinya {moves}.
          </p>
          {comment && <p>{comment}</p>}
        </>
      );
    }
    case 'opponent':
      if (punishment) {
        const answer = punishment.item;
        return (
          <>
            <p className="status">
              Lawan salah langkah dengan {moveLabel(item, finding.at)}.{' '}
              {punishment.found
                ? `Kamu menghukumnya dengan ${plies[finding.at + 1].san}.`
                : plies[finding.at + 1]
                  ? `Balasanmu ${plies[finding.at + 1].san} membiarkannya lolos.`
                  : 'Partainya berhenti sebelum kamu menjawab.'}
            </p>
            <p>
              {punishment.found ? '' : 'Panah biru menunjukkan hukumannya. '}
              {punishment.found ? THEME_TEXT[answer.theme] : THEME_TEXT[answer.theme].replace('Kamu untung', 'Hasilnya untung')}
            </p>
          </>
        );
      }
      return (
        <>
          <p className="status">Lawan yang keluar dari teori, dengan {moveLabel(item, finding.at)}.</p>
          <p>Kursus hanya menyiapkan jawaban untuk {moves}. Sampai di sini langkahmu sesuai teori.</p>
        </>
      );
    case 'uncovered':
      return (
        <>
          <p className="status">Langkahmu {moveLabel(item, finding.at)} belum ada kursusnya di ChessCraft.</p>
          <p>Ini bisa saja pembukaan lain yang sama baiknya. Dari posisi ini kursus yang ada mengajarkan {moves}.</p>
        </>
      );
    case 'end':
      return (
        <>
          <p className="status">Kamu memainkan {item.line?.name} sampai habis, tanpa salah.</p>
          <p>Setelah langkah {Math.ceil(finding.at / 2)} tidak ada lagi teori di kursus. Sisanya permainanmu sendiri.</p>
        </>
      );
    case 'inside':
      return <p className="status">Semua langkah yang tercatat masih sesuai teori.</p>;
  }
}
