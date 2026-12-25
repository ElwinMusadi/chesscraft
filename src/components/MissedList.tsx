import { ANCHORS } from '../data/anchors';
import { colorReason } from '../domain/coords';

/** Yang meleset dalam satu sesi, masing-masing dengan jangkar ingatannya. */
export function MissedList({ items, color = false }: { items: readonly string[]; color?: boolean }) {
  if (!items.length) return null;
  return (
    <ul className="missed-list">
      {items.slice(0, 6).map((item) => (
        <li key={item}>
          <strong>{item}</strong> {color ? colorReason(item) : ANCHORS[item]}
        </li>
      ))}
    </ul>
  );
}
