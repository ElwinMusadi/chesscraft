import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Board } from '../components/Board';
import { focusQuietly } from '../components/focus';
import { shuffle } from '../domain/blitz';
import { findCourse, findLine } from '../domain/library';
import { repairKey, REPAIR_ROUNDS } from '../domain/repair';
import { play } from '../domain/sound';
import { getState, recordRepair, useApp } from '../domain/store';

/** Hanya catatan yang variannya masih ada; kursus buatan bisa saja sudah diubah. */
function openRepairs(): string[] {
  const state = getState();
  return shuffle(Object.values(state.repairs).filter((item) => findLine(item.lineId, state)?.plies[item.ply])).map((item) =>
    repairKey(item.lineId, item.ply),
  );
}

export function RepairPage() {
  const [queue, setQueue] = useState(openRepairs);
  const [fixed, setFixed] = useState(0);
  const [phase, setPhase] = useState<'ask' | 'right' | 'wrong'>('ask');
  const [slip, setSlip] = useState('');
  const repairs = useApp((state) => state.repairs);

  const key = queue[0];
  const item = useMemo(() => {
    if (!key) return null;
    const at = key.lastIndexOf('#');
    const line = findLine(key.slice(0, at));
    const index = Number(key.slice(at + 1));
    const ply = line?.plies[index];
    return line && ply ? { line, ply, before: index ? line.plies[index - 1] : null } : null;
  }, [key]);

  // Sudah dua kali benar berarti hilang dari catatan; selain itu kembali ke belakang antrean.
  const next = () => {
    const resolved = !getState().repairs[key];
    if (resolved) setFixed(fixed + 1);
    setQueue(resolved ? queue.slice(1) : [...queue.slice(1), key]);
    setPhase('ask');
  };

  useEffect(() => {
    if (phase !== 'right' || item?.ply.comment) return;
    const timer = setTimeout(next, 700);
    return () => clearTimeout(timer);
  }, [phase, item]);

  if (!item) {
    return (
      <div className="empty page">
        <h1>{fixed ? 'Semua langkah sudah diperbaiki' : 'Tidak ada yang perlu diperbaiki'}</h1>
        <p>
          {fixed
            ? `${fixed} langkah kamu jawab benar ${REPAIR_ROUNDS} kali berturut-turut.`
            : 'Langkah yang salah saat menulis dari ingatan, blitz, atau simultan akan dikumpulkan di sini.'}
        </p>
        <Link className="button" to="/latihan">
          Pilih latihan lain
        </Link>
      </div>
    );
  }

  const { line, ply, before } = item;
  const left = repairs[key]?.left ?? 0;
  return (
    <div className="page blitz">
      <div className="blitz-board">
        <Board
          fen={phase === 'right' ? ply.fenAfter : ply.fenBefore}
          orientation={line.side}
          movable={phase === 'right' ? null : line.side}
          lastMove={phase === 'right' ? ply : before}
          arrow={phase === 'wrong' ? ply : null}
          label="Papan perbaikan"
          onMove={(move) => {
            const right = move.from === ply.from && move.to === ply.to && move.promotion === ply.promotion;
            play(right ? 'move' : 'wrong');
            if (phase === 'wrong') {
              if (right) next();
              return;
            }
            recordRepair(key, right);
            setSlip(move.san);
            setPhase(right ? 'right' : 'wrong');
          }}
        />
      </div>
      <div className="blitz-side">
        <h1>Perbaikan</h1>
        <p>
          <strong>{findCourse(line.id.split('/')[0])?.name}</strong>
          <br />
          {line.name}, langkah {ply.number}
        </p>
        <p className={`status${phase === 'wrong' ? ' status-bad' : ''}`} role="status">
          {phase === 'ask' && 'Dulu kamu salah di sini. Apa langkahnya?'}
          {phase === 'wrong' && `${slip} belum tepat. Yang benar ${ply.san}. Mainkan untuk melanjutkan.`}
          {phase === 'right' && (left ? `Tepat. ${left} kali lagi dan langkah ini beres.` : 'Tepat, dan langkah ini beres.')}
        </p>
        {phase !== 'ask' && ply.comment && <p>{ply.comment}</p>}
        {phase === 'right' && ply.comment && (
          <button type="button" className="button" ref={focusQuietly} onClick={next}>
            Lanjut
          </button>
        )}
        <p>
          {queue.length} langkah tersisa{fixed ? `, ${fixed} beres` : ''}. Setiap langkah harus benar {REPAIR_ROUNDS} kali
          berturut-turut.
        </p>
      </div>
    </div>
  );
}
