import { Chess } from 'chess.js';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { OPENINGS } from '../data';
import { openingsThrough } from '../domain/library';
import { buildPlies, parsePgn, treeToPaths } from '../domain/pgn';
import { play } from '../domain/sound';
import { useApp } from '../domain/store';
import type { Level, OpeningSource, Side } from '../domain/types';
import { Board, Diagram } from './Board';

export const LEVEL_NAMES: Record<Level, string> = { dasar: 'Dasar', menengah: 'Menengah', lanjut: 'Lanjut' };

const signatures = new Map<string, { fen: string; text: string }>();

function signatureOf(opening: OpeningSource): { fen: string; text: string } {
  let entry = signatures.get(opening.slug);
  if (!entry) {
    const plies = buildPlies(treeToPaths(parsePgn(opening.signature))[0]);
    entry = { fen: plies.at(-1)!.fenAfter, text: opening.signature };
    signatures.set(opening.slug, entry);
  }
  return entry;
}

export function Catalog({ heading: Heading = 'h2' }: { heading?: 'h1' | 'h2' }) {
  const [query, setQuery] = useState('');
  const [side, setSide] = useState<Side | 'all'>('all');
  const [level, setLevel] = useState<Level | 'all'>('all');
  const [moves, setMoves] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);

  const position = useMemo(() => {
    const chess = new Chess();
    for (const san of moves) chess.move(san);
    const last = chess.history({ verbose: true }).at(-1) ?? null;
    return { fen: chess.fen(), last };
  }, [moves]);

  const matches = useMemo(() => {
    const words = query.trim().toLocaleLowerCase('id');
    const through = moves.length ? openingsThrough(position.fen) : null;
    return OPENINGS.filter(
      (opening) =>
        (side === 'all' || opening.side === side) &&
        (level === 'all' || opening.level === level) &&
        (!through || through.has(opening.slug)) &&
        (!words ||
          `${opening.name} ${opening.summary} ${opening.lines.map((line) => line.name).join(' ')}`
            .toLocaleLowerCase('id')
            .includes(words)),
    );
  }, [query, side, level, moves, position.fen]);

  const reset = () => {
    setQuery('');
    setSide('all');
    setLevel('all');
    setMoves([]);
  };

  return (
    <section className="catalog" id="pembukaan" aria-labelledby="judul-katalog">
      <Heading id="judul-katalog">Pilih pembukaan</Heading>
      <div className="filters">
        <div className="segmented" role="group" aria-label="Main sebagai">
          {(
            [
              ['all', 'Semua'],
              ['w', 'Sebagai Putih'],
              ['b', 'Sebagai Hitam'],
            ] as const
          ).map(([value, text]) => (
            <button key={value} type="button" aria-pressed={side === value} onClick={() => setSide(value)}>
              {text}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Tingkat</span>
          <select value={level} onChange={(event) => setLevel(event.target.value as Level | 'all')}>
            <option value="all">Semua tingkat</option>
            {Object.entries(LEVEL_NAMES).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label className="field grow">
          <span>Cari nama</span>
          <input
            type="search"
            value={query}
            placeholder="Misalnya London"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="button quiet"
          aria-expanded={searching}
          onClick={() => {
            setSearching(!searching);
            setMoves([]);
          }}
        >
          {searching ? 'Tutup papan' : 'Cari lewat langkah'}
        </button>
      </div>

      {searching && (
        <div className="move-search">
          <Board
            fen={position.fen}
            movable="both"
            lastMove={position.last}
            label="Papan pencarian"
            onMove={(move) => {
              play('move');
              setMoves([...moves, move.san]);
            }}
          />
          <div>
            <p>Mainkan langkah di papan. Katalog hanya menampilkan pembukaan yang melewati posisi itu.</p>
            <p className="ink-moves">{moves.length ? numbered(moves) : 'Belum ada langkah'}</p>
            <div className="row">
              <button
                type="button"
                className="button quiet"
                disabled={!moves.length}
                onClick={() => setMoves(moves.slice(0, -1))}
              >
                Mundur satu
              </button>
              <button type="button" className="button quiet" disabled={!moves.length} onClick={() => setMoves([])}>
                Kosongkan
              </button>
            </div>
          </div>
        </div>
      )}

      <p className="visually-hidden" role="status">
        {matches.length} pembukaan ditemukan
      </p>
      {matches.length ? (
        <ul className="openings">
          {matches.map((opening) => (
            <li key={opening.slug}>
              <OpeningTile opening={opening} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <p>Tidak ada pembukaan yang cocok. Longgarkan saringan, atau buat sendiri di Bengkel.</p>
          <div className="row">
            <button type="button" className="button" onClick={reset}>
              Hapus saringan
            </button>
            <Link className="button quiet" to="/bengkel">
              Buka Bengkel
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

export function numbered(moves: readonly string[]): string {
  return moves.map((san, index) => (index % 2 ? san : `${index / 2 + 1}. ${san}`)).join(' ');
}

function OpeningTile({ opening }: { opening: OpeningSource }) {
  const lines = useApp((state) => state.lines);
  const signature = signatureOf(opening);
  const total = opening.lines.length;
  const counts = [1, 2, 3].map(
    (need) => opening.lines.filter((line) => (lines[`${opening.slug}/${line.id}`]?.copies ?? 0) >= need).length,
  );
  return (
    <Link className="opening" to={`/pembukaan/${opening.slug}`}>
      <Diagram fen={signature.fen} orientation={opening.side} label={`Posisi khas ${opening.name}`} />
      <h3>{opening.name}</h3>
      <p className="ink-moves">{signature.text}</p>
      <p className="opening-meta">
        {LEVEL_NAMES[opening.level]}, {total} varian
      </p>
      <span
        className="tally"
        role="img"
        aria-label={`${counts[0]} lembar putih, ${counts[1]} kuning, ${counts[2]} merah muda dari ${total}`}
      >
        {counts.map((count, index) => (
          <i key={index} className={`tally-${['white', 'yellow', 'pink'][index]}`}>
            <b style={{ width: `${(count / total) * 100}%` }} />
          </i>
        ))}
      </span>
    </Link>
  );
}

