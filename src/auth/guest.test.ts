import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../api/client.ts';
import { createGate, GUEST_ME, guestAware } from './guest.ts';
import { HELD_MS } from './held.ts';
import type { AuthSnapshot } from './types.ts';

function setup(guest = true) {
  let status: AuthSnapshot['status'] = 'signed-out';
  const snap = () => ({ status }) as AuthSnapshot;
  const gate = createGate();
  const call = vi.fn((path: string) => Promise.resolve(`sent ${path}`));
  const inner = { get: call, post: call, put: call, patch: call, delete: call, raw: {} };
  const sent = vi.fn();
  const auth = { guest, gate, ready: Promise.resolve(snap()), getSnapshot: snap };
  const api = guestAware(inner as unknown as ApiClient, auth, sent);
  return { api, gate, call, sent, signIn: () => (status = 'signed-in') };
}
const visit = {
  params: { path: { district_id: '82' } },
  body: { marked_at: '2026-12-29T10:00:00+06:00' },
};

describe('a guest', () => {
  it('gets "me" and no visits without a request, and reads the rest normally', async () => {
    const { api, call } = setup();
    expect(await api.get('/me')).toBe(GUEST_ME);
    expect(await api.get('/me/footprint')).toMatchObject({ count: 0, visits: [] });
    expect(call).not.toHaveBeenCalled();
    await api.get('/atlas');
    expect(call).toHaveBeenCalledWith('/atlas');
  });

  it('is asked at the first visit, and the visit is sent after signing in', async () => {
    const { api, gate, call, sent, signIn } = setup();
    const done = api.put('/me/footprint/{district_id}', visit);
    await vi.waitFor(() => expect(gate.open()).toBe('visit'));
    expect(call).not.toHaveBeenCalled();
    signIn();
    gate.answer(true);
    await done;
    expect(call).toHaveBeenCalledWith('/me/footprint/{district_id}', visit);
    expect(sent).toHaveBeenCalledOnce();
    expect(gate.open()).toBeNull();
  });

  it('closing the sheet sends nothing and rejects quietly', async () => {
    const { api, gate, call } = setup();
    const done = api.put('/game/board', { body: { hidden: true } });
    await vi.waitFor(() => expect(gate.open()).toBe('points'));
    gate.answer(false);
    await expect(done).rejects.toMatchObject({ code: 'aborted', ui: 'silent' });
    expect(call).not.toHaveBeenCalled();
  });
});

describe('what a guest wanted, after signing in has loaded the page again', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.useRealTimers());
  const wants = async (path: '/me/stories' | '/uploads', init: object) => {
    const { api, gate } = setup();
    const post = api.post as unknown as (path: string, init: object) => Promise<unknown>;
    post(path, init).catch(() => undefined);
    await vi.waitFor(() => expect(gate.open()).toBe('send'));
    return gate;
  };
  const story = {
    params: { header: { 'Idempotency-Key': 'key-of-the-draft' } },
    body: { district_id: '82', text: 'মাঠের একটি গল্প' },
  };

  it('is given out once, with its key, and stays kept until it has arrived', async () => {
    await wants('/me/stories', story);
    const page = createGate();
    const held = { request: { method: 'post', path: '/me/stories', init: story } };
    expect(page.take()).toEqual(held);
    expect(page.take()).toBeNull();
    // The page is lost while it is being sent: again, under the same key.
    expect(createGate().take()).toEqual(held);
    page.drop();
    expect(createGate().take()).toBeNull();
  });

  it('stays when the person goes to make an account, goes when they close the sheet or sign in there', async () => {
    const gate = await wants('/me/stories', story);
    expect(gate.take()).toBeNull(); // the open page sends it itself
    gate.leave();
    gate.answer(false); // the page behind the sheet goes away afterwards
    expect(gate.take()?.request).toMatchObject({ init: story });
    for (const ok of [true, false]) {
      (await wants('/me/stories', story)).answer(ok);
      expect(createGate().take()).toBeNull();
    }
  });

  it('never holds files or anything that is not on the list, and nothing for more than half an hour', async () => {
    await wants('/me/stories', { body: { ...story.body, photos: ['fil_1'] } });
    expect(createGate().take()).toEqual({ request: null });
    await wants('/uploads', { body: { name: 'a.jpg' } });
    expect(sessionStorage.getItem('bd.auth.held')).not.toContain('a.jpg');
    await wants('/me/stories', story);
    vi.useFakeTimers({ now: Date.now() + HELD_MS + 1 });
    expect(createGate().take()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });
});

it('with the switch off, or signed in, nothing is held or answered here', async () => {
  const off = setup(false);
  expect(await off.api.get('/me')).toBe('sent /me');
  const on = setup();
  on.signIn();
  expect(await on.api.get('/me')).toBe('sent /me');
});
