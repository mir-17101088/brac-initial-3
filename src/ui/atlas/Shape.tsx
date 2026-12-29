export interface ShapeProps {
  /** AtlasDistrict.mark: the outline in a 64 by 64 box. */
  mark: string;
  size: number;
  /** Amber: yours, visited or selected. */
  on?: boolean;
  className?: string | undefined;
}

/** A district's outline as a small icon. */
export function Shape({ mark, size, on = false, className }: ShapeProps) {
  const line = (1.4 * 64) / size;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-line} ${-line} ${64 + 2 * line} ${64 + 2 * line}`}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={mark}
        fill={on ? 'var(--sel)' : 'var(--tint)'}
        fillOpacity={on ? 0.28 : 1}
        stroke={on ? 'var(--sel)' : 'var(--edge)'}
        strokeWidth={line}
        strokeLinejoin="round"
      />
    </svg>
  );
}
