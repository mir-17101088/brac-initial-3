import { useEffect, useRef, type ReactNode } from 'react';
import { setTitleSeen } from '../../lib/shell/index.ts';

/** The page's h1. While it is on screen the header leaves the title out. */
export function Title({
  children,
  className,
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  const el = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!el.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setTitleSeen(!!e?.isIntersecting), {
      rootMargin: '-56px 0px 0px 0px',
    });
    setTitleSeen(true);
    io.observe(el.current);
    return () => {
      io.disconnect();
      setTitleSeen(false);
    };
  }, []);
  return (
    <h1 ref={el} tabIndex={-1} className={className}>
      {children}
    </h1>
  );
}
