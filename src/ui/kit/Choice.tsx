import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx } from '../cx.ts';
import styles from './Choice.module.css';
import { Icon, type IconName } from './Icon.tsx';

export interface Option<T extends string> {
  id: T;
  label: ReactNode;
  icon?: IconName;
}
interface ChoiceProps<T extends string> {
  /** Names the group for screen readers. */
  label: string;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (id: T) => void;
}

/** A switch with two to four equal parts. */
export function Segments<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  return (
    <div className={styles.segments} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
        >
          {o.icon ? <Icon name={o.icon} size={20} /> : null}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** One choice out of a row; `rail` scrolls sideways instead of wrapping. */
export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
  rail = false,
}: ChoiceProps<T> & { rail?: boolean }) {
  // The chosen chip may lie beyond the end of its rail: bring it to the middle.
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = row.current;
    const chip = box?.querySelector('[aria-pressed="true"]');
    if (!rail || !box || !chip) return;
    const [c, r] = [chip.getBoundingClientRect(), box.getBoundingClientRect()];
    if (c.left < r.left || c.right > r.right)
      box.scrollLeft += c.left + c.width / 2 - r.left - r.width / 2;
  }, [rail, value]);
  return (
    <div
      ref={row}
      className={cx(styles.chips, rail && styles.rail)}
      role="group"
      aria-label={label}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
