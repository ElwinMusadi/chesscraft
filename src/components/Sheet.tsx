import type { ReactNode } from 'react';
import type { LineProgress } from '../domain/schedule';
import type { Ply, Sheet, Side } from '../domain/types';

export const SHEET_NAMES: Record<Sheet, string> = {
  white: 'Lembar putih',
  yellow: 'Lembar kuning',
  pink: 'Lembar merah muda',
  review: 'Ulasan',
};

export const SHEET_SHORT: Record<Sheet, string> = {
  white: 'Putih',
  yellow: 'Kuning',
  pink: 'Merah muda',
  review: 'Ulasan',
};

export const SIDE_NAMES: Record<Side, string> = { w: 'Putih', b: 'Hitam' };

interface ScoresheetProps {
  sheet: Sheet;
  opening: string;
  variation: string;
  side: Side;
  plies: Ply[];
  /** Jumlah langkah yang sudah ditulis. */
  written: number;
  viewing?: number;
  missed?: number[];
  onSelect?: (ply: number) => void;
  children?: ReactNode;
  /** Ganti kepala lembar, misalnya dengan nama kedua pemain. */
  head?: Array<[label: string, value: string]>;
  label?: string;
}

/** Lembar notasi: kotaknya tercetak, langkahnya ditulis tangan seiring permainan. */
export function Scoresheet({
  sheet,
  opening,
  variation,
  side,
  plies,
  written,
  viewing,
  missed = [],
  onSelect,
  children,
  head,
  label,
}: ScoresheetProps) {
  const rows = Math.max(Math.ceil(plies.length / 2), 6);
  const cell = (index: number) => {
    const ply = plies[index];
    if (!ply || index >= written) return <td key={index} className={index === written && ply ? 'next' : undefined} />;
    const classes = ['written', missed.includes(index) ? 'missed' : '', viewing === index + 1 ? 'viewing' : ''];
    return (
      <td key={index} className={classes.join(' ').trim()}>
        {onSelect ? (
          <button type="button" onClick={() => onSelect(index + 1)} aria-label={`Lihat posisi setelah ${ply.san}`}>
            {ply.san}
          </button>
        ) : (
          <span>{ply.san}</span>
        )}
      </td>
    );
  };
  return (
    <div className={`stack stack-${sheet}`}>
      <section className={`sheet sheet-${sheet}`} aria-label={label ?? `${SHEET_NAMES[sheet]}, ${variation}`}>
        <dl className="sheet-head">
          {head ? (
            head.map(([name, value]) => (
              <div key={name} className="wide">
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))
          ) : (
            <>
              <div className="wide">
                <dt>Pembukaan</dt>
                <dd>{opening}</dd>
              </div>
              <div className="wide">
                <dt>Varian</dt>
                <dd>{variation}</dd>
              </div>
              <div>
                <dt>Kamu</dt>
                <dd>{SIDE_NAMES[side]}</dd>
              </div>
              <div>
                <dt>Lembar</dt>
                <dd>{SHEET_SHORT[sheet]}</dd>
              </div>
            </>
          )}
        </dl>
        <table>
          <thead>
            <tr>
              <th scope="col">No.</th>
              <th scope="col">Putih</th>
              <th scope="col">Hitam</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, row) => (
              <tr key={row}>
                <th scope="row">{row + 1}</th>
                {cell(row * 2)}
                {cell(row * 2 + 1)}
              </tr>
            ))}
          </tbody>
        </table>
        {children}
      </section>
    </div>
  );
}

/** Tiga lembar kecil: yang sudah selesai berwarna penuh. */
export function Copies({ progress, due = false }: { progress?: LineProgress; due?: boolean }) {
  const copies = progress?.copies ?? 0;
  const text = due
    ? 'Dikuasai, perlu diulas hari ini'
    : ['Belum dimulai', 'Lembar putih selesai', 'Lembar putih dan kuning selesai', 'Ketiga lembar selesai'][copies];
  return (
    <span className={`copies${due ? ' due' : ''}`} role="img" aria-label={text} title={text}>
      {(['white', 'yellow', 'pink'] as const).map((name, index) => (
        <i key={name} className={`copy copy-${name}${index < copies ? ' done' : ''}`} />
      ))}
    </span>
  );
}
