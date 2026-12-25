import { ANCHORS } from '../data/anchors';
import { topicById, type NotationItem } from '../domain/notation';
import { correctionWords, lower, soundsAlike, type Tried } from '../domain/spoken';
import { useApp } from '../domain/store';
import { SpellTip } from './VoicePicker';

/** Salah dengar: yang dimainkan, yang diminta, lalu satu petunjuk menurut penyebabnya. */
export function Correction({ item, tried }: { item: Omit<NotationItem, 'promotion'>; tried: Tried }) {
  const { callNames, sayOrigin } = useApp((state) => state.settings);
  const [said, asked] = correctionWords(item, tried, sayOrigin);
  const misheard = !callNames && (soundsAlike(item.to, tried.to) || (sayOrigin && soundsAlike(item.from, tried.from)));
  /** Rokade dan huruf pembeda keliru karena aturannya, sisanya karena petaknya. */
  const ruled = item.topic === 'rokade' || (item.topic === 'pembeda' && tried.to === item.to);
  return (
    <>
      <p className="status status-bad">Itu {lower(said)}</p>
      <p>
        Yang diminta {lower(asked)} Ditulis {item.san}.
      </p>
      {misheard ? <SpellTip /> : ruled ? <p>{topicById(item.topic).rule}</p> : tried.to !== item.to && <p>{ANCHORS[item.to]}</p>}
    </>
  );
}
