// A guest's wish across a page load: the page starts again, somebody is signed in, it is sent.
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiClientProvider, ApiError, type ApiClient } from '../../api/index.ts';
import { AuthRoot, createAuthSession, GUEST_ME, type AuthProvider } from '../../auth/index.ts';
import { closeMine, readMine, writeMine } from '../../lib/storage/mine.ts';
import { ToastRegion } from '../../ui/kit/Toast.tsx';
import { createServices, ServicesProvider } from '../services.tsx';
import { SessionLayout } from './SessionLayout.tsx';

const story = {
  params: { header: { 'Idempotency-Key': 'key-of-the-draft' } },
  body: { district_id: '82', text: 'মাঠের একটি গল্প' },
};
const held = { method: 'post', path: '/me/stories', init: story } as const;

beforeEach(() => {
  closeMine();
  localStorage.clear();
  sessionStorage.clear();
  // Written as a guest, before the page was left.
  writeMine('bd.draft.story', { '82': { text: 'মাঠের একটি গল্প', key: 'key-of-the-draft' } });
});
afterEach(cleanup);

/** The page as it starts after the way through single sign-on. */
function start(post: () => Promise<unknown>) {
  sessionStorage.setItem('bd.auth.held', JSON.stringify({ at: Date.now(), request: held }));
  const provider: AuthProvider = {
    kind: 'cookie',
    credentials: 'include',
    init: () => Promise.resolve({ sub: null, expiresAt: null }),
    login: () => Promise.resolve(),
    logout: () => Promise.resolve(),
    getAccessToken: () => Promise.resolve(null),
    renew: () => Promise.resolve(null),
    onSessionExpired: () => () => undefined,
    clearLocal: () => Promise.resolve(),
  };
  const auth = createAuthSession({
    kind: 'cookie',
    guest: true,
    load: () => Promise.resolve(provider),
    channel: { onmessage: null, postMessage: () => undefined, close: () => undefined },
  });
  const me = { ...GUEST_ME, user: { ...GUEST_ME.user, id: 'usr_1' } };
  const send = vi.fn(post);
  const api = { get: () => Promise.resolve(me), post: send } as unknown as ApiClient;
  const services = createServices({ auth, api });
  const Page = () => <p data-testid="page">{useLocation().pathname}</p>;
  render(
    <StrictMode>
      <ServicesProvider value={services}>
        <QueryClientProvider client={services.queryClient}>
          <ApiClientProvider client={services.api}>
            <AuthRoot auth={auth}>
              <MemoryRouter initialEntries={['/share/rajbari']}>
                <Routes>
                  <Route element={<SessionLayout />}>
                    <Route path="*" element={<Page />} />
                  </Route>
                </Routes>
              </MemoryRouter>
              <ToastRegion />
            </AuthRoot>
          </ApiClientProvider>
        </QueryClientProvider>
      </ServicesProvider>
    </StrictMode>,
  );
  return send;
}

it('is sent once, the draft goes, and the list opens where it stands', async () => {
  const send = start(() => Promise.resolve({}));
  await screen.findByText(/^জমা হয়েছে/);
  expect(send).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledWith('/me/stories', story);
  await waitFor(() => expect(screen.getByTestId('page').textContent).toBe('/stories'));
  expect(readMine('bd.draft.story')).toBeNull();
  expect(sessionStorage.getItem('bd.auth.held')).toBeNull();
});

it('when the line is gone it says so, keeps the draft, and tries again under the same key', async () => {
  const send = start(() => Promise.reject(new ApiError({ status: 0, code: 'network_error' })));
  expect((await screen.findByRole('alert')).textContent).toContain('পাঠানো গেল না');
  expect(readMine('bd.draft.story')).toMatchObject({ '82': { text: 'মাঠের একটি গল্প' } });
  send.mockImplementation(() => Promise.resolve({}));
  fireEvent.click(screen.getByRole('button', { name: 'আবার চেষ্টা করুন' }));
  await waitFor(() => expect(readMine('bd.draft.story')).toBeNull());
  expect(send.mock.calls).toEqual([
    ['/me/stories', story],
    ['/me/stories', story],
  ]);
  expect(screen.queryByRole('alert')).toBeNull();
});
