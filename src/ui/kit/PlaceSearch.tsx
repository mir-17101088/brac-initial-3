// Type a name, get districts and offices. The page decides what a choice does: a link to a page
// (search) or a value (the route picker, the game).
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Shape } from '../atlas/Shape.tsx';
import { cx } from '../cx.ts';
import { Button } from './Button.tsx';
import { Icon, type IconName } from './Icon.tsx';
import styles from './PlaceSearch.module.css';

export interface PlaceRow {
  key: string;
  name: string;
  note?: string;
  /** District outline; without it the row gets an icon. */
  mark?: string;
  /** Default: the office icon. */
  icon?: IconName;
  /** An arrow at the end: the row opens something other than a place. */
  arrow?: boolean;
  to?: string;
}
export interface PlaceGroup {
  title?: string;
  rows: readonly PlaceRow[];
  /** One line under the title: how many there are, that the search is running or has failed. */
  note?: string;
  /** A button under it, to ask once more. */
  again?: () => void;
  /** The rows are for an earlier text, the next answer is on its way: paler. */
  old?: boolean;
  /** The rows only come near what was typed. */
  near?: boolean;
  /** Asked and nothing found: only worth a line beside other groups. */
  none?: boolean;
}
export interface PlaceSearchProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
  groups: readonly PlaceGroup[];
  onPick?: (row: PlaceRow) => void;
  /** Enter came before there was a row for this text. */
  onEnter?: () => void;
  /** Shown when nothing matches. */
  empty?: ReactNode;
  /** Put the cursor in the field on open. */
  focus?: boolean;
  /** Fewer, tighter rows, for inside a panel. */
  small?: boolean;
  /** Between the field and the rows. */
  children?: ReactNode;
}

export function PlaceSearch({
  label,
  value,
  onChange,
  groups,
  onPick,
  onEnter,
  empty,
  focus = false,
  small = false,
  children,
}: PlaceSearchProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) input.current?.focus({ preventScroll: true });
  }, [focus]);
  const some = groups.some((g) => g.rows.length);
  const shown = groups.filter((g) => g.rows.length || (g.note && (some || !g.none)));
  const notes = shown.flatMap((g) => (g.note ? [`${g.title ?? ''}: ${g.note}`] : []));
  const row = (r: PlaceRow) => (
    <>
      {r.mark ? (
        <Shape mark={r.mark} size={28} />
      ) : (
        <Icon name={r.icon ?? 'building'} className={styles.icon} />
      )}
      <span className={styles.name}>{r.name}</span>
      {r.note ? <span className={styles.note}>{r.note}</span> : null}
      {r.arrow ? <Icon name="right" size={20} className={styles.arrow} /> : null}
    </>
  );
  return (
    <div ref={list} className={small ? styles.small : undefined}>
      <label className={styles.field} htmlFor={id}>
        <Icon name="search" size={22} />
        <span className="vh">{label}</span>
        <input
          ref={input}
          id={id}
          type="text"
          inputMode="search"
          autoComplete="off"
          placeholder={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Enter takes the first match, as the phone keyboard's search key should. Only a row that
            // belongs to this text: never one left from an earlier text, or one that is only near.
            if (e.key !== 'Enter' || !value.trim()) return;
            const first = shown.find((g) => g.rows.length);
            if (first && !first.old && !first.near)
              list.current?.querySelector<HTMLElement>('li a, li button')?.click();
            else onEnter?.();
          }}
        />
        {value ? (
          <button
            type="button"
            aria-label="লেখা মুছুন"
            onClick={() => {
              onChange('');
              input.current?.focus();
            }}
          >
            <Icon name="close" size={20} />
          </button>
        ) : null}
      </label>
      {children}
      {/* Always there, so that a change is read out: how the search stands, or that nothing fits. */}
      <div role="status" className={shown.length ? 'vh' : styles.empty}>
        {shown.length ? notes.join(' ') : empty}
      </div>
      {shown.map((g) => (
        <section key={g.title ?? 'all'} className={styles.group}>
          {g.title ? <h2>{g.title}</h2> : null}
          {g.note ? (
            <p className={styles.hint} aria-hidden="true">
              {g.note}
            </p>
          ) : null}
          {g.again ? <Button onClick={g.again}>আবার চেষ্টা করুন</Button> : null}
          <ul className={cx(g.old && styles.old)} aria-busy={g.old ?? false}>
            {g.rows.map((r) => (
              <li key={r.key}>
                {r.to ? (
                  <Link className={styles.row} to={r.to}>
                    {row(r)}
                  </Link>
                ) : (
                  <button type="button" className={styles.row} onClick={() => onPick?.(r)}>
                    {row(r)}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
