import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trainer } from '../components/Trainer';
import { dueLines, findCourse } from '../domain/library';
import { addDays, dayKey } from '../domain/schedule';
import { getState, useApp } from '../domain/store';

export function ReviewPage() {
  // Antrean dibekukan saat halaman dibuka; varian yang gagal masuk lagi di belakang.
  const [queue, setQueue] = useState(() => dueLines(getState()));
  const [done, setDone] = useState(0);
  const [round, setRound] = useState(0);
  const lines = useApp((state) => state.lines);

  if (!queue.length) {
    const today = dayKey(new Date());
    const upcoming = Object.entries(lines)
      .filter(([id, item]) => item.copies === 3 && item.due && findCourse(id.split('/')[0]))
      .map(([, item]) => item.due!)
      .sort();
    return (
      <div className="empty page">
        <h1>{done ? 'Ulasan hari ini selesai' : 'Belum ada yang perlu diulas'}</h1>
        <p>
          {upcoming.length
            ? `Ulasan berikutnya ${describeDay(upcoming[0], today)}.`
            : 'Selesaikan ketiga lembar sebuah varian, dan ulasannya akan muncul di sini besok.'}
        </p>
        <Link className="button" to="/pembukaan">
          Pelajari varian baru
        </Link>
      </div>
    );
  }

  const [{ course, line }, ...rest] = queue;
  return (
    <div className="page training">
      <div className="training-head">
        <div>
          <h1>Ulasan hari ini</h1>
          <p>
            {queue.length} varian tersisa{done ? `, ${done} selesai` : ''}
          </p>
        </div>
      </div>
      <Trainer
        key={`${line.id}-${round}`}
        courseName={course.name}
        line={line}
        sheet="review"
        actions={({ clean }) => (
          <button
            type="button"
            className="button"
            onClick={() => {
              setQueue(clean ? rest : [...rest, queue[0]]);
              setDone(done + (clean ? 1 : 0));
              setRound(round + 1);
            }}
          >
            {rest.length || !clean ? 'Varian berikutnya' : 'Selesai'}
          </button>
        )}
      />
    </div>
  );
}

function describeDay(day: string, today: string): string {
  if (day <= today) return 'hari ini';
  if (day === addDays(today, 1)) return 'besok';
  const [year, month, date] = day.split('-').map(Number);
  return new Intl.DateTimeFormat('id', { weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(year, month - 1, date),
  );
}
