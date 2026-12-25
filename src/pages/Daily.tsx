import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CoordsDrill, type Entry } from '../components/CoordsDrill';
import { MissedList } from '../components/MissedList';
import { SquareGrid } from '../components/SquareGrid';
import { useSpeaker } from '../components/useVoice';
import { itemName, KNOWN, skillKey, squaresOf, toneOf, type Skills } from '../domain/coords';
import { DAILY, dailyPlan, dailySupply, missedItems, missKey, squareValue, type DailyPlan, type DailyResult } from '../domain/daily';
import { dayKey } from '../domain/schedule';
import { getState, recordDaily, useApp } from '../domain/store';

interface Session {
  round: number;
  /** Hari saat sesi dibuka. Sesi yang melewati tengah malam tetap milik hari itu. */
  day: string;
  plan: DailyPlan;
  before: Skills;
}

/** Yang baru saja hafal, dipisah karena hafal lewat telinga punya nilai sendiri. */
interface Learned {
  eye: string[];
  ear: string[];
}

function open(round: number, voice: boolean): Session {
  const day = dayKey(new Date());
  const { squares: before, daily } = getState();
  return { round, day, plan: dailyPlan(before, day, daily, voice), before };
}

export function DailyPage() {
  const navigate = useNavigate();
  const edges = useApp((state) => state.settings.edges);
  const speaker = useSpeaker();
  // Daftar suara yang belum datang dianggap ada. Kalau ternyata tidak ada, soal suaranya diganti saat gilirannya tiba.
  const voice = speaker !== null;
  const [session, setSession] = useState<Session | null>(() =>
    getState().daily?.day === dayKey(new Date()) ? null : open(1, voice),
  );
  const [result, setResult] = useState<{ daily: DailyResult; learned: Learned } | null>(() => {
    const daily = getState().daily;
    return daily && !session ? { daily, learned: { eye: [], ear: [] } } : null;
  });

  if (session) {
    const finish = (log: Entry[]) => {
      const daily: DailyResult = {
        day: session.day,
        side: session.plan.questions[0].side,
        right: log.filter((entry) => entry.right).length,
        total: log.length,
        missed: [...new Set(log.filter((entry) => !entry.right).map(missKey))],
      };
      const after = getState().squares;
      const learned = log.filter(({ drill, side, item }) => {
        const key = skillKey(drill, side, item);
        return (session.before[key] ?? 0) < KNOWN && (after[key] ?? 0) >= KNOWN;
      });
      const names = (ear: boolean) => [...new Set(learned.filter(({ drill }) => (drill === 'hear') === ear).map(({ item }) => item))];
      recordDaily(daily);
      setResult({ daily, learned: { eye: names(false), ear: names(true) } });
      setSession(null);
    };
    return (
      <CoordsDrill
        key={session.round}
        pace="calm"
        total={DAILY}
        supply={() => dailySupply(session.plan, session.before)}
        edges={edges}
        speaker={speaker}
        onQuit={() => navigate('/')}
        onDone={finish}
      />
    );
  }

  return result && <Finished {...result} onMore={() => setSession(open(Date.now(), voice))} />;
}

function Finished({ daily, learned, onMore }: { daily: DailyResult; learned: Learned; onMore: () => void }) {
  const skills = useApp((state) => state.squares);
  const items = missedItems(daily);
  const missed = new Set(items.flatMap(squaresOf));
  return (
    <div className="page coords">
      <div className="coords-map">
        <SquareGrid
          orientation={daily.side}
          label="Peta hafalan setelah soal hari ini"
          classOf={(square) =>
            `tone-${toneOf(squareValue(skills, daily.side, square))}${missed.has(square) ? ' missed' : ''}`
          }
          textOf={(square) => square}
        />
        <p className="legend">
          <i className="day-white" /> baru dikenal <i className="day-yellow" /> hampir <i className="day-pink" /> hafal
        </p>
      </div>
      <div className="coords-side">
        <h1>Koordinat hari ini selesai</h1>
        <div className="coords-result" role="status">
          <p className="blitz-score">
            <strong>{daily.right}</strong> benar dari {daily.total}
          </p>
          {learned.eye.length > 0 && <p>Baru saja hafal: {learned.eye.map(itemName).join(', ')}.</p>}
          {learned.ear.length > 0 && <p>Baru saja hafal lewat telinga: {learned.ear.map(itemName).join(', ')}.</p>}
          <p>{daily.missed.length ? 'Yang meleset diutamakan besok:' : 'Tanpa salah. Besok giliran petak terlemah berikutnya.'}</p>
          <MissedList items={items} />
        </div>
        <div className="row">
          <Link className="button" to="/">
            Kembali ke beranda
          </Link>
          <button type="button" className="button quiet" onClick={onMore}>
            {DAILY} soal lagi
          </button>
          <Link className="button quiet" to="/koordinat">
            Pilih wilayah sendiri
          </Link>
        </div>
      </div>
    </div>
  );
}
