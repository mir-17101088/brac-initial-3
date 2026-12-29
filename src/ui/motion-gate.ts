/** The person asked for less movement: set pieces go straight to their end. */
export const calm = (): boolean =>
  document.documentElement.classList.contains('rm') ||
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
