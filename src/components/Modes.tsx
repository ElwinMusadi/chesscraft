import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TASK_COUNT } from '../data/endgames';
import { knownCount, SQUARES } from '../domain/coords';
import { cupScore, formatScore, ROUNDS } from '../domain/cup';
import { dueLines } from '../domain/library';
import { BLIND_SHEETS, JUMPS, moveNumber, type BlindRecord, type BlindSheet } from '../domain/blind';
import { NOTATION_KNOWN, notationKey, TOPICS } from '../domain/notation';
import { useApp } from '../domain/store';
import { Piece } from './Piece';

interface Mode {
  to: string;
  name: string;
  text: string;
  status: string;
  action: string;
  specimen: ReactNode;
  urgent?: boolean;
}

/** Yang disebut lembar tersulit yang pernah diikuti. */
function blindStatus({ jump, reach }: BlindRecord): string {
  const names: Record<BlindSheet, string> = { white: 'putih', yellow: 'kuning', pink: 'merah muda' };
  const sheet = [...BLIND_SHEETS].reverse().find((name) => reach[name] > 0);
  if (sheet) return `Sampai langkah ${moveNumber(reach[sheet])} di lembar ${names[sheet]}`;
  return jump ? `Satu bidak: ${jump} dari ${JUMPS} benar` : 'Belum pernah dicoba';
}

