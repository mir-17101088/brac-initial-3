import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveReturnState } from '../storage.ts';
import { fakeBrowser, flush, type FakeBrowser } from '../test-utils.ts';
import { createMockAdapter, MOCK_TTL_MS } from './mock.ts';
import {
  isPersonaId,
  MOCK_TOKEN_PREFIX,
  mockToken,
  PERSONAS,
  personaFromToken,
} from './personas.ts';

const TTL = 10_000;

function setup(path = '/') {
  const b = fakeBrowser(path);
  return { b, adapter: createMockAdapter({ browser: b, ttlMs: TTL }) };
}

/** Sign in as `persona` through the same callback path a real redirect takes. */
async function signedIn(persona = 'staff', b: FakeBrowser = fakeBrowser('/')) {
  b.go(`/auth/callback?persona=${persona}`);
  const adapter = createMockAdapter({ browser: b, ttlMs: TTL });
  const session = await adapter.init();
  b.go('/');
  return { adapter, b, session };
}

const stored = () =>
  JSON.parse(sessionStorage.getItem('bd.mock.session') ?? 'null') as {
    persona: string;
    exp: number;
    revoked?: boolean;
  } | null;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe('personas', () => {
  it('token format mock.<persona> round-trips', () => {
    expect(mockToken('moderator')).toBe('mock.moderator');
    expect(MOCK_TOKEN_PREFIX).toBe('mock.');
    for (const p of PERSONAS) expect(personaFromToken(mockToken(p.id))).toBe(p.id);
  });

  it.each([null, undefined, '', 'staff', 'mock.', 'mock.root', 'Bearer mock.staff', 'mock.Staff'])(
    'personaFromToken(%j) is null',
    (t) => {
      expect(personaFromToken(t)).toBeNull();
    },
  );

  it('isPersonaId accepts only the known ids', () => {
    expect(isPersonaId('moderator')).toBe(true);
    expect(isPersonaId('root')).toBe(false);
    expect(isPersonaId(undefined)).toBe(false);
  });
});

describe('mock adapter: sign-in', () => {
  it('login walks the same callback path as OIDC, with the persona in the query', async () => {
    const { adapter, b } = setup('/district/rajbari?tab=offices');
    await adapter.login({ persona: 'moderator' });
    expect(b.assigned).toEqual(['/auth/callback?persona=moderator']);
    expect(JSON.parse(sessionStorage.getItem('bd.auth.return') ?? 'null')).toEqual({
      path: '/district/rajbari?tab=offices',
      scrollY: 0,
    });
  });

  it('login without a known persona signs in as staff', async () => {
    const { adapter, b } = setup();
    await adapter.login({ persona: 'root' });
    await adapter.login();
    expect(b.assigned).toEqual(['/auth/callback?persona=staff', '/auth/callback?persona=staff']);
  });

  it('the callback starts the session and hands over the return state', async () => {
    const { adapter, b } = setup();
    await adapter.login({
      persona: 'moderator',
      returnTo: { path: '/review', scrollY: 80, draftId: 'd1' },
    });
    b.go(b.assigned[0] ?? '');
    expect(await adapter.init()).toEqual({
      sub: 'mock:moderator',
      expiresAt: b.time + TTL,
      returnTo: { path: '/review', scrollY: 80, draftId: 'd1' },
    });
    expect(await adapter.getAccessToken()).toBe('mock.moderator');
    expect(adapter.persona()).toBe('moderator');
  });

  it('the callback without a saved return state has none', async () => {
    const { session } = await signedIn('staff');
    expect(session).not.toHaveProperty('returnTo');
  });

  it('a tampered return path becomes "/"', async () => {
    saveReturnState({ path: 'https://evil.com', scrollY: 0 });
    const { session } = await signedIn('staff');
    expect(session?.returnTo).toEqual({ path: '/', scrollY: 0 });
  });

  it('the callback rejects an unknown persona', async () => {
    const { adapter } = setup('/auth/callback?persona=root');
    await expect(adapter.init()).rejects.toThrow(/bad persona/);
    expect(stored()).toBeNull();
  });

  it('the session lives in sessionStorage only', async () => {
    await signedIn('staff');
    expect(stored()).toMatchObject({ persona: 'staff' });
    expect(localStorage.length).toBe(0);
  });

  it('a reload restores a live session', async () => {
    const { b } = await signedIn('moderator');
    const reloaded = createMockAdapter({ browser: b, ttlMs: TTL });
    expect(await reloaded.init()).toEqual({ sub: 'mock:moderator', expiresAt: b.time + TTL });
  });

  it('a reload after expiry is signed out and clears the stale session', async () => {
    const { b } = await signedIn('staff');
    b.time += TTL + 1;
    const reloaded = createMockAdapter({ browser: b, ttlMs: TTL });
    expect(await reloaded.init()).toBeNull();
    expect(stored()).toBeNull();
  });

  it('garbage in storage is no session', async () => {
    const { adapter } = setup();
    sessionStorage.setItem('bd.mock.session', '{nope');
    expect(await adapter.init()).toBeNull();
    sessionStorage.setItem('bd.mock.session', JSON.stringify({ persona: 'root', exp: 9e15 }));
    expect(await adapter.init()).toBeNull();
    sessionStorage.setItem('bd.mock.session', JSON.stringify({ persona: 'staff', exp: 'later' }));
    expect(await adapter.init()).toBeNull();
    expect(await adapter.getAccessToken()).toBeNull();
    expect(adapter.persona()).toBeNull();
  });

  it('defaults: the real browser and a one-hour token', () => {
    expect(MOCK_TTL_MS).toBe(60 * 60 * 1000);
    const a = createMockAdapter();
    expect(a.kind).toBe('mock');
    expect(a.credentials).toBe('include');
    expect(a.persona()).toBeNull();
  });
});

