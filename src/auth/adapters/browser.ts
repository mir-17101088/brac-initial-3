// The browser side effects the adapters use, behind one seam so tests can replace them.

export interface BrowserDeps {
  location(): { pathname: string; search: string; href: string; origin: string };
  /** Full-page navigation (sign-in and sign-out redirects). */
  assign(url: string): void;
  now(): number;
  /** setTimeout clamped to the 32-bit limit; returns a cancel function. */
  setTimer(cb: () => void, ms: number): () => void;
  cookie(): string;
  /** A same-origin form POST (BFF logout), so no fetch outside the ApiClient. */
  postForm(action: string, fields: Readonly<Record<string, string>>): void;
}

const MAX_TIMER_MS = 2 ** 31 - 1;

export const browser: BrowserDeps = {
  location: () => window.location,
  assign: (url) => window.location.assign(url),
  now: () => Date.now(),
  setTimer(cb, ms) {
    const id = window.setTimeout(cb, Math.min(Math.max(ms, 0), MAX_TIMER_MS));
    return () => window.clearTimeout(id);
  },
  cookie: () => document.cookie,
  postForm(action, fields) {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = action;
    form.hidden = true;
    for (const [name, value] of Object.entries(fields)) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
  },
};

/** The current path + query as a return path. */
export function currentPath(b: BrowserDeps): string {
  const l = b.location();
  return l.pathname + l.search;
}

export function readCookie(cookies: string, name: string): string | null {
  for (const part of cookies.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    const raw = part.slice(eq + 1).trim();
    try {
      return decodeURIComponent(raw) || null;
    } catch {
      return raw || null;
    }
  }
  return null;
}
