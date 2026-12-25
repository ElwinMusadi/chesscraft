import { useState } from 'react';
import { CoordsDrill, SECONDS, type Entry, type Pace } from '../components/CoordsDrill';
import { MissedList } from '../components/MissedList';
import { AreaMark, SquareGrid } from '../components/SquareGrid';
import { useSpeaker } from '../components/useVoice';
import { NO_VOICE, VoiceCheck } from '../components/VoicePicker';
import { ANCHORS } from '../data/anchors';
import {
  areaById,
  AREAS,
  areaSupply,
  DRILL_NAMES,
  DRILLS,
  FAST,
  FILES,
  findHabit,
  HABIT_TEXT,
  knownCount,
  nextPlan,
  skillKey,
  squaresOf,
  toneOf,
  type Area,
  type Drill,
} from '../domain/coords';
import { getState, recordSession, setEdges, useApp } from '../domain/store';
import type { Side } from '../domain/types';
import { unlockVoice } from '../domain/voice';

const QUESTIONS = 20;

interface Setup {
  drill: Drill;
  side: Side;
  area: Area;
}

export function CoordsPage() {
  const skills = useApp((state) => state.squares);
  const slips = useApp((state) => state.slips);
  const sprints = useApp((state) => state.sprints);
  const edges = useApp((state) => state.settings.edges);
  const speaker = useSpeaker();
  const [setup, setSetup] = useState<Setup>(() => nextPlan(getState().squares) ?? { drill: 'find', side: 'w', area: areaById('semua') });
  const [run, setRun] = useState<{ pace: Pace; items: string[]; round: number } | null>(null);
  const [result, setResult] = useState<{ pace: Pace; log: Entry[]; record: boolean } | null>(null);
  const [looked, setLooked] = useState<string | null>(null);

  const { drill, side, area } = setup;
  /** Daftar suara bisa datang sedikit terlambat setelah halaman dibuka. */
  const mute = drill === 'hear' && !speaker;
  const sprintKey = drill === 'color' ? 'color' : `${drill}:${side}`;

  const change = (next: Partial<Setup>) => {
    const merged = { ...setup, ...next };
    // Lajur dan baris tidak punya satu warna.
    if (merged.drill === 'color' && merged.area.items[0].length === 1) merged.area = areaById('pusat');
    setSetup(merged);
    setResult(null);
  };

  const start = (pace: Pace, items: string[] = pace === 'sprint' ? areaById('semua').items : area.items) => {
    if (drill === 'hear') unlockVoice();
    setResult(null);
    setRun({ pace, items, round: (run?.round ?? 0) + 1 });
  };

  if (run && !result) {
    const total = run.pace === 'sprint' ? Infinity : Math.max(QUESTIONS, Math.min(run.items.length, 24));
    return (
      <CoordsDrill
        key={run.round}
        pace={run.pace}
        total={total}
        supply={() => areaSupply(setup, run.items, total, () => getState().squares)}
        edges={edges}
        speaker={speaker}
        onQuit={() => setRun(null)}
        onDone={(log) => {
          const score = log.filter((entry) => entry.right).length;
          const best = getState().sprints[sprintKey] ?? 0;
          recordSession(run.pace === 'sprint' && !edges ? { key: sprintKey, score } : undefined);
          setResult({ pace: run.pace, log, record: run.pace === 'sprint' && !edges && score > best });
        }}
      />
    );
  }

  const inArea = new Set(area.items.flatMap(squaresOf));
  const plan = nextPlan(skills);
  const suggested = plan && plan.drill === drill && plan.side === side && plan.area.id === area.id;
  const habit = findHabit(slips);
  const missed = result ? [...new Set(result.log.filter((entry) => !entry.right).map((entry) => entry.item))] : [];
  const missedSquares = new Set(missed.flatMap(squaresOf));

  return (
    <div className="page coords">
      <div className="coords-map">
        <SquareGrid
          orientation={side}
          label="Peta hafalan. Ketuk petak untuk melihat jangkarnya."
          onPick={setLooked}
          classOf={(square) =>
            [
              `tone-${toneOf(skills[skillKey(drill, side, square)])}`,
              inArea.has(square) ? '' : 'outside',
              missedSquares.has(square) ? 'missed' : '',
              looked === square ? 'looked' : '',
            ].join(' ')
          }
          textOf={(square) => square}
        />
        <p className="legend">
          <i className="day-white" /> baru dikenal <i className="day-yellow" /> hampir <i className="day-pink" /> hafal
        </p>
        <p className="anchor" role="status">
          {looked ? (
            <>
              <strong>{looked}</strong> {ANCHORS[looked]}
            </>
          ) : (
            'Ketuk petak mana pun untuk melihat apa yang biasa terjadi di sana.'
          )}
        </p>
      </div>

      <div className="coords-side">
        <h1>Koordinat papan</h1>
        {result ? (
          <Result result={result} drill={drill} best={sprints[sprintKey] ?? 0} missed={missed} edges={edges} />
        ) : (
          <p>
            {Object.keys(skills).length === 0
              ? 'Mulai dari lajur dan baris, lalu pusat, lalu seperempat papan. Setiap petak dihitung hafal kalau jawabanmu benar dan cepat.'
              : suggested
                ? 'Ini lanjutan yang disarankan. Petak yang masih lemah akan muncul lebih sering.'
                : plan
                  ? `Saran berikutnya: ${DRILL_NAMES[plan.drill].toLowerCase()}, ${plan.area.name}, dari sisi ${plan.side === 'w' ? 'Putih' : 'Hitam'}.`
                  : 'Seluruh papan sudah hafal dari kedua sisi.'}
          </p>
        )}

        <div className="row">
          {result && missed.length > 0 && (
            <button type="button" className="button" disabled={mute} onClick={() => start('calm', missed)}>
              Latih yang salah
            </button>
          )}
          <button type="button" className={result && missed.length ? 'button quiet' : 'button'} disabled={mute} onClick={() => start('calm')}>
            {result?.pace === 'calm' ? 'Ulangi wilayah ini' : `Mulai ${QUESTIONS} soal`}
          </button>
          <button type="button" className="button quiet" disabled={mute} onClick={() => start('sprint')}>
            {SECONDS} detik, seluruh papan
          </button>
          {!suggested && plan && (
            <button type="button" className="button quiet" onClick={() => change(plan)}>
              Pakai saran
            </button>
          )}
        </div>

        {habit && (
          <div className="notice">
            <p>
              <strong>{HABIT_TEXT[habit.habit].name}</strong>, {habit.count} dari {slips.length} kekeliruan terakhir.
            </p>
            <p>{HABIT_TEXT[habit.habit].tip}</p>
          </div>
        )}

        <div className="coords-options">
          <div className="segmented" role="group" aria-label="Jenis latihan">
            {DRILLS.map((item) => (
              <button
                key={item}
                type="button"
                aria-label={DRILL_NAMES[item]}
                aria-pressed={drill === item}
                disabled={item === 'hear' && speaker === null}
                onClick={() => change({ drill: item })}
              >
                {DRILL_NAMES[item].split(' ')[0]}
              </button>
            ))}
          </div>
          <p>
            {drill === 'find' && 'Kamu mendapat nama, lalu mengetuk petaknya.'}
            {drill === 'name' && 'Satu petak menyala, lalu kamu menyebut namanya.'}
            {drill === 'hear' && 'Petaknya disebut dengan suara dan tidak ditulis. Kamu mengetuknya di papan.'}
            {drill === 'color' && 'Tanpa papan. Kamu mendapat nama, lalu menjawab terang atau gelap.'}
            {speaker === null && ` ${NO_VOICE}`}
          </p>
          {drill === 'hear' && <VoiceCheck speaker={speaker} sample="Petak b4, lalu d4." />}
          {drill !== 'color' && (
            <>
              <div className="segmented" role="group" aria-label="Sisi papan">
                {(['w', 'b'] as const).map((item) => (
                  <button key={item} type="button" aria-pressed={side === item} onClick={() => change({ side: item })}>
                    {item === 'w' ? 'Dari sisi Putih' : 'Dari sisi Hitam'}
                  </button>
                ))}
              </div>
              <label className="check">
                <input type="checkbox" checked={edges} onChange={(event) => setEdges(event.target.checked)} />
                <span>
                  Tampilkan huruf dan angka di tepi
                  <small>Bagus untuk permulaan. Petak baru bisa dihitung hafal setelah ini dimatikan.</small>
                </span>
              </label>
            </>
          )}
        </div>

        <ul className="areas" aria-label="Wilayah">
          {AREAS.filter((item) => drill !== 'color' || item.items[0].length === 2).map((item) => {
            const known = knownCount(skills, drill, side, item.items);
            return (
              <li key={item.id}>
                <button type="button" aria-pressed={area.id === item.id} onClick={() => change({ area: item })}>
                  <AreaMark squares={item.items.flatMap(squaresOf).filter((square) => markIn(item, square))} orientation={side} />
                  <span>
                    <strong>{item.name}</strong>
                    <small className={known === item.items.length ? 'all-known' : undefined}>
                      {known === item.items.length ? 'Hafal semua' : `${known} dari ${item.items.length} hafal`}
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Lajur dan baris digambar berselang supaya arah garisnya terlihat. */
const markIn = (area: Area, square: string) =>
  area.id === 'lajur' ? FILES.indexOf(square[0]) % 2 === 0 : area.id === 'baris' ? Number(square[1]) % 2 === 1 : true;

function Result({
  result,
  drill,
  best,
  missed,
  edges,
}: {
  result: { pace: Pace; log: Entry[]; record: boolean };
  drill: Drill;
  best: number;
  missed: string[];
  edges: boolean;
}) {
  const right = result.log.filter((entry) => entry.right);
  const pace = right.length ? right.reduce((sum, entry) => sum + entry.ms, 0) / right.length / 1000 : 0;
  const slow = right.filter((entry) => entry.ms > FAST[drill]).length;
  const seconds = pace.toFixed(1).replace('.', ',');
  return (
    <div className="coords-result" role="status">
      <p className="blitz-score">
        <strong>{right.length}</strong> benar dari {result.log.length}
        {right.length > 0 && `, rata-rata ${seconds} detik`}
      </p>
      <p>
        {result.pace === 'sprint' &&
          (edges ? 'Rekor tidak dicatat selama huruf dan angka di tepi tampil. ' : result.record ? 'Rekor barumu. ' : `Rekormu ${best}. `)}
        {missed.length
          ? 'Yang meleset ditandai di peta:'
          : slow
            ? `Tanpa salah. ${slow} jawaban masih lambat, jadi petaknya belum dihitung hafal.`
            : 'Tanpa salah dan semuanya cepat.'}
      </p>
      <MissedList items={missed} color={drill === 'color'} />
    </div>
  );
}
