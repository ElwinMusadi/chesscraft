import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SIDE_NAMES } from '../components/Sheet';
import { MISSTEPS } from '../data/missteps';
import { findLeaks, taughtMoves, type Finding } from '../domain/dissect';
import { claimGames, MAX_GAMES, ownResult, playerNames, readGames, type ReadResult, type SavedGame } from '../domain/games';
import { useDissected, type Dissected } from '../domain/library';
import { addRepairs, deleteGames, saveGames, useApp } from '../domain/store';

export const moveLabel = (item: Dissected, at: number) => {
  const ply = item.plies[at];
  return `${ply.number}${ply.color === 'w' ? '.' : '...'} ${ply.san}`;
};

export const rival = (game: SavedGame) => (game.side === 'w' ? game.black : game.white) || 'Lawan tanpa nama';

export const versus = (game: SavedGame) => ((game.side === 'w' ? game.black : game.white) ? `Lawan ${rival(game)}` : rival(game));

export function formatDate(day: string): string {
  if (!day) return 'tanpa tanggal';
  const [year, month, date] = day.split('-').map(Number);
  return new Intl.DateTimeFormat('id', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(year, month - 1, date));
}

const orList = (moves: string[]) =>
  moves.length < 3 ? moves.join(' atau ') : `${moves.slice(0, -1).join(', ')}, atau ${moves.at(-1)}`;

export const taughtText = (finding: Extract<Finding, { taught: unknown }>) =>
  orList(taughtMoves(finding.taught).map((item) => item.ply.san));

function shortFinding(item: Dissected): string {
  const { finding } = item;
  if (!finding) return 'Tidak bisa dibaca';
  switch (finding.kind) {
    case 'you':
      return `Kamu keluar dengan ${moveLabel(item, finding.at)}, teorinya ${taughtText(finding)}`;
    case 'opponent':
      return item.punishment
        ? `Lawan salah langkah dengan ${moveLabel(item, finding.at)}, ${item.punishment.found ? 'dan kamu menghukumnya' : 'hukumannya terlewat'}`
        : `Lawan keluar dengan ${moveLabel(item, finding.at)}`;
    case 'uncovered':
      return `${moveLabel(item, finding.at)} belum ada kursusnya`;
    case 'end':
      return `Kamu hafal sampai varian habis di langkah ${Math.ceil(finding.at / 2)}`;
    case 'inside':
      return 'Sesuai teori sampai akhir';
  }
}

