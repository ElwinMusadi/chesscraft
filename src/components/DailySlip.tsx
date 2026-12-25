import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { itemName, nameList } from '../domain/coords';
import { DAILY, dailyPlan, dailySummary } from '../domain/daily';
import { useApp } from '../domain/store';
import { AreaMark } from './SquareGrid';
import { useToday } from './useToday';
import { useSpeaker } from './useVoice';

/** Ajakan di beranda: 20 soal koordinat hari ini, atau hasilnya kalau sudah selesai. */
export function DailySlip() {
  const today = useToday();
  const skills = useApp((state) => state.squares);
  const daily = useApp((state) => state.daily);
  const voice = !!useSpeaker();
  const summary = useMemo(
    () => dailySummary(skills, dailyPlan(skills, today, daily, voice), daily),
    [skills, today, daily, voice],
  );

  if (daily?.day === today) {
    return (
      <section className="daily daily-done" aria-label="Koordinat hari ini">
        <p>
          <strong>Koordinat hari ini selesai.</strong> {daily.right} benar dari {daily.total}. Besok ada {DAILY} soal lagi.
        </p>
        <Link to="/koordinat/harian">Lihat hasilnya</Link>
      </section>
    );
  }

  const { weakest, fresh, heard, marks, side } = summary;
  const names = weakest.map(itemName);
  return (
    <section className="daily" aria-label="Koordinat hari ini">
      <AreaMark squares={marks} orientation={side} />
      <div>
        <p className="daily-title">{DAILY} soal koordinat hari ini</p>
        <p>
          {names.length > 0
            ? `Yang terlemah sekarang: ${nameList(names)}.`
            : fresh > 0 && Object.keys(skills).length === 0
              ? 'Mulai dari lajur dan baris. Besok soalnya dipilih dari yang masih lemah.'
              : fresh > 0
                ? 'Tidak ada yang lemah, jadi hari ini petak baru.'
                : 'Semuanya sudah hafal. Ini untuk memastikan tidak ada yang lepas.'}
          {side === 'b' && ' Papannya dari sisi Hitam.'}
          {heard > 0 && ` Termasuk ${heard} soal yang disebut dengan suara.`}
        </p>
      </div>
      <Link className="button" to="/koordinat/harian">
        Mulai {DAILY} soal
      </Link>
    </section>
  );
}