/** Daftar latihan. Contoh di kiri diambil dari benda yang benar-benar muncul di tiap latihan. */
export function Modes() {
  const state = useApp((current) => current);
  const due = dueLines(state).length;
  const repairs = Object.keys(state.repairs).length;
  const running = state.cup.some((round) => round.result === null);
  const played = state.cup.filter((round) => round.result !== null).length;

  const known = knownCount(state.squares, 'find', 'w', SQUARES);
  const rules = TOPICS.filter((topic) => (state.notation[notationKey('write', topic.id)] ?? 0) >= NOTATION_KNOWN).length;

  const basics: Mode[] = [
    {
      to: '/koordinat',
      name: 'Koordinat papan',
      text: 'Hafalkan nama setiap petak, wilayah demi wilayah, dari sisi Putih dan Hitam.',
      status: known ? `${known} dari 64 petak hafal` : 'Belum ada petak yang hafal',
      action: 'Latih',
      specimen: (
        <span className="spec-squares">
          {['d5', 'e5', 'd4', 'e4'].map((square) => (
            <i key={square}>{square === 'e4' ? square : ''}</i>
          ))}
        </span>
      ),
    },
    {
      to: '/notasi',
      name: 'Notasi catur',
      text: 'Baca atau dengar langkahnya lalu mainkan, tulis notasinya, atau ikuti dikte satu varian utuh.',
      status: rules ? `${rules} dari ${TOPICS.length} aturan dikuasai` : 'Belum ada aturan yang dikuasai',
      action: 'Latih',
      specimen: <span className="spec-slip">Nf3</span>,
    },
    {
      to: '/buta',
      name: 'Catur buta',
      text: 'Ikuti langkah tanpa melihat bidaknya, lalu sebut di mana mereka sekarang.',
      status: blindStatus(state.blind),
      action: 'Latih',
      specimen: (
        <span className="spec-blind">
          <Piece kind="n" color="w" />
        </span>
      ),
    },
  ];

  const openings: Mode[] = [
    {
      to: '/ulasan',
      name: 'Ulasan',
      text: 'Tulis ulang varian yang jatuh tempo, utuh dan dari ingatan.',
      status: due ? `${due} varian menunggu hari ini` : 'Tidak ada yang jatuh tempo',
      action: 'Ulas',
      urgent: due > 0,
      specimen: (
        <span className="spec-sheets">
          <i />
          <i />
          <i />
        </span>
      ),
    },
    {
      to: '/perbaikan',
      name: 'Perbaikan',
      text: 'Langkah yang pernah salah kembali satu per satu sampai dua kali benar berturut-turut.',
      status: repairs ? `${repairs} langkah perlu diperbaiki` : 'Catatanmu bersih',
      action: 'Perbaiki',
      urgent: repairs > 0,
      specimen: <span className="spec-cell">Bc4</span>,
    },
    {
      to: '/blitz',
      name: 'Blitz',
      text: 'Posisi acak dalam 60 detik. Yang diuji hanya langkah berikutnya.',
      status: state.blitzBest ? `Rekor ${state.blitzBest} langkah` : 'Belum ada rekor',
      action: 'Mainkan',
      specimen: <span className="spec-clock">1:00</span>,
    },
    {
      to: '/simultan',
      name: 'Simultan',
      text: 'Layani sampai delapan papan bergiliran. Satu langkah salah menjatuhkan papan itu.',
      status: state.simulBest ? `Rekor ${state.simulBest} papan` : 'Belum ada rekor',
      action: 'Mainkan',
      specimen: (
        <span className="spec-boards">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <i key={index} />
          ))}
        </span>
      ),
    },
    {
      to: '/salah-langkah',
      name: 'Salah Langkah',
      text: 'Lawan keluar dari teori dengan langkah yang tampak wajar. Cari hukumannya.',
      status: state.solved.length ? `${state.solved.length} soal terpecahkan` : 'Belum ada soal terpecahkan',
      action: 'Cari',
      specimen: <span className="spec-slip">Bg4?</span>,
    },
    {
      to: '/turnamen',
      name: 'Turnamen',
      text: 'Lima babak dari pembukaanmu melawan komputer yang makin kuat, dinilai setelah 20 langkah.',
      status: running
        ? `Skor sementara ${formatScore(cupScore(state.cup))} dari ${played}`
        : state.cupBest
          ? `Skor terbaik ${formatScore(state.cupBest)} dari ${ROUNDS}`
          : 'Belum pernah ikut',
      action: running ? 'Lanjutkan' : 'Daftar',
      specimen: (
        <span className="spec-score">
          <i>1</i>
          <i>½</i>
          <i>0</i>
        </span>
      ),
    },
    {
      to: '/bedah',
      name: 'Bedah partai',
      text: 'Impor PGN partaimu dan lihat siapa yang keluar dari teori lebih dulu, dan di mana.',
      status: state.games.length ? `${state.games.length} partai tersimpan` : 'Belum ada partai',
      action: 'Bedah',
      specimen: (
        <span className="spec-game">
          <i>e4</i>
          <i>e5</i>
          <i>Nf3</i>
          <i>Nc6</i>
          <i className="out">a3</i>
          <i />
        </span>
      ),
    },
  ];

  const endgames: Mode[] = [
    {
      to: '/endgame',
      name: 'Endgame',
      text: 'Dari mat dasar sampai Lucena dan Philidor, melawan lawan yang bertahan sempurna.',
      status: state.endgames.length ? `${state.endgames.length} dari ${TASK_COUNT} soal selesai` : 'Belum ada soal selesai',
      action: 'Latih',
      specimen: (
        <span className="spec-ending">
          <i>
            <Piece kind="k" color="b" />
          </i>
          <i />
          <i>
            <Piece kind="k" color="w" />
          </i>
        </span>
      ),
    },
  ];

  return (
    <>
      <ModeGroup id="papan" title="Papan dan notasi" modes={basics} />
      <ModeGroup id="pembukaan" title="Pembukaan" modes={openings} />
      <ModeGroup id="endgame" title="Endgame" modes={endgames} />
    </>
  );
}

function ModeGroup({ id, title, modes }: { id: string; title: string; modes: Mode[] }) {
  return (
    <section aria-labelledby={`latihan-${id}`}>
      <h2 id={`latihan-${id}`}>{title}</h2>
      <ul className="modes">
        {modes.map((mode) => (
          <li key={mode.to}>
            <div className="specimen" aria-hidden="true">
              {mode.specimen}
            </div>
            <div>
              <h3>{mode.name}</h3>
              <p>{mode.text}</p>
              <p className={mode.urgent ? 'mode-status urgent' : 'mode-status'}>{mode.status}</p>
            </div>
            <Link className={mode.urgent ? 'button' : 'button quiet'} to={mode.to} aria-label={`${mode.action}: ${mode.name}`}>
              {mode.action}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
