import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Missing } from '../App';
import { SHEET_SHORT } from '../components/Sheet';
import { Trainer } from '../components/Trainer';
import { sharedPrefix } from '../domain/course';
import { useCourse } from '../domain/library';
import { nextSheet, type LineProgress } from '../domain/schedule';
import { getState } from '../domain/store';
import type { Course, Line, Sheet } from '../domain/types';

const ORDER: Sheet[] = ['white', 'yellow', 'pink'];

export function TrainPage() {
  const { slug, line: lineSlug } = useParams();
  const course = useCourse(slug);
  const line = course?.lines.find((item) => item.id === `${slug}/${lineSlug}`);
  if (!course || !line) return <Missing text="Varian ini tidak ditemukan." />;
  return <Session key={line.id} course={course} line={line} />;
}

function Session({ course, line }: { course: Course; line: Line }) {
  const [sheet, setSheet] = useState<Sheet>(() => nextSheet(getState().lines[line.id]));
  const [round, setRound] = useState(0);
  const [progress, setProgress] = useState<LineProgress | undefined>(() => getState().lines[line.id]);

  useEffect(() => {
    document.title = `${line.name} | ChessCraft`;
  }, [line.name]);

  const open = (target: Sheet) => {
    setSheet(target);
    setRound(round + 1);
  };

  const known = course.lines.filter((item) => (getState().lines[item.id]?.copies ?? 0) === 3);
  const startPly = getState().settings.skipKnown && sheet !== 'white' ? sharedPrefix(line, known) : 0;
  const index = course.lines.indexOf(line);
  const following =
    [...course.lines.slice(index + 1), ...course.lines.slice(0, index)].find(
      (item) => (getState().lines[item.id]?.copies ?? 0) < 3,
    ) ?? null;
  const copies = progress?.copies ?? 0;

  return (
    <div className="page training">
      <div className="training-head">
        <div>
          <h1>{line.name}</h1>
          <Link to={`/pembukaan/${course.slug}`}>{course.name}</Link>
        </div>
        <div className="segmented sheets" role="group" aria-label="Pilih lembar">
          {ORDER.map((name, order) => (
            <button
              key={name}
              type="button"
              className={`tab-${name}`}
              aria-pressed={sheet === name || (sheet === 'review' && name === 'pink')}
              disabled={order > copies}
              onClick={() => open(name === 'pink' && copies === 3 ? 'review' : name)}
            >
              {SHEET_SHORT[name]}
            </button>
          ))}
        </div>
      </div>
      <Trainer
        key={`${sheet}-${round}`}
        courseName={course.name}
        line={line}
        sheet={sheet}
        startPly={startPly}
        onFinish={setProgress}
        actions={({ progress: now, clean, restart }) => {
          if (sheet === 'white') {
            return (
              <button type="button" className="button" onClick={() => open('yellow')}>
                Lanjut ke lembar kuning
              </button>
            );
          }
          if (sheet === 'yellow') {
            return (
              <button type="button" className="button" onClick={() => open('pink')}>
                Lanjut ke lembar merah muda
              </button>
            );
          }
          if (!clean || now.copies < 3) {
            return (
              <button type="button" className="button" onClick={restart}>
                Tulis ulang
              </button>
            );
          }
          return following ? (
            <Link className="button" to={`/latihan/${following.id}`}>
              Varian berikutnya: {following.name}
            </Link>
          ) : (
            <Link className="button" to={`/pembukaan/${course.slug}`}>
              Kembali ke {course.name}
            </Link>
          );
        }}
      />
    </div>
  );
}
