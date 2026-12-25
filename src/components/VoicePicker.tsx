import { useEffect, useRef, useState } from 'react';
import { aloud, CALL_NAMES } from '../domain/spoken';
import { setVoice, useApp } from '../domain/store';
import { say, type Tempo, type VoiceMode } from '../domain/voice';

const MODES: Array<{ id: VoiceMode; name: string; text: string }> = [
  { id: 'off', name: 'Tanpa suara', text: '' },
  { id: 'read', name: 'Dibacakan', text: 'Langkah, soal, dan jawabannya disebut. Kamu yang menekan lanjut.' },
  {
    id: 'auto',
    name: 'Jalan sendiri',
    text: 'Tidak perlu melihat layar. Setelah soal ada waktu untuk menjawab dalam hati, lalu jawabannya disebut. Kalau sempat, kamu tetap bisa menjawab di layar.',
  },
];
const TEMPO_NAMES: Record<Tempo, string> = { slow: 'Santai', medium: 'Sedang', fast: 'Cepat' };

export const NO_VOICE =
  'Peramban ini tidak punya suara bahasa Indonesia. Coba Chrome atau Edge, atau pasang suara Indonesia di pengaturan bahasa perangkatmu.';
export const SILENT = 'Suaranya tidak keluar di sini. Periksa volume, atau buka ChessCraft di Chrome atau Edge.';

/** Ejaan huruf petak dan satu contoh suara, supaya bisa diperiksa sebelum berlatih. */
export function VoiceCheck({ speaker, sample }: { speaker: SpeechSynthesisVoice | null | undefined; sample: string }) {
  const callNames = useApp((state) => state.settings.callNames);
  const [failed, setFailed] = useState(false);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const listen = async () => {
    if (!speaker) return;
    running.current?.abort();
    const run = (running.current = new AbortController());
    setFailed(false);
    if ((await say([aloud(sample, callNames)], speaker, run.signal)) === 'failed') setFailed(true);
  };

  return (
    <>
      <label className="check">
        <input type="checkbox" checked={callNames} onChange={(event) => setVoice({ callNames: event.target.checked })} />
        <span>
          Eja huruf petaknya
          <small>{Object.values(CALL_NAMES).join(', ')}. Berguna kalau B, D, E, dan G sering tertukar di telinga.</small>
        </span>
      </label>
      <button type="button" className="button quiet" onClick={() => void listen()}>
        Dengar contoh
      </button>
      {failed && <p className="status status-bad">{SILENT}</p>}
    </>
  );
}

/** Saran setelah dua huruf yang mirip bunyinya tertukar. */
export function SpellTip() {
  return (
    <p>
      B, D, E, dan G memang mirip di telinga.{' '}
      <button type="button" className="link-button" onClick={() => setVoice({ callNames: true })}>
        Eja hurufnya mulai sekarang
      </button>
    </p>
  );
}

export function VoicePicker({ speaker }: { speaker: SpeechSynthesisVoice | null | undefined }) {
  const { voice, tempo } = useApp((state) => state.settings);
  return (
    <div className="voice">
      <div className="segmented" role="group" aria-label="Suara">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={voice === item.id}
            disabled={speaker === null && item.id !== 'off'}
            onClick={() => setVoice({ voice: item.id })}
          >
            {item.name}
          </button>
        ))}
      </div>
      {speaker === null ? (
        <p>{NO_VOICE}</p>
      ) : (
        voice !== 'off' && (
          <>
            <p>{MODES.find((item) => item.id === voice)!.text}</p>
            {voice === 'auto' && (
              <div className="segmented" role="group" aria-label="Tempo">
                {(Object.keys(TEMPO_NAMES) as Tempo[]).map((id) => (
                  <button key={id} type="button" aria-pressed={tempo === id} onClick={() => setVoice({ tempo: id })}>
                    {TEMPO_NAMES[id]}
                  </button>
                ))}
              </div>
            )}
            <VoiceCheck speaker={speaker} sample="Hitam, gajah ke b4." />
          </>
        )
      )}
    </div>
  );
}
