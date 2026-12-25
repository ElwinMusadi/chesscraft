import { FILES, RANKS } from '../domain/coords';

interface SquarePadProps {
  /** Baris huruf dan baris angka bisa dimatikan sendiri-sendiri. */
  files?: boolean;
  ranks?: boolean;
  /** Huruf yang sudah dipilih, menunggu angkanya. */
  typed: string;
  /** Angka baru bisa ditekan setelah hurufnya dipilih. */
  locked: boolean;
  onPress: (char: string) => void;
}

/** Papan ketik untuk menyebut petak: huruf dulu, lalu angka. */
export function SquarePad({ files = true, ranks = true, typed, locked, onPress }: SquarePadProps) {
  return (
    <div className="pad" role="group" aria-label="Jawaban">
      {files && (
        <div className="pad-row">
          {[...FILES].map((char) => (
            <button key={char} type="button" aria-pressed={typed === char} onClick={() => onPress(char)}>
              {char}
            </button>
          ))}
        </div>
      )}
      {ranks && (
        <div className="pad-row">
          {[...RANKS].map((char) => (
            <button key={char} type="button" disabled={locked} onClick={() => onPress(char)}>
              {char}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
