import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Missing } from '../App';
import { Board } from '../components/Board';
import { SIDE_NAMES } from '../components/Sheet';
import { findConflicts } from '../domain/course';
import { download } from '../domain/download';
import { compileCustom } from '../domain/library';
import {
  buildPlies,
  normalizeTree,
  parsePgn,
  PgnError,
  START_FEN,
  treeToPgn,
  type MoveNode,
  type MoveTree,
} from '../domain/pgn';
import { play } from '../domain/sound';
import { deleteCustom, saveCustom, useApp, type CustomCourse } from '../domain/store';
import { addMove, mergeTrees, nodeAt, removeMove, setComment, type Path } from '../domain/tree';
import type { Side } from '../domain/types';

export function WorkshopPage() {
  const courses = useApp((state) => state.custom);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [side, setSide] = useState<Side>('w');

  return (
    <div className="page workshop">
      <h1>Bengkel</h1>
      <p className="lede">
        Susun repertoarmu sendiri. Mainkan variannya di papan atau tempel PGN, lalu latih dengan tiga lembar yang sama.
      </p>
      <form
        className="new-course"
        onSubmit={(event) => {
          event.preventDefault();
          const slug = `bengkel-${Date.now().toString(36)}`;
          saveCustom({ slug, name: name.trim() || 'Repertoar tanpa nama', side, tree: { children: [] } });
          navigate(`/bengkel/${slug}`);
        }}
      >
        <label className="field grow">
          <span>Nama kursus</span>
          <input value={name} maxLength={60} placeholder="Misalnya Jawaban lawan d4" onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="field">
          <span>Main sebagai</span>
          <select value={side} onChange={(event) => setSide(event.target.value as Side)}>
            <option value="w">Putih</option>
            <option value="b">Hitam</option>
          </select>
        </label>
        <button type="submit" className="button">
          Buat kursus
        </button>
      </form>
      {courses.length > 0 && (
        <ul className="lines">
          {courses.map((course) => {
            const total = compileCustom(course).lines.length;
            return (
              <li key={course.slug}>
                <Link className="line-pick" to={`/bengkel/${course.slug}`}>
                  <strong>{course.name}</strong>
                  <span>
                    {SIDE_NAMES[course.side]}, {total} varian
                  </span>
                </Link>
                {total > 0 && (
                  <Link className="button quiet" to={`/pembukaan/${course.slug}`}>
                    Latih
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function EditorPage() {
  const { slug } = useParams();
  const course = useApp((state) => state.custom.find((item) => item.slug === slug));
  if (!course) return <Missing text="Kursus ini tidak ditemukan." />;
  return <Editor key={course.slug} course={course} />;
}

function Editor({ course }: { course: CustomCourse }) {
  const navigate = useNavigate();
  const [path, setPath] = useState<Path>([]);
  const [pgn, setPgn] = useState('');
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);

  const plies = useMemo(() => buildPlies(path.map((san) => ({ san }))), [path]);
  const last = plies.at(-1) ?? null;
  const node = nodeAt(course.tree, path);
  const compiled = compileCustom(course);
  const conflicts = findConflicts(compiled);
  const save = (tree: MoveTree) => saveCustom({ ...course, tree });

  const importPgn = () => {
    try {
      const incoming = normalizeTree(parsePgn(pgn));
      if (!incoming.children.length) throw new PgnError('Tidak ada langkah di teks itu.');
      save(mergeTrees(course.tree, incoming));
      setPgn('');
      setMessage({ tone: 'good', text: 'PGN ditambahkan ke kursus.' });
    } catch (error) {
      setMessage({ tone: 'bad', text: error instanceof PgnError ? error.message : 'PGN itu tidak bisa dibaca.' });
    }
  };

  return (
    <div className="page editor">
      <div className="editor-board">
        <Board
          fen={last?.fenAfter ?? START_FEN}
          orientation={course.side}
          movable="both"
          lastMove={last}
          label="Papan penyusun"
          onMove={(move) => {
            play('move');
            save(addMove(course.tree, path, move.san));
            setPath([...path, move.san]);
          }}
        />
        <div className="row">
          <button type="button" className="button quiet" disabled={!path.length} onClick={() => setPath(path.slice(0, -1))}>
            Mundur
          </button>
          <button type="button" className="button quiet" disabled={!path.length} onClick={() => setPath([])}>
            Posisi awal
          </button>
          <button
            type="button"
            className="button quiet"
            disabled={!path.length}
            onClick={() => {
              save(removeMove(course.tree, path));
              setPath(path.slice(0, -1));
            }}
          >
            Hapus dari sini
          </button>
        </div>
        <label className="field">
          <span>{last ? `Catatan untuk ${last.san}` : 'Catatan langkah'}</span>
          <textarea
            rows={2}
            maxLength={240}
            disabled={!node}
            value={node?.comment ?? ''}
            placeholder={node ? 'Kenapa langkah ini dimainkan?' : 'Pilih atau mainkan sebuah langkah lebih dulu'}
            onChange={(event) => save(setComment(course.tree, path, event.target.value))}
          />
        </label>
      </div>

      <div className="editor-side">
        <label className="field">
          <span>Nama kursus</span>
          <input value={course.name} maxLength={60} onChange={(event) => saveCustom({ ...course, name: event.target.value })} />
        </label>
        <p>
          {SIDE_NAMES[course.side]}, {compiled.lines.length} varian. Mundur lalu mainkan langkah lain untuk membuat cabang.
        </p>
        <div className="tree" aria-label="Pohon varian">
          {course.tree.children.length ? (
            <Branch nodes={course.tree.children} trail={[]} current={path} onPick={setPath} />
          ) : (
            <p>Belum ada langkah. Mulai dari papan atau tempel PGN di bawah.</p>
          )}
        </div>
        {conflicts.length > 0 && (
          <p className="notice bad" role="alert">
            Ada dua jawaban untuk posisi yang sama ({conflicts.map((item) => item.moves.join(' dan ')).join('; ')}). Sisakan
            satu supaya latihannya tidak membingungkan.
          </p>
        )}
        <div className="row">
          {compiled.lines.length > 0 && (
            <Link className="button" to={`/pembukaan/${course.slug}`}>
              Latih kursus ini
            </Link>
          )}
          <button
            type="button"
            className="button quiet"
            disabled={!course.tree.children.length}
            onClick={() =>
              download(
                `${course.name.replace(/[^\p{L}\p{N}]+/gu, '-') || 'kursus'}.pgn`,
                treeToPgn(course.tree, { Event: course.name, Annotator: 'ChessCraft' }),
                'application/x-chess-pgn',
              )
            }
          >
            Unduh PGN
          </button>
        </div>
        <details>
          <summary>Tempel PGN</summary>
          <label className="field">
            <span>Variasi dalam tanda kurung ikut dibaca</span>
            <textarea rows={5} value={pgn} placeholder="1. d4 d5 2. c4 e6 (2... c6 3. Nf3) 3. Nc3" onChange={(event) => setPgn(event.target.value)} />
          </label>
          <button type="button" className="button quiet" disabled={!pgn.trim()} onClick={importPgn}>
            Tambahkan
          </button>
        </details>
        {message && (
          <p className={`notice ${message.tone}`} role="status">
            {message.text}
          </p>
        )}
        {confirming ? (
          <div className="notice bad">
            <p>Hapus “{course.name}” beserta progres latihannya? Tindakan ini tidak bisa dibatalkan.</p>
            <div className="row">
              <button
                type="button"
                className="button danger"
                onClick={() => {
                  deleteCustom(course.slug);
                  navigate('/bengkel');
                }}
              >
                Hapus kursus
              </button>
              <button type="button" className="button quiet" onClick={() => setConfirming(false)}>
                Batal
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="link-button" onClick={() => setConfirming(true)}>
            Hapus kursus
          </button>
        )}
      </div>
    </div>
  );
}

/** Garis utama ditulis mendatar, cabang menjorok ke dalam. */
function Branch({
  nodes,
  trail,
  current,
  onPick,
}: {
  nodes: MoveNode[];
  trail: Path;
  current: Path;
  onPick: (path: Path) => void;
}) {
  const moves: Array<{ node: MoveNode; path: Path; ply: number; first: boolean }> = [];
  const side: Array<{ nodes: MoveNode[]; trail: Path }> = [];
  let level = nodes;
  let here: Path = trail;
  while (level.length) {
    const [main, ...others] = level;
    for (const other of others) side.push({ nodes: [other], trail: here });
    const ply = here.length;
    here = [...here, main.san];
    moves.push({ node: main, path: here, ply, first: moves.length === 0 });
    level = main.children;
  }
  const active = current.join(' ');
  return (
    <div className="branch">
      <p>
        {moves.map(({ node, path, ply, first }) => (
          <span key={path.join(' ')}>
            {ply % 2 === 0 ? `${ply / 2 + 1}. ` : first ? `${(ply + 1) / 2}... ` : ''}
            <button
              type="button"
              className={node.comment ? 'has-note' : undefined}
              aria-current={path.join(' ') === active || undefined}
              onClick={() => onPick(path)}
            >
              {node.san}
            </button>{' '}
          </span>
        ))}
      </p>
      {side.map((item) => (
        <Branch
          key={[...item.trail, item.nodes[0].san].join(' ')}
          nodes={item.nodes}
          trail={item.trail}
          current={current}
          onPick={onPick}
        />
      ))}
    </div>
  );
}
