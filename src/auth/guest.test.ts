import { describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../api/client.ts';
import { createGate, GUEST_ME, guestAware } from './guest.ts';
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

it('with the switch off, or signed in, nothing is held or answered here', async () => {
  const off = setup(false);
  expect(await off.api.get('/me')).toBe('sent /me');
  const on = setup();
  on.signIn();
  expect(await on.api.get('/me')).toBe('sent /me');
});
