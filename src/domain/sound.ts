import { getState } from './store';

let context: AudioContext | null = null;

function knock(frequency: number, length: number, volume: number, delay = 0) {
  if (!context) return;
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.55, start + length);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + length);
}

/** Ketukan kayu yang disintesis, jadi tidak ada berkas suara yang perlu diunduh. */
export function play(kind: 'move' | 'wrong' | 'done'): void {
  if (!getState().settings.sound) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    if (kind === 'move') knock(330, 0.07, 0.22);
    if (kind === 'wrong') knock(140, 0.16, 0.25);
    if (kind === 'done') [392, 523, 659].forEach((note, index) => knock(note, 0.18, 0.16, index * 0.09));
  } catch {
    context = null;
  }
}
