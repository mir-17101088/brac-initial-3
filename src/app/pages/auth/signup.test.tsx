import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientProvider, type ApiClient } from '../../../api/index.ts';
import { AuthRoot, createAuthSession, GUEST_ME, type AuthProvider } from '../../../auth/index.ts';
import { ForgotPage, returnOf, SignUpPage } from './index.ts';

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(cleanup);

const returnTo = { path: '/share/rajbari', scrollY: 0 };
const PASSWORD = 'nine rivers one boat';
const soon = (s: number) => new Date(Date.now() + s * 1000).toISOString();
const challenge = (id = 'ch_1') => ({
  challenge_id: id,
  sent_to: 'n•••••@example.org',
  expires_at: soon(600),
  resend_at: soon(60),
});

/** A server that knows one district and takes one code. */
function server() {
  const demo = new Response(null, { headers: { 'X-Demo-Code': '123456' } });
  const raw = vi.fn<(path: string, init: { body: object }) => Promise<object>>((path) =>
    Promise.resolve(
      path === '/account/codes'
        ? { error: { code: 'too_many_tries', retry_after: 45 }, response: demo }
        : { data: challenge(), response: demo },
    ),
  );
  const post = vi.fn<(path: string, init: { body: object }) => Promise<object>>(() =>
    Promise.resolve({ state: 'signed_in' }),
  );
  const districts = [{ id: '82', name: 'রাজবাড়ী', upazilas: [] }];
  const api = {
    get: () => Promise.resolve({ password_min_length: 10, districts }),
    post,
    raw: { POST: raw, GET: () => Promise.resolve({ data: GUEST_ME }) },
  };
  return { api: api as unknown as ApiClient, raw, post };
}

