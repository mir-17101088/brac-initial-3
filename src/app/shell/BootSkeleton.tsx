// While the session loads, the picture in index.html (#boot) stays on screen. The first real
// screen takes it away.
import { useLayoutEffect } from 'react';

export function BootSkeleton() {
  return (
    <p className="vh" role="status">
      লোড হচ্ছে
    </p>
  );
}

/** Call in every screen that can be the first one. */
export function useBootDone(): void {
  useLayoutEffect(() => document.getElementById('boot')?.remove(), []);
}
