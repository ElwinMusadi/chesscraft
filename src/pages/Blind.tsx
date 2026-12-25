import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Board } from '../components/Board';
import { Count, useKeys } from '../components/drillParts';
import { FollowDrill, type FollowResult } from '../components/FollowDrill';
import { Piece } from '../components/Piece';
import { SquareGrid } from '../components/SquareGrid';
import { useNarration, useSpeaker } from '../components/useVoice';
import { VoicePicker } from '../components/VoicePicker';
import { OPENINGS } from '../data';
import {
  BLIND_SHEETS,
  CLEAN_NEEDED,
  explainJump,
  JUMPS,
  jumpSession,
  KIND_NAMES,
  moveNumber,
  nextBlindSheet,
  optionName,
  pickLine,
  reaches,
  type BlindSheet,
  type Jump,
} from '../domain/blind';
import { compileOpening } from '../domain/course';
import { START_FEN } from '../domain/pgn';
import { play } from '../domain/sound';
import { scoreWords } from '../domain/spoken';
import { getState, recordBlindJump, recordBlindLine, setEdges, useApp } from '../domain/store';
import type { Line } from '../domain/types';
import { unlockVoice } from '../domain/voice';

type Mode = 'jump' | 'follow';

const SHEETS: Record<BlindSheet, { name: string; text: string }> = {
  white: { name: 'Putih', text: 'Papan kosong, panah, dan arti setiap langkah.' },
  yellow: { name: 'Kuning', text: 'Papan kosong tanpa panah. Kamu hanya mendapat notasinya.' },
  pink: { name: 'Merah muda', text: 'Papannya ditutup. Semuanya di kepala.' },
};

interface JumpLog {
  jump: Jump;
  right: boolean;
  ms: number;
}

interface LineResult extends FollowResult {
  line: Line;
  sheet: BlindSheet;
  record: boolean;
}

export function BlindPage() {
  const blind = useApp((state) => state.blind);
  const edges = useApp((state) => state.settings.edges);
  const found = useSpeaker();
  const speaker = useApp((state) => state.settings.voice) === 'off' ? null : (found ?? null);
  const [mode, setMode] = useState<Mode>(() => (getState().blind.jump ? 'follow' : 'jump'));
  const [sheet, setSheet] = useState<BlindSheet>(() => nextBlindSheet(getState().blind));
  const [run, setRun] = useState<{ id: number; line: Line | null } | null>(null);
  const [jumps, setJumps] = useState<JumpLog[] | null>(null);
  const [walked, setWalked] = useState<LineResult | null>(null);
  const recent = useRef<string[]>([]);
  const lines = useMemo(() => OPENINGS.flatMap((opening) => compileOpening(opening).lines), []);

  const startFollow = (on: BlindSheet, again?: Line) => {
    if (speaker) unlockVoice();
    const line = again ?? pickLine(lines, on, recent.current.slice(-20));
    recent.current.push(line.id);
    setMode('follow');
    setSheet(on);
    setWalked(null);
    setRun({ id: Date.now(), line });
  };

  if (run?.line) {
    return (
      <FollowDrill
        key={run.id}
        line={run.line}
        sheet={sheet}
        edges={edges}
        speaker={speaker}
        onQuit={() => setRun(null)}
        onDone={(result) => {
          const record = result.reach > getState().blind.reach[sheet];
          recordBlindLine(sheet, result.reach, result.clean);
          play('done');
          setWalked({ ...result, line: run.line!, sheet, record });
          setRun(null);
        }}
      />
    );
  }
  if (run) {
    return (
      <JumpDrill
        key={run.id}
        onQuit={() => setRun(null)}
        onDone={(log) => {
          recordBlindJump(log.filter((entry) => entry.right).length);
          play('done');
          setJumps(log);
          setRun(null);
        }}
      />
    );
  }
  if (walked) {
    return <Walked result={walked} speaker={speaker} onAgain={startFollow} onBack={() => setWalked(null)} />;
  }

  return (
    <div className="page notation">
      <div className="notation-start">
        <h1>Catur buta</h1>
        {mode === 'jump' && jumps ? (
          <JumpResult log={jumps} />
        ) : (
          <p className="lede">Ikuti partai tanpa melihat bidaknya, lalu sebut di mana mereka sekarang.</p>
        )}
        <div className="segmented" role="group" aria-label="Jenis latihan">
          <button type="button" aria-pressed={mode === 'jump'} onClick={() => setMode('jump')}>
            Satu bidak
          </button>
          <button type="button" aria-pressed={mode === 'follow'} onClick={() => setMode('follow')}>
            Ikuti langkah
          </button>
        </div>

        {mode === 'jump' ? (
          <>
            <p>Pemanasan. Satu bidak di papan kosong: bisakah ia sampai ke petak itu dalam satu langkah?</p>
            <div className="row">
              <button
                type="button"
                className="button"
                onClick={() => {
                  setJumps(null);
                  setRun({ id: Date.now(), line: null });
                }}
              >
                {jumps ? 'Sekali lagi' : `Mulai ${JUMPS} soal`}
              </button>
              {jumps && (
                <button type="button" className="button quiet" onClick={() => setMode('follow')}>
                  Lanjut ke Ikuti langkah
                </button>
              )}
            </div>
            {blind.jump > 0 && !jumps && (
              <p>
                Terbaikmu {blind.jump} dari {JUMPS}.
              </p>
            )}
          </>
        ) : (
          <>
            <div className="segmented sheets" role="group" aria-label="Pilih lembar">
              {BLIND_SHEETS.map((name) => (
                <button key={name} type="button" className={`tab-${name}`} aria-pressed={sheet === name} onClick={() => setSheet(name)}>
                  {SHEETS[name].name}
                </button>
              ))}
            </div>
            <p>
              {SHEETS[sheet].text}{' '}
              {blind.reach[sheet] > 0 && `Terjauhmu di lembar ini: langkah ${moveNumber(blind.reach[sheet])}.`}
            </p>
            {sheet !== 'pink' && (
              <label className="check">
                <input type="checkbox" checked={edges} onChange={(event) => setEdges(event.target.checked)} />
                <span>Tampilkan huruf dan angka di tepi</span>
              </label>
            )}
            <VoicePicker speaker={found} />
            <button type="button" className="button" onClick={() => startFollow(sheet)}>
              Mulai satu varian
            </button>
          </>
        )}
      </div>

      <section aria-labelledby="judul-bayangan">
        <h2 id="judul-bayangan">Cara membayangkan papan</h2>
        <ul className="ideas">
          <li>Jangan mengingat 32 bidak. Ingat yang sudah berpindah, sisanya masih di rumahnya.</li>
          <li>Setiap langkah, sebut dalam hati petak yang ditinggalkan dan petak yang dituju.</li>
          <li>Periksa dengan warna. Gajah tidak pernah berganti warna, kuda selalu.</li>
        </ul>
      </section>
    </div>
  );
}

