import { Link } from 'react-router-dom';
import { Diagram } from '../components/Board';
import { ENDGAMES, GROUP_NAMES, TASK_COUNT, taskId, type EndgameLesson } from '../data/endgames';
import { taskSide } from '../domain/endgame';
import { useApp } from '../domain/store';

export function EndgamesPage() {
  const solved = useApp((state) => state.endgames);
  const best = useApp((state) => state.judgeBest);
  const done = new Set(solved);
  const count = (lesson: EndgameLesson) => lesson.tasks.filter((_, index) => done.has(taskId(lesson, index))).length;
  const total = ENDGAMES.reduce((sum, lesson) => sum + count(lesson), 0);
  const next = ENDGAMES.find((lesson) => count(lesson) < lesson.tasks.length);

  return (
    <div className="page endgames">
      <h1>Endgame</h1>
      <p className="lede">
        Dua belas endgame yang paling sering menentukan. Di hampir semuanya lawanmu tidak pernah salah, jadi hanya langkah yang tepat yang berhasil.
      </p>
      <div className="row">
        {next ? (
          <Link className="button" to={`/endgame/${next.slug}`}>
            {total ? 'Lanjutkan' : 'Mulai'}: {next.name}
          </Link>
        ) : (
          <p className="status">Semua soal selesai.</p>
        )}
        <span>
          {total} dari {TASK_COUNT} soal selesai
        </span>
      </div>

      {(['mat', 'pion', 'perwira'] as const).map((group) => (
        <section key={group} aria-labelledby={`grup-${group}`}>
          <h2 id={`grup-${group}`}>{GROUP_NAMES[group]}</h2>
          <ul className="endgame-list">
            {ENDGAMES.filter((lesson) => lesson.group === group).map((lesson) => {
              const task = lesson.tasks[0];
              return (
                <li key={lesson.slug}>
                  <Link to={`/endgame/${lesson.slug}`}>
                    <Diagram fen={task.fen} orientation={taskSide(task)} label={`Contoh posisi ${lesson.name}`} />
                    <span>
                      <strong>{lesson.name}</strong>
                      <span className="endgame-summary">{lesson.summary}</span>
                      <span className="pips" role="img" aria-label={`${count(lesson)} dari ${lesson.tasks.length} soal selesai`}>
                        {lesson.tasks.map((_, index) => (
                          <i key={index} className={done.has(taskId(lesson, index)) ? 'done' : undefined} />
                        ))}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
            {group === 'pion' && (
              <li>
                <Link to="/endgame/tebak">
                  <Diagram fen="8/8/3k4/8/3KP3/8/8/8 w - - 0 1" label="Contoh posisi tebakan" />
                  <span>
                    <strong>Menang atau remis?</strong>
                    <span className="endgame-summary">Posisi raja dan pion acak tanpa habis. Tebak hasilnya sebelum bermain.</span>
                    <span className="endgame-summary">{best ? `Beruntun terpanjang ${best}` : 'Belum ada rekor'}</span>
                  </span>
                </Link>
              </li>
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}
