import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { OPENINGS } from '../data';
import { TASK_COUNT } from '../data/endgames';
import { JUMPS, moveNumber } from '../domain/blind';
import { knownCount, SQUARES } from '../domain/coords';
import { compileOpening } from '../domain/course';
import { formatScore, ROUNDS } from '../domain/cup';
import { download } from '../domain/download';
import { compileCustom, dueLines, findLine } from '../domain/library';
import { NOTATION_KNOWN, notationKey, TOPICS, type Direction } from '../domain/notation';
import { addDays, dayKey, streak } from '../domain/schedule';
import { replaceState, sanitizeState, setState, useApp } from '../domain/store';

const WEEKS = 16;

export function ProgressPage() {
  const state = useApp((current) => current);
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const today = dayKey(new Date());
  const courses = [...OPENINGS.map(compileOpening), ...state.custom.map(compileCustom)];
  const started = courses
    .map((course) => ({ course, copies: course.lines.map((line) => state.lines[line.id]?.copies ?? 0) }))
    .filter(({ copies }) => copies.some((count) => count > 0));
  const mastered = started.reduce((sum, item) => sum + item.copies.filter((count) => count === 3).length, 0);
  const run = streak(state.days, today);
  // Latihan koordinat, notasi, catur buta, dan endgame juga mengisi kalender walau belum ada varian yang ditulis.
  const summary = [
    started.length > 0 && `${mastered} varian dikuasai, ${dueLines(state).length} perlu diulas hari ini.`,
    run > 0 && `Kamu berlatih ${run} hari beruntun.`,
  ].filter(Boolean);
  const rules = (direction: Direction) =>
    TOPICS.filter((topic) => (state.notation[notationKey(direction, topic.id)] ?? 0) >= NOTATION_KNOWN).length;

  const weekday = (new Date().getDay() + 6) % 7;
  const first = addDays(today, -(WEEKS - 1) * 7 - weekday);
  const calendar = Array.from({ length: WEEKS * 7 }, (_, index) => addDays(first, index));

  const restore = async (picked: File | undefined) => {
    if (!picked) return;
    try {
      const next = sanitizeState(JSON.parse(await picked.text()));
      if (!next) throw new Error('bentuk tidak dikenal');
      replaceState(next);
      setMessage({ tone: 'good', text: 'Cadangan dipulihkan.' });
    } catch {
      setMessage({ tone: 'bad', text: 'Berkas itu bukan cadangan ChessCraft. Progresmu tidak diubah.' });
    }
    if (file.current) file.current.value = '';
  };

  return (
    <div className="page progress">
      <h1>Progres</h1>
      <p className="lede">
        {summary.length
          ? summary.join(' ')
          : Object.keys(state.days).length
            ? 'Hari ini belum terisi. Satu latihan apa pun sudah cukup.'
            : 'Belum ada latihan tercatat. Selesaikan satu latihan, dan hari ini akan terisi.'}
      </p>

      <section aria-labelledby="judul-kalender">
        <h2 id="judul-kalender">Hari latihan</h2>
        <div className="calendar" role="img" aria-label={`Kalender latihan ${WEEKS} minggu terakhir`}>
          {calendar.map((day) => {
            const count = state.days[day] ?? 0;
            const tone = day > today ? 'future' : count >= 9 ? 'pink' : count >= 4 ? 'yellow' : count > 0 ? 'white' : 'none';
            return <i key={day} className={`day-${tone}${day === today ? ' today' : ''}`} title={`${day}: ${count} latihan`} />;
          })}
        </div>
        <p className="legend">
          <i className="day-white" /> 1 sampai 3 latihan <i className="day-yellow" /> 4 sampai 8 <i className="day-pink" /> 9
          atau lebih
        </p>
      </section>

      {started.length > 0 && (
        <section aria-labelledby="judul-kursus">
          <h2 id="judul-kursus">Pembukaan yang sedang dipelajari</h2>
          <table className="course-table">
            <thead>
              <tr>
                <th scope="col">Pembukaan</th>
                <th scope="col">Putih</th>
                <th scope="col">Kuning</th>
                <th scope="col">Merah muda</th>
              </tr>
            </thead>
            <tbody>
              {started.map(({ course, copies }) => (
                <tr key={course.slug}>
                  <th scope="row">
                    <Link to={`/pembukaan/${course.slug}`}>{course.name}</Link>
                  </th>
                  {[1, 2, 3].map((need) => (
                    <td key={need}>
                      {copies.filter((count) => count >= need).length}/{copies.length}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section aria-labelledby="judul-rekor">
        <h2 id="judul-rekor">Rekor latihan</h2>
        <dl className="records">
          {[
            ['/koordinat', 'Koordinat, sisi Putih', `${knownCount(state.squares, 'find', 'w', SQUARES)} dari 64 petak`],
            ['/koordinat', 'Koordinat, sisi Hitam', `${knownCount(state.squares, 'find', 'b', SQUARES)} dari 64 petak`],
            ['/notasi', 'Notasi, membaca', `${rules('read')} dari ${TOPICS.length} aturan`],
            ['/notasi', 'Notasi, menulis', `${rules('write')} dari ${TOPICS.length} aturan`],
            ['/notasi', 'Notasi, mendengar', `${rules('hear')} dari ${TOPICS.length} aturan`],
            ['/notasi', 'Dikte tanpa salah', `${state.dictated.filter((id) => findLine(id, state)).length} varian`],
            ['/buta', 'Catur buta, satu bidak', `${state.blind.jump} dari ${JUMPS} benar`],
            ['/buta', 'Catur buta, papan ditutup', state.blind.reach.pink ? `sampai langkah ${moveNumber(state.blind.reach.pink)}` : 'belum dicoba'],
            ['/endgame', 'Endgame', `${state.endgames.length} dari ${TASK_COUNT} soal`],
            ['/blitz', 'Blitz', `${state.blitzBest} langkah`],
            ['/simultan', 'Simultan', `${state.simulBest} papan`],
            ['/salah-langkah', 'Salah Langkah', `${state.solved.length} soal`],
            ['/turnamen', 'Turnamen', `${formatScore(state.cupBest)} dari ${ROUNDS}`],
          ].map(([to, name, value]) => (
            <div key={name}>
              <dt>
                <Link to={to}>{name}</Link>
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="judul-setelan">
        <h2 id="judul-setelan">Setelan</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={state.settings.sound}
            onChange={(event) =>
              setState((current) => ({ ...current, settings: { ...current.settings, sound: event.target.checked } }))
            }
          />
          <span>Bunyi saat bidak melangkah</span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={state.settings.skipKnown}
            onChange={(event) =>
              setState((current) => ({ ...current, settings: { ...current.settings, skipKnown: event.target.checked } }))
            }
          />
          <span>
            Mulai dari percabangan
            <small>Lewati langkah awal yang sama dengan varian yang sudah kamu kuasai.</small>
          </span>
        </label>
      </section>

      <section aria-labelledby="judul-cadangan">
        <h2 id="judul-cadangan">Cadangan</h2>
        <p>Progres dan kursus buatanmu hanya ada di peramban ini. Unduh cadangan sebelum pindah perangkat.</p>
        <div className="row">
          <button
            type="button"
            className="button quiet"
            onClick={() => download(`chesscraft-${today}.json`, JSON.stringify(state, null, 2), 'application/json')}
          >
            Unduh cadangan
          </button>
          <button type="button" className="button quiet" onClick={() => file.current?.click()}>
            Pulihkan cadangan
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => void restore(event.target.files?.[0])}
          />
        </div>
        <p>Memulihkan cadangan akan mengganti progres yang ada sekarang.</p>
        {message && (
          <p className={`notice ${message.tone}`} role="status">
            {message.text}
          </p>
        )}
      </section>
    </div>
  );
}