// ---------- Satu bidak ----------

function JumpDrill({ onDone, onQuit }: { onDone: (log: JumpLog[]) => void; onQuit: () => void }) {
  const [session] = useState(() => jumpSession());
  const [log, setLog] = useState<JumpLog[]>([]);
  const [wrong, setWrong] = useState(false);
  const shownAt = useRef(performance.now());
  const index = log.length - (wrong ? 1 : 0);
  const jump = session[index];

  const next = (now: JumpLog[]) => {
    if (now.length >= session.length) return onDone(now);
    setWrong(false);
    shownAt.current = performance.now();
  };

  const answer = (can: boolean) => {
    if (wrong) return;
    const right = can === jump.can;
    const now = [...log, { jump, right, ms: performance.now() - shownAt.current }];
    play(right ? 'move' : 'wrong');
    setLog(now);
    if (right) next(now);
    else setWrong(true);
  };

  useKeys((char) => {
    if (char === 'b' || char === 't') answer(char === 'b');
  });

  const before = log[log.length - 1];
  return (
    <div className="page drill drill-letters">
      <div className="drill-prompt">
        <Count now={index + 1} total={session.length} right={log.filter((entry) => entry.right).length} onQuit={onQuit} />
        <div className="jump" aria-live="polite">
          <span className="target-piece" role="img" aria-label={KIND_NAMES[jump.piece]}>
            <Piece kind={jump.piece} color="w" />
          </span>
          <p className="target-name">
            {jump.from} ke {jump.to}
          </p>
        </div>
        <p className="drill-ask">Bisakah {KIND_NAMES[jump.piece]} sampai dalam satu langkah?</p>
      </div>
      <div className="drill-answer">
        {!wrong && (
          <div className="pair" role="group" aria-label="Jawaban">
            <button type="button" onClick={() => answer(true)}>
              Bisa
            </button>
            <button type="button" onClick={() => answer(false)}>
              Tidak
            </button>
          </div>
        )}
        <div className="drill-feedback" role="status">
          {wrong ? (
            <>
              <p className="status status-bad">{jump.can ? 'Bisa.' : 'Tidak bisa.'}</p>
              <p>{explainJump(jump)}</p>
              <div className="jump-board">
                <SquareGrid
                  orientation="w"
                  label={`Petak yang dicapai ${KIND_NAMES[jump.piece]} dari ${jump.from}`}
                  classOf={(square) =>
                    square === jump.to && !jump.can ? 'wrong' : square === jump.from || reaches(jump.piece, jump.from, square) ? 'mark' : ''
                  }
                  textOf={(square) => (square === jump.from || square === jump.to ? square : null)}
                />
              </div>
              <button type="button" className="button" autoFocus onClick={() => next(log)}>
                {log.length >= session.length ? 'Lihat hasil' : 'Lanjut'}
              </button>
            </>
          ) : (
            before?.right && (
              <p>
                Benar, {KIND_NAMES[before.jump.piece]} {before.jump.from} ke {before.jump.to} {before.jump.can ? 'bisa' : 'tidak bisa'}.
              </p>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function JumpResult({ log }: { log: JumpLog[] }) {
  const right = log.filter((entry) => entry.right);
  const missed = log.filter((entry) => !entry.right);
  const pace = right.length ? right.reduce((sum, entry) => sum + entry.ms, 0) / right.length / 1000 : 0;
  return (
    <div className="coords-result" role="status">
      <p className="blitz-score">
        <strong>{right.length}</strong> benar dari {log.length}
        {right.length > 0 && `, rata-rata ${pace.toFixed(1).replace('.', ',')} detik`}
      </p>
      {missed.length > 0 && (
        <ul className="missed-list">
          {missed.slice(0, 6).map(({ jump }) => (
            <li key={`${jump.piece}${jump.from}${jump.to}`}>
              <strong>
                {optionName(`w${jump.piece}`).split(' ')[0]} {jump.from} ke {jump.to}
              </strong>{' '}
              {explainJump(jump)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------- Hasil mengikuti langkah ----------

function Walked({
  result,
  speaker,
  onAgain,
  onBack,
}: {
  result: LineResult;
  speaker: SpeechSynthesisVoice | null;
  onAgain: (sheet: BlindSheet, line?: Line) => void;
  onBack: () => void;
}) {
  const record = useApp((state) => state.blind);
  const { line, sheet, right, skipped, total, reach, clean } = result;
  const title = clean ? 'Bersih sampai akhir' : 'Varian selesai';
  const score = scoreWords(right, total, skipped);
  const [figure, ...rest] = score.split(' ');
  useNarration({ speaker, step: 'hasil', lines: [`${title}. ${score}.`], gap: null });
  const course = OPENINGS.find((opening) => line.id.startsWith(`${opening.slug}/`))!;
  const last = line.plies[line.plies.length - 1];
  const up = BLIND_SHEETS[BLIND_SHEETS.indexOf(sheet) + 1] as BlindSheet | undefined;
  const ready = clean && up && record.clean[sheet] >= CLEAN_NEEDED;
  return (
    <div className="page drill drill-blind">
      <div className="drill-prompt">
        <h1>{title}</h1>
        <p className="blitz-score">
          <strong>{figure}</strong> {rest.join(' ')}
        </p>
      </div>
      <div className="drill-board">
        <Board fen={last?.fenAfter ?? START_FEN} lastMove={last} label="Posisi akhir varian" />
      </div>
      <div className="drill-answer">
        <p role="status">
          {reach > 0
            ? `Kamu mengikuti sampai langkah ${moveNumber(reach)} tanpa salah dan tanpa bantuan.${result.record ? ' Itu yang terjauh di lembar ini.' : ''}`
            : skipped
              ? 'Soal yang tidak dijawab di layar tidak masuk catatan. Ulangi varian ini, atau lanjut mendengarkan yang lain.'
              : 'Jejaknya sudah hilang di soal pertama. Ulangi varian ini selagi langkahnya masih kamu ingat.'}
        </p>
        {clean && up && !ready && (
          <p>
            Satu varian bersih lagi, lalu naik ke lembar {SHEETS[up].name.toLowerCase()}.
          </p>
        )}
        <p>
          Yang kamu ikuti: <Link to={`/pembukaan/${course.slug}`}>{course.name}</Link>, {line.name}.
        </p>
        <div className="row">
          {ready ? (
            <button type="button" className="button" onClick={() => onAgain(up)}>
              Naik ke lembar {SHEETS[up].name.toLowerCase()}
            </button>
          ) : null}
          {!clean && (
            <button type="button" className="button" onClick={() => onAgain(sheet, line)}>
              Ulangi varian ini
            </button>
          )}
          <button type="button" className={ready || !clean ? 'button quiet' : 'button'} onClick={() => onAgain(sheet)}>
            Varian lain
          </button>
          <button type="button" className="button quiet" onClick={onBack}>
            Ganti lembar
          </button>
        </div>
      </div>
    </div>
  );
}
