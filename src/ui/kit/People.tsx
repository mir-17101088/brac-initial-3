// "One in seven" as people: a drawn row in which some are lit, like the lights on the map. It is
// always a picture of a sentence beside it, so screen readers skip it.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '../cx.ts';
import styles from './People.module.css';

/** One place in the row, and the height all of them share; everyone stands on the lower edge. */
const WIDE = 44;
const HIGH = 100;

const MAN = (
  <>
    <circle cx="22" cy="13" r="9" />
    <path d="M22 24c-9 0-13 5-13 13v25c0 2.500 1.500 4 3.500 4H14v31c0 2 1.200 3 3 3h10c1.800 0 3-1 3-3V66h1.500c2 0 3.500-1.500 3.500-4V37c0-8-4-13-13-13z" />
  </>
);
const WOMAN = (
  <>
    <circle cx="22" cy="19" r="8.500" />
    <circle cx="31" cy="22" r="4" />
    <path d="M22 30c-7.500 0-11 4-12 11L5 95c-.3 3.500 1.500 5 4.500 5h25c3 0 4.800-1.500 4.500-5L34 41c-1-7-4.500-11-12-11z" />
    <path className={styles.cut} d="M12 38c3 13 11 21 24 25" />
  </>
);
const VEILED = (
  <>
    <path d="M22 8c-8 0-12 6-12 13 0 6-1.500 11-3 16L4.500 95c-.3 3.500 1.500 5 4.500 5h26c3 0 4.800-1.500 4.500-5L37 37c-1.500-5-3-10-3-16 0-7-4-13-12-13z" />
    <ellipse className={styles.face} cx="22" cy="21" rx="5.500" ry="7" />
    <path className={styles.cut} d="M8 40c9 6 19 6 28 0" />
  </>
);
const CHILD = (
  <>
    <circle cx="22" cy="54" r="8" />
    <path d="M22 64c-6.500 0-10 4-10.500 10L10 95c-.2 3.500 1.200 5 4 5h16c2.800 0 4.200-1.500 4-5l-1.500-21c-.5-6-4-10-10.500-10z" />
  </>
);
const ELDER = (
  <>
    <circle cx="19" cy="23" r="8.500" />
    <path d="M19 33c-8.500 0-12.500 5-12.500 12v19c0 2.500 1.500 4 3.500 4h1.500v29c0 2 1.200 3 3 3h9c1.800 0 3-1 3-3V68H28c2 0 3.500-1.500 3.500-4V45c0-7-4-12-12.500-12z" />
    <path className={styles.line} d="M34.500 62c0-4 5-4 5 0v36" />
  </>
);
const BABY = (
  <>
    <circle cx="22" cy="50" r="10" />
    <path d="M22 58c-10 0-15 7-15 17 0 13 6 25 15 25s15-12 15-25c0-10-5-17-15-17z" />
    <path className={styles.cut} d="M9 70c10 1 19 7 24 17" />
  </>
);
const CROWD: readonly ReactNode[] = [MAN, WOMAN, CHILD, ELDER, VEILED, MAN, WOMAN, CHILD];

let made = 0;

export interface PeopleProps {
  /** How many stand in the row, and how many of them are lit. */
  of: number;
  lit: number;
  babies?: boolean;
}

export function People({ of, lit, babies = false }: PeopleProps) {
  const row = useRef<SVGSVGElement>(null);
  const [glow] = useState(() => `people-${++made}`);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !row.current) return;
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setSeen(true), {
      threshold: 0.7,
    });
    io.observe(row.current);
    return () => io.disconnect();
  }, [seen]);
  // The few that differ stand a little right of the middle.
  const few = Math.min(lit, of - lit);
  const from = Math.round((of - few) * 0.6);
  const isLit = (i: number) => (i >= from && i < from + few) === (few === lit);

  return (
    <svg
      ref={row}
      viewBox={`0 0 ${of * WIDE} ${HIGH}`}
      className={cx(styles.people, seen && styles.seen)}
      aria-hidden="true"
      focusable="false"
      fill="currentColor"
    >
      <radialGradient id={glow}>
        <stop offset="0" stopColor="var(--map-light)" stopOpacity="0.5" />
        <stop offset="1" stopColor="var(--map-light)" stopOpacity="0" />
      </radialGradient>
      {Array.from({ length: of }, (_, i) => {
        const one = babies ? BABY : CROWD[i % CROWD.length];
        return (
          <g key={i} transform={`translate(${i * WIDE} 0)`}>
            <g className={styles.dim}>{one}</g>
            {isLit(i) ? (
              <g className={styles.on} style={{ transitionDelay: `${200 + i * 90}ms` }}>
                {few === lit ? (
                  <ellipse cx={WIDE / 2} cy="56" rx="44" ry="60" fill={`url(#${glow})`} />
                ) : null}
                {one}
              </g>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
