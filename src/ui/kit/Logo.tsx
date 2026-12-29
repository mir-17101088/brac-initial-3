import { LOGO_PATH, LOGO_VIEWBOX } from '../Logo/logoPath.ts';

/** BRAC's mark and name as one path, coloured by the theme (--logo). Always inside a named link. */
export function Logo({ width = 72 }: { width?: number }) {
  return (
    <svg
      width={width}
      height={Math.round(width / 3.01)}
      viewBox={LOGO_VIEWBOX}
      fill="var(--logo)"
      aria-hidden="true"
      focusable="false"
    >
      <path d={LOGO_PATH} />
    </svg>
  );
}