describe('mock adapter: timers and expiry', () => {
  it('at expiry it renews on its own, without reporting expiry', async () => {
    const { adapter, b } = await signedIn('staff');
    const expired = vi.fn();
    adapter.onSessionExpired(expired);
    const firstExp = stored()?.exp ?? 0;
    b.tick(TTL);
    await flush();
    expect(expired).not.toHaveBeenCalled();
    expect(stored()?.exp).toBe(firstExp + TTL);
    expect(await adapter.getAccessToken()).toBe('mock.staff');
    // And again at the next expiry: one live timer at a time.
    b.tick(TTL);
    await flush();
    expect(b.timers.filter((t) => !t.cancelled)).toHaveLength(1);
  });

  it('a reload reschedules the timer for the remaining lifetime', async () => {
    const { b } = await signedIn('staff');
    b.time += 4_000;
    const reloaded = createMockAdapter({ browser: b, ttlMs: TTL });
    await reloaded.init();
    const live = b.timers.filter((t) => !t.cancelled);
    expect(live[live.length - 1]?.at).toBe(stored()?.exp);
  });

  it('expireNow(): the token is gone at once, but the next renew succeeds', async () => {
    const { adapter } = await signedIn('moderator');
    const expired = vi.fn();
    adapter.onSessionExpired(expired);
    adapter.expireNow();
    expect(await adapter.getAccessToken()).toBeNull();
    expect(expired).not.toHaveBeenCalled();
    expect(await adapter.renew()).toMatchObject({ sub: 'mock:moderator' });
    expect(await adapter.getAccessToken()).toBe('mock.moderator');
  });

  it('expireNow({renewable:false}): reports expiry now and every renew fails', async () => {
    const { adapter, b } = await signedIn('staff');
    const expired = vi.fn();
    const off = adapter.onSessionExpired(expired);
    adapter.expireNow({ renewable: false });
    expect(expired).toHaveBeenCalledTimes(1);
    expect(await adapter.renew()).toBeNull();
    expect(await adapter.getAccessToken()).toBeNull();
    // The cancelled expiry timer does not fire a second report.
    b.tick(TTL * 2);
    await flush();
    expect(expired).toHaveBeenCalledTimes(1);
    off();
  });

  it('a revoked session stays signed out after a reload', async () => {
    const { adapter, b } = await signedIn('staff');
    adapter.expireNow({ renewable: false });
    const reloaded = createMockAdapter({ browser: b, ttlMs: TTL });
    expect(await reloaded.init()).toBeNull();
  });

  it('expireNow() with no session does nothing', () => {
    const { adapter } = setup();
    const expired = vi.fn();
    adapter.onSessionExpired(expired);
    adapter.expireNow({ renewable: false });
    expect(expired).not.toHaveBeenCalled();
    expect(stored()).toBeNull();
  });

  it('renew with no session is null', async () => {
    const { adapter } = setup();
    expect(await adapter.renew()).toBeNull();
  });
});

describe('mock adapter: sign-out', () => {
  it('logout clears the session, stops the timer and goes to /signin', async () => {
    const { adapter, b } = await signedIn('moderator');
    await adapter.logout();
    expect(stored()).toBeNull();
    expect(b.assigned).toEqual(['/signin']);
    expect(b.timers.every((t) => t.cancelled)).toBe(true);
    expect(await adapter.getAccessToken()).toBeNull();
    expect(await adapter.renew()).toBeNull();
  });

  it('clearLocal (sign-out in another tab) clears without navigating', async () => {
    const { adapter, b } = await signedIn('moderator');
    await adapter.clearLocal();
    expect(stored()).toBeNull();
    expect(b.assigned).toEqual([]);
    expect(b.timers.every((t) => t.cancelled)).toBe(true);
  });
});
