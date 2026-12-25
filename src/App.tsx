import { lazy, Suspense, useEffect } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { dueLines } from './domain/library';
import { dayKey, streak } from './domain/schedule';
import { useApp } from './domain/store';
import { Blitz } from './pages/Blitz';
import { CupPage } from './pages/Cup';
import { Home } from './pages/Home';
import { OpeningPage } from './pages/OpeningPage';
import { PlayPage } from './pages/PlayPage';
import { PracticePage } from './pages/Practice';
import { ProgressPage } from './pages/ProgressPage';
import { RepairPage } from './pages/Repair';
import { ReviewPage } from './pages/ReviewPage';
import { Simul } from './pages/Simul';
import { TrainPage } from './pages/TrainPage';
import { EditorPage, WorkshopPage } from './pages/Workshop';
import { Catalog } from './components/Catalog';

// Kumpulan soalnya besar, jadi baru dimuat saat halamannya dibuka.
const Missteps = lazy(() => import('./pages/Missteps').then((module) => ({ default: module.Missteps })));

const DissectPage = lazy(() => import('./pages/Dissect').then((module) => ({ default: module.DissectPage })));
const DissectGamePage = lazy(() => import('./pages/DissectGame').then((module) => ({ default: module.DissectGamePage })));

const CoordsPage = lazy(() => import('./pages/Coords').then((module) => ({ default: module.CoordsPage })));
const DailyPage = lazy(() => import('./pages/Daily').then((module) => ({ default: module.DailyPage })));
const NotationPage = lazy(() => import('./pages/Notation').then((module) => ({ default: module.NotationPage })));
const BlindPage = lazy(() => import('./pages/Blind').then((module) => ({ default: module.BlindPage })));
const EndgamesPage = lazy(() => import('./pages/Endgames').then((module) => ({ default: module.EndgamesPage })));
const EndgameLessonPage = lazy(() =>
  import('./pages/EndgameLesson').then((module) => ({ default: module.EndgameLessonPage })),
);
const JudgePage = lazy(() => import('./pages/Judge').then((module) => ({ default: module.JudgePage })));

const TITLES: Array<[RegExp, string]> = [
  [/^\/pembukaan$/, 'Pembukaan'],
  [/^\/ulasan/, 'Ulasan'],
  [/^\/latihan$/, 'Latihan'],
  [/^\/blitz/, 'Blitz'],
  [/^\/simultan/, 'Simultan'],
  [/^\/salah-langkah/, 'Salah Langkah'],
  [/^\/perbaikan/, 'Perbaikan'],
  [/^\/turnamen/, 'Turnamen'],
  [/^\/bedah$/, 'Bedah partai'],
  [/^\/koordinat\/harian/, 'Koordinat hari ini'],
  [/^\/koordinat/, 'Koordinat papan'],
  [/^\/notasi/, 'Notasi catur'],
  [/^\/buta/, 'Catur buta'],
  [/^\/endgame$/, 'Endgame'],
  [/^\/endgame\/tebak$/, 'Menang atau remis'],
  [/^\/bengkel/, 'Bengkel'],
  [/^\/progres/, 'Progres'],
  [/^\/main/, 'Lawan komputer'],
];

export function App() {
  const { pathname } = useLocation();
  const state = useApp((current) => current);
  const due = dueLines(state).length;
  const days = streak(state.days, dayKey(new Date()));

  useEffect(() => {
    window.scrollTo(0, 0);
    const title = TITLES.find(([pattern]) => pattern.test(pathname))?.[1];
    if (title) document.title = `${title} | ChessCraft`;
    else if (pathname === '/') document.title = 'ChessCraft. Master Every Move';
  }, [pathname]);

  return (
    <>
      <a className="skip" href="#isi">
        Langsung ke isi
      </a>
      <header className="top">
        <Link to="/" className="brand" aria-label="ChessCraft, beranda">
          <Mark />
          <span>ChessCraft</span>
        </Link>
        <nav aria-label="Utama">
          <NavLink to="/pembukaan">Pembukaan</NavLink>
          <NavLink to="/ulasan">
            Ulasan
            {due > 0 && <span className="count" aria-label={`${due} jatuh tempo`}>{due}</span>}
          </NavLink>
          <NavLink to="/latihan">Latihan</NavLink>
          <NavLink to="/bengkel">Bengkel</NavLink>
          <NavLink to="/progres">Progres</NavLink>
        </nav>
        <Link to="/progres" className="streak">
          {days > 0 ? `${days} hari beruntun` : 'Mulai hari ini'}
        </Link>
      </header>
      <main id="isi" tabIndex={-1}>
        <Suspense fallback={<p className="page">Memuat.</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/pembukaan" element={<Catalog heading="h1" />} />
            <Route path="/pembukaan/:slug" element={<OpeningPage />} />
            <Route path="/latihan/:slug/:line" element={<TrainPage />} />
            <Route path="/ulasan" element={<ReviewPage />} />
            <Route path="/latihan" element={<PracticePage />} />
            <Route path="/perbaikan" element={<RepairPage />} />
            <Route path="/blitz" element={<Blitz />} />
            <Route path="/simultan" element={<Simul />} />
            <Route path="/salah-langkah" element={<Missteps />} />
            <Route path="/turnamen" element={<CupPage />} />
            <Route path="/bedah" element={<DissectPage />} />
            <Route path="/bedah/:id" element={<DissectGamePage />} />
            <Route path="/koordinat" element={<CoordsPage />} />
            <Route path="/koordinat/harian" element={<DailyPage />} />
            <Route path="/notasi" element={<NotationPage />} />
            <Route path="/buta" element={<BlindPage />} />
            <Route path="/endgame" element={<EndgamesPage />} />
            <Route path="/endgame/tebak" element={<JudgePage />} />
            <Route path="/endgame/:slug" element={<EndgameLessonPage />} />
            <Route path="/main" element={<PlayPage />} />
            <Route path="/bengkel" element={<WorkshopPage />} />
            <Route path="/bengkel/:slug" element={<EditorPage />} />
            <Route path="/progres" element={<ProgressPage />} />
            <Route path="*" element={<Missing />} />
          </Routes>
        </Suspense>
      </main>
      <footer className="bottom">
        <p>ChessCraft. Master Every Move.</p>
        <p>Progresmu tersimpan di peramban ini. Simpan cadangannya lewat halaman Progres.</p>
      </footer>
    </>
  );
}

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 32 46" aria-hidden="true">
      <rect x="1" y="1" width="13" height="13" fill="#fff" />
      <rect x="1" y="16" width="13" height="13" fill="var(--yellow)" />
      <rect x="1" y="31" width="13" height="13" fill="var(--pink)" />
      <rect x="16" y="31" width="13" height="13" fill="var(--ink)" />
    </svg>
  );
}

export function Missing({ text = 'Halaman ini tidak ada.' }: { text?: string }) {
  return (
    <div className="empty page">
      <h1>{text}</h1>
      <Link className="button" to="/pembukaan">
        Lihat semua pembukaan
      </Link>
    </div>
  );
}
