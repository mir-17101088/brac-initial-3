// A district as a picture: its photo inside its own outline, or, where there is no photo yet, the
// outline with its BRAC lights.
import { useMemo, useState } from 'react';
import { useAtlas } from './AtlasProvider.tsx';

export interface DistrictPictureProps {
  id: string;
  /** Photo path without size or extension, as in Photo.src. */
  photo?: string | undefined;
  /** Left out: as wide as the district's shape needs at this height. */
  width?: number;
  height: number;
  /** Amber outline: yours or selected. */
  mine?: boolean;
  /** Leave the lights out while outlines flick past. */
  plain?: boolean;
  className?: string | undefined;
}

let made = 0;

export function DistrictPicture({
  id,
  photo,
  width: fixed,
  height,
  mine = false,
  plain = false,
  className,
}: DistrictPictureProps) {
  const { engine, lit } = useAtlas();
  const [clip] = useState(() => `district-${++made}`);
  const shape = useMemo(() => {
    const d = engine?.model.district(id);
    if (!engine || !d) return null;
    const [x0, y0, x1, y1] = d.box;
    const width = fixed ?? Math.max(72, Math.round(((x1 - x0) / (y1 - y0)) * (height - 6) + 6));
    // The outline fills the picture; one CSS pixel is `px` map units.
    const px = Math.max((x1 - x0) / (width - 6), (y1 - y0) / (height - 6));
    const w = width * px;
    const h = height * px;
    return {
      path: engine.model.outline(id),
      width,
      px,
      box: [(x0 + x1 - w) / 2, (y0 + y1 - h) / 2, w, h] as const,
      d: d.box,
    };
  }, [engine, id, fixed, height]);
  const lights = useMemo(
    () =>
      lit && !photo && !plain ? (engine?.model.points ?? []).filter((p) => p.district === id) : [],
    [engine, lit, photo, plain, id],
  );
  if (!shape)
    return <svg width={fixed ?? height} height={height} className={className} aria-hidden="true" />;
  const { path, width, px, box, d } = shape;
  return (
    <svg
      width={width}
      height={height}
      viewBox={box.join(' ')}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} fill="var(--map-focus)" />
      {photo ? (
        <>
          <clipPath id={clip}>
            <path d={path} />
          </clipPath>
          <image
            href={`${photo}-600.webp`}
            x={d[0]}
            y={d[1]}
            width={d[2] - d[0]}
            height={d[3] - d[1]}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clip})`}
          />
        </>
      ) : null}
      {lights.map((p) => (
        <circle
          key={p.id}
          cx={p.x}
          cy={p.y}
          r={(lights.length > 90 ? 1.2 : 1.7) * px}
          fill="var(--map-light)"
        />
      ))}
      <path
        d={path}
        fill="none"
        stroke={mine ? 'var(--sel)' : 'var(--map-border-on)'}
        strokeWidth={(mine ? 2 : 1.25) * px}
        strokeLinejoin="round"
      />
    </svg>
  );
}