export function DissectPage() {
  const games = useApp((state) => state.games);
  const repairs = useApp((state) => state.repairs);
  const items = useDissected(games, MISSTEPS);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [adding, setAdding] = useState(false);
  const [everyLeak, setEveryLeak] = useState(false);

  const leaks = useMemo(() => findLeaks(items), [items]);
  const shownLeaks = everyLeak ? leaks : leaks.slice(0, 5);
  const missing = shownLeaks.filter((leak) => !repairs[leak.key]);
  const total = (kind: Finding['kind']) => items.filter((item) => item.finding?.kind === kind).length;

  if (!games.length) {
    return (
      <div className="page mode-start dissect-start">
        <h1>Bedah partai</h1>
        <p className="lede">
          Tempel PGN partaimu. ChessCraft mencari langkah pertama yang keluar dari teori, siapa yang keluar lebih dulu, dan
          apa yang seharusnya dimainkan.
        </p>
        <Importer onDone={setNotice} />
      </div>
    );
  }

  const summary = [
    [total('you'), 'kali kamu keluar lebih dulu'],
    [total('opponent'), 'kali lawan yang keluar'],
    [total('end') + total('inside'), 'kali teorinya selesai'],
    [total('uncovered'), 'kali memakai pembukaan yang belum ada kursusnya'],
  ].filter(([count]) => count) as Array<[number, string]>;

  return (
    <div className="page dissect">
      <div>
        <h1>Bedah partai</h1>
        <p className="lede">
          Dari {games.length} partai: {summary.map(([count, text]) => `${count} ${text}`).join(', ')}.
        </p>
      </div>
      {notice && (
        <p className="notice good" role="status">
          {notice}
        </p>
      )}
      <details open={adding} onToggle={(event) => setAdding(event.currentTarget.open)}>
        <summary>Tambah partai</summary>
        <Importer
          onDone={(text) => {
            setNotice(text);
            setAdding(false);
          }}
        />
      </details>

      {leaks.length > 0 && (
        <section aria-labelledby="judul-bocor">
          <h2 id="judul-bocor">Yang paling sering terlewat</h2>
          <ul className="leaks">
            {shownLeaks.map((leak) => (
              <li key={leak.key}>
                <span className="ink-moves leak-moves">
                  <s>
                    {leak.taught.ply.number}
                    {leak.taught.ply.color === 'w' ? '. ' : '... '}
                    {leak.played[0].san}
                  </s>{' '}
                  {leak.taught.ply.san}
                </span>
                <span>
                  <strong>{leak.count} kali</strong>
                  {leak.played.length > 1 && `, juga dengan ${orList(leak.played.slice(1, 4).map((move) => move.san))}`}
                  <br />
                  <Link to={`/latihan/${leak.taught.lineId}`}>{lineTitle(items, leak.taught.lineId)}</Link>
                </span>
              </li>
            ))}
          </ul>
          <div className="row">
            {missing.length > 0 ? (
              <button
                type="button"
                className="button"
                onClick={() => {
                  addRepairs(missing.map((leak) => ({ lineId: leak.taught.lineId, ply: leak.taught.index })));
                  setNotice(`${missing.length} langkah masuk Perbaikan.`);
                }}
              >
                Masukkan {missing.length} langkah ke Perbaikan
              </button>
            ) : (
              <Link className="button" to="/perbaikan">
                Perbaiki sekarang
              </Link>
            )}
            {leaks.length > shownLeaks.length && (
              <button type="button" className="button quiet" onClick={() => setEveryLeak(true)}>
                Tampilkan semua {leaks.length} posisi
              </button>
            )}
          </div>
        </section>
      )}

      <section aria-labelledby="judul-partai">
        <h2 id="judul-partai">Semua partai</h2>
        <ul className="games">
          {items.map((item) => (
            <li key={item.game.id}>
              <Link to={`/bedah/${item.game.id}`}>
                <span className="game-score" aria-label={`Hasil ${ownResult(item.game) || 'tidak tercatat'}`}>
                  {ownResult(item.game)}
                </span>
                <span>
                  <strong>{rival(item.game)}</strong>
                  <span className="game-meta">
                    kamu {SIDE_NAMES[item.game.side]}, {formatDate(item.game.date)}
                  </span>
                </span>
                <span className={item.finding?.kind === 'you' ? 'game-finding bad' : 'game-finding'}>{shortFinding(item)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {confirming ? (
          <div className="notice bad">
            <p>Hapus {games.length} partai dari peramban ini? Progres latihan dan catatan Perbaikan tidak ikut terhapus.</p>
            <div className="row">
              <button
                type="button"
                className="button danger"
                onClick={() => {
                  deleteGames(games.map((game) => game.id));
                  setConfirming(false);
                  setNotice(null);
                }}
              >
                Hapus semua partai
              </button>
              <button type="button" className="button quiet" onClick={() => setConfirming(false)}>
                Batal
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="link-button" onClick={() => setConfirming(true)}>
            Hapus semua partai
          </button>
        )}
      </section>
    </div>
  );
}

const lineTitle = (items: readonly Dissected[], lineId: string) =>
  items.find((item) => item.line?.id === lineId)?.title ?? 'Latih variannya';

/** Baca dulu, lalu tanyakan pemainnya yang mana: sisi pemain tidak tertulis di PGN. */
function Importer({ onDone }: { onDone: (notice: string | null) => void }) {
  const remembered = useApp((state) => state.settings.player);
  const navigate = useNavigate();
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [read, setRead] = useState<ReadResult | null>(null);
  const [player, setPlayer] = useState('');
  const [error, setError] = useState('');

  const names = useMemo(() => (read ? playerNames(read.games) : []), [read]);
  const chosen = useMemo(() => {
    if (!read || !player) return [];
    return claimGames(read.games, player === ':w' ? { side: 'w' } : player === ':b' ? { side: 'b' } : { name: player.slice(1) });
  }, [read, player]);

  const parse = (source: string) => {
    const result = readGames(source);
    setError('');
    if (!result.games.length) {
      setRead(null);
      setError(
        result.skipped.length
          ? `Tidak ada partai yang bisa dibedah. ${result.skipped[0].label}: ${result.skipped[0].reason}.`
          : 'Teks itu kosong. Tempel PGN atau pilih berkasnya.',
      );
      return;
    }
    const known = playerNames(result.games);
    const own = known.find((item) => item.name.toLowerCase() === remembered.toLowerCase());
    // Hanya menebak kalau ada alasannya: namanya sudah pernah dipilih, atau muncul di lebih dari satu partai.
    setPlayer(own ? `@${own.name}` : known[0]?.count > 1 && known[0].count > (known[1]?.count ?? 0) ? `@${known[0].name}` : '');
    setRead(result);
  };

  const pick = async (picked: File | undefined) => {
    if (!picked) return;
    const bytes = await picked.arrayBuffer();
    let content: string;
    try {
      content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      // Berkas PGN lama sering memakai pengodean Windows.
      content = new TextDecoder('windows-1252').decode(bytes);
    }
    parse(content);
    if (file.current) file.current.value = '';
  };

  if (read) {
    const outside = read.games.length - chosen.length;
    return (
      <form
        className="importer"
        onSubmit={(event) => {
          event.preventDefault();
          if (!chosen.length) return;
          const dropped = saveGames(chosen, player.startsWith('@') ? player.slice(1) : '');
          setRead(null);
          setText('');
          onDone(
            `${chosen.length} partai ditambahkan.${dropped ? ` ${dropped} partai terlama dilepas karena batasnya ${MAX_GAMES}.` : ''}`,
          );
          if (chosen.length === 1) navigate(`/bedah/${chosen[0].id}`);
        }}
      >
        <p role="status">
          {read.games.length} partai terbaca{read.more ? `. Berkas ini berisi lebih banyak, tetapi hanya ${MAX_GAMES} pertama yang diambil` : ''}.
        </p>
        <label className="field">
          <span>Kamu yang mana?</span>
          <select required value={player} onChange={(event) => setPlayer(event.target.value)}>
            <option value="" disabled>
              Pilih pemain
            </option>
            {names.slice(0, 40).map((item) => (
              <option key={item.name} value={`@${item.name}`}>
                {item.name} ({item.count} partai)
              </option>
            ))}
            <option value=":w">Selalu Putih</option>
            <option value=":b">Selalu Hitam</option>
          </select>
        </label>
        {player && outside > 0 && <p>{outside} partai dilewati karena nama itu tidak ada di sana.</p>}
        {read.skipped.length > 0 && (
          <details>
            <summary>{read.skipped.length} partai tidak bisa dibaca</summary>
            <ul>
              {read.skipped.slice(0, 20).map((item, index) => (
                <li key={index}>
                  {item.label}: {item.reason}.
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className="row">
          <button type="submit" className="button" disabled={!chosen.length}>
            {chosen.length ? `Bedah ${chosen.length} partai` : 'Bedah'}
          </button>
          <button type="button" className="button quiet" onClick={() => setRead(null)}>
            Batal
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="importer"
      onSubmit={(event) => {
        event.preventDefault();
        parse(text);
      }}
    >
      <label className="field">
        <span>PGN, boleh berisi banyak partai</span>
        <textarea
          rows={7}
          value={text}
          spellCheck={false}
          placeholder={'[White "Kamu"]\n[Black "Lawan"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5'}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      {error && (
        <p className="notice bad" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button type="submit" className="button" disabled={!text.trim()}>
          Baca partai
        </button>
        <button type="button" className="button quiet" onClick={() => file.current?.click()}>
          Pilih berkas PGN
        </button>
        <input ref={file} type="file" accept=".pgn,.txt,application/x-chess-pgn,text/plain" hidden onChange={(event) => void pick(event.target.files?.[0])} />
      </div>
      <p>
        Di Lichess dan Chess.com, PGN ada di menu bagikan setiap partai. Partaimu hanya disimpan di peramban ini, dan yang
        dibedah 20 langkah pertama.
      </p>
    </form>
  );
}
