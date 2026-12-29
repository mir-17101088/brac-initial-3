// Demo builds (VITE_AUTH_ADAPTER=mock) open for a guest when VITE_GUEST=1, otherwise signed in as the
// sample member of staff. `?as=staff` signs that person in too (screenshots, scripts).
// With a real adapter the condition is a constant and this file leaves the build.
const KEY = 'bd.mock.session'; // the mock adapter's own key (src/auth/adapters/mock.ts)
const HOUR = 3_600_000;

export function openDemo(): void {
  if (import.meta.env.VITE_AUTH_ADAPTER !== 'mock') return;
  try {
    const asked = new URLSearchParams(window.location.search).get('as') === 'staff';
    if (import.meta.env.VITE_GUEST === '1' && !asked) return;
    if (!sessionStorage.getItem(KEY))
      sessionStorage.setItem(KEY, JSON.stringify({ persona: 'staff', exp: Date.now() + HOUR }));
  } catch {
    // No storage: the demo shows its sign-in page instead.
  }
}
