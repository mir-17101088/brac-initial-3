// A small map picture inside a page, drawn once by the shared engine.
import { useEffect, useRef } from 'react';
import { useResolvedTheme } from '../../lib/prefs/index.ts';
import { useAtlas } from './AtlasProvider.tsx';
import type { View } from './types.ts';

export interface StillMapProps {
  /** Keep this object stable (useMemo or a constant). */
  view: View;
  className?: string | undefined;
}

export function StillMap({ view, className }: StillMapProps) {
  const { engine, lit, have, drawn } = useAtlas();
  const theme = useResolvedTheme();
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (engine && canvas.current) engine.still(canvas.current, view);
  }, [engine, lit, have, drawn, theme, view]);
  // data-still: a picture, so a sideways flick over it belongs to the page (lib/use-swipe.ts).
  return <canvas ref={canvas} className={className} aria-hidden="true" data-still="" />;
}