const Here = () => <p data-testid="here">{useLocation().pathname}</p>;
/** Opens the page as after a load: only what lies in the tab, and the state of its history entry. */
function open(api: ApiClient, path: string, state: object | null) {
  cleanup();
  const session = { sub: null, expiresAt: null };
  const provider: AuthProvider = {
    kind: 'password',
    credentials: 'include',
    init: () => Promise.resolve(null),
    adopt: () => Promise.resolve(session),
    login: () => Promise.resolve(),
    logout: () => Promise.resolve(),
    getAccessToken: () => Promise.resolve(null),
    renew: () => Promise.resolve(null),
    onSessionExpired: () => () => undefined,
    clearLocal: () => Promise.resolve(),
  };
  const auth = createAuthSession({
    kind: 'password',
    guest: true,
    load: () => Promise.resolve(provider),
    channel: { onmessage: null, postMessage: () => undefined, close: () => undefined },
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ApiClientProvider client={api}>
        <AuthRoot auth={auth}>
          <MemoryRouter initialEntries={[{ pathname: path, state }]}>
            <Routes>
              <Route path="/signup" element={<SignUpPage />} />
              <Route path="/forgot" element={<ForgotPage />} />
              <Route path="*" element={<Here />} />
            </Routes>
          </MemoryRouter>
        </AuthRoot>
      </ApiClientProvider>
    </QueryClientProvider>,
  );
}
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('/signup', () => {
  it('step by step, a reload at the code, and back to the page where it began', async () => {
    const { api, raw, post } = server();
    open(api, '/signup', { returnTo });
    type('নাম', 'নমুনা কর্মী');
    type('ব্র্যাক পিন', '৯০০০০১');
    type('অফিসের ইমেইল', 'n');
    press('এগিয়ে যান');
    expect(await screen.findByText('পুরো ইমেইল লিখুন, @ চিহ্নসহ')).toBeTruthy();
    type('অফিসের ইমেইল', 'nomuna@example.org');
    press('এগিয়ে যান');
    await screen.findByRole('option', { name: 'রাজবাড়ী' });
    type('কর্মস্থলের জেলা', '82');
    press('এগিয়ে যান');
    await screen.findByRole('heading', { name: 'পাসওয়ার্ড দিন' });
    type('নতুন পাসওয়ার্ড', PASSWORD);
    press('অ্যাকাউন্ট খুলুন');
    await screen.findByRole('heading', { name: 'ইমেইল দেখুন' });
    expect(raw.mock.calls[0]?.[1].body).toMatchObject({ pin: '900001', password: PASSWORD });
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(PASSWORD);

    open(api, '/signup', { step: 4, returnTo });
    expect(screen.getByText(/n•••••@example.org/)).toBeTruthy();
    type('৬ অঙ্কের কোড', '১২৩৪৫৬');
    press('এগিয়ে যান');
    expect((await screen.findByTestId('here')).textContent).toBe('/share/rajbari');
    const body = { challenge_id: 'ch_1', code: '123456' };
    expect(post).toHaveBeenCalledWith('/account/codes/check', { body });
    expect(sessionStorage.length).toBe(0);
  });

  const wait = (over: object) =>
    sessionStorage.setItem(
      'bd.code.signup',
      JSON.stringify({ challenge: challenge(), demo: null, again: 0, ends: 0, ...over }),
    );
  it('a code that has ended is dropped: the password is asked for again', () => {
    sessionStorage.setItem('bd.signup', '{"pin":"900001","posting_district_id":"82"}');
    wait({ ends: Date.now() - 1 });
    open(server().api, '/signup', { step: 4 });
    expect(screen.getByRole('heading', { name: 'পাসওয়ার্ড দিন' })).toBeTruthy();
    expect(screen.getByText(/পাসওয়ার্ড দিলে নতুন কোড যাবে/)).toBeTruthy();
    expect(sessionStorage.getItem('bd.code.signup')).toBeNull();
  });

  it('another code: the button counts down, also when the server wants a longer wait', async () => {
    wait({ again: Date.now() + 30_000, ends: Date.now() + 600_000 });
    open(server().api, '/signup', null);
    const button = () => screen.getByRole<HTMLButtonElement>('button', { name: /আবার কোড পাঠান/ });
    expect(button().textContent).toContain('৩০ সেকেন্ড পরে');
    expect(button().disabled).toBe(true);
    wait({ ends: Date.now() + 600_000 });
    open(server().api, '/signup', null);
    fireEvent.click(button());
    await waitFor(() => expect(button().textContent).toContain('৪৫ সেকেন্ড পরে'));
    expect(button().disabled).toBe(true);
  });
});

it('/forgot: a reload opens at the code, which leads to the new password and back', async () => {
  const { api, post } = server();
  open(api, '/forgot', { returnTo });
  type('অফিসের ইমেইল', 'nomuna@example.org');
  press('কোড পাঠান');
  await screen.findByRole('heading', { name: 'ইমেইল দেখুন' });
  open(api, '/forgot', { returnTo });
  type('৬ অঙ্কের কোড', '123456');
  press('এগিয়ে যান');
  await screen.findByRole('heading', { name: 'নতুন পাসওয়ার্ড দিন' });
  type('নতুন পাসওয়ার্ড', PASSWORD);
  press('পাসওয়ার্ড বদলান');
  expect((await screen.findByTestId('here')).textContent).toBe('/share/rajbari');
  expect(post).toHaveBeenLastCalledWith('/account/password-reset/finish', {
    body: { challenge_id: 'ch_1', code: '123456', password: PASSWORD },
  });
  expect(sessionStorage.length).toBe(0);
});

it('leads back only to pages of this app, never to a sign-in page', () => {
  const to = (path: unknown) => returnOf({ returnTo: { path, scrollY: 0 } }).path;
  expect(to('/d/rajbari?x=1')).toBe('/d/rajbari?x=1');
  for (const path of ['//evil.example', 'https://evil.example', '/signup', '/auth/callback?a=b', 7])
    expect(to(path)).toBe('/');
  expect(returnOf(null).path).toBe('/');
});
