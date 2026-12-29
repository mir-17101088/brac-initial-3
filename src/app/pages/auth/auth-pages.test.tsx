import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientProvider, type ApiClient } from '../../../api/index.ts';
import { ApiError } from '../../../api/errors.ts';
import {
  AuthRoot,
  createAuthSession,
  type AuthKind,
  type AuthProvider,
  type AuthSession,
  type LoginOptions,
  type Session,
} from '../../../auth/index.ts';
import { AuthCallbackPage, SignInPage } from './index.ts';

afterEach(cleanup);

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

/** A scripted adapter (src/auth's test helpers stay inside src/auth). */
function makeAuth(
  opts: { kind?: AuthKind; init?: () => Promise<Session | null>; own?: boolean } = {},
) {
  const login = vi.fn<(opts?: LoginOptions) => Promise<void>>(() => Promise.resolve());
  const provider: AuthProvider = {
    kind: opts.kind ?? 'oidc',
    credentials: 'same-origin',
    init: opts.init ?? (() => Promise.resolve({ sub: 'user-1', expiresAt: 1 })),
    login,
    logout: () => Promise.resolve(),
    getAccessToken: () => Promise.resolve('tok'),
    renew: () => Promise.resolve(null),
    onSessionExpired: () => () => undefined,
    clearLocal: () => Promise.resolve(),
  };
  const auth = createAuthSession({
    kind: provider.kind,
    load: () => Promise.resolve(provider),
    channel: { onmessage: null, postMessage: () => undefined, close: () => undefined },
    navigate: () => undefined,
    ...(opts.own ? { methods: { password: true, sso: false } } : {}),
  });
  return { auth, login };
}

const settle = (auth: AuthSession) => act(async () => void (await auth.ready));

function Probe() {
  const loc = useLocation();
  const type = useNavigationType();
  return (
    <output data-testid="probe">
      {`${type} ${loc.pathname}${loc.search} ${JSON.stringify(loc.state)}`}
    </output>
  );
}

function callbackApp(auth: AuthSession, strict = false) {
  const tree = (
    <MemoryRouter initialEntries={['/auth/callback?code=abc&state=xyz']}>
      <AuthRoot auth={auth}>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="*" element={<Probe />} />
        </Routes>
      </AuthRoot>
    </MemoryRouter>
  );
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
}

const probe = () => screen.getByTestId('probe').textContent;

/** Clicks and lets the session's async login reach the adapter. */
const click = (el: HTMLElement) =>
  act(async () => {
    fireEvent.click(el);
    await Promise.resolve();
  });

describe('SignInPage', () => {
  const page = (
    auth: AuthSession,
    node: ReactNode = <SignInPage />,
    api: Partial<ApiClient> = {},
  ) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ApiClientProvider client={api as ApiClient}>
          <MemoryRouter>
            <AuthRoot auth={auth}>{node}</AuthRoot>
          </MemoryRouter>
        </ApiClientProvider>
      </QueryClientProvider>,
    );
  const SSO = { name: 'ব্র্যাক অ্যাকাউন্ট দিয়ে সাইন ইন করুন' };

  it('single sign-on only: one button, no password field, back to where it started', async () => {
    const { auth, login } = makeAuth({ init: () => Promise.resolve(null) });
    const returnTo = { path: '/d/rajbari', scrollY: 200, draftId: 'd1' };
    const { container } = page(auth, <SignInPage returnTo={returnTo} />);
    await settle(auth);
    expect(container.querySelector('input')).toBeNull();
    await click(screen.getByRole('button', SSO));
    expect(login).toHaveBeenCalledWith({ returnTo });
  });

  it('own accounts: labels, keyboards and password-manager hints; nothing is filled in', async () => {
    const { auth } = makeAuth({ kind: 'mock', init: () => Promise.resolve(null), own: true });
    page(auth);
    await settle(auth);
    const login = screen.getByLabelText<HTMLInputElement>('পিন বা অফিসের ইমেইল');
    const password = screen.getByLabelText<HTMLInputElement>('পাসওয়ার্ড');
    expect([login.autocomplete, password.autocomplete]).toEqual(['username', 'current-password']);
    expect([login.value, password.value, password.type]).toEqual(['', '', 'password']);
    await click(screen.getByRole('button', { name: 'দেখুন' }));
    expect(password.type).toBe('text');
    expect(screen.queryByRole('button', SSO)).toBeNull();
    expect(screen.getByText(/আসল পাসওয়ার্ড লিখবেন না/)).toBeTruthy();
  });

  it('an empty field gets the focus and the reason; wrong details keep what was typed', async () => {
    const { auth } = makeAuth({ kind: 'mock', init: () => Promise.resolve(null), own: true });
    const post = vi.fn(() => Promise.reject(new ApiError({ status: 422, code: 'sign_in_failed' })));
    page(auth, <SignInPage />, { post: post as unknown as ApiClient['post'] });
    await settle(auth);
    const login = screen.getByLabelText<HTMLInputElement>('পিন বা অফিসের ইমেইল');
    const send = screen.getByRole('button', { name: 'সাইন ইন করুন' });
    await click(send);
    expect(document.activeElement).toBe(login);
    expect(login.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(login, { target: { value: '৯০০০০১' } });
    fireEvent.change(screen.getByLabelText('পাসওয়ার্ড'), { target: { value: 'test-only' } });
    await click(send);
    expect(await screen.findByText('পিন, ইমেইল বা পাসওয়ার্ড মিলছে না।')).toBeTruthy();
    expect(post).toHaveBeenCalledWith('/account/session', {
      body: { login: '900001', password: 'test-only' },
    });
    expect(login.value).toBe('৯০০০০১');
  });

  it('says so when the account has no access or the service is away', async () => {
    const { auth } = makeAuth({ init: () => Promise.reject(new Error('bad state')) });
    page(auth);
    await settle(auth);
    expect(screen.getByText(/সাইন ইন সেবা এখন পাওয়া যাচ্ছে না/)).toBeTruthy();
    cleanup();
    page(auth, <SignInPage noAccess />);
    expect(screen.getByText(/ব্যবহারের অনুমতি নেই/)).toBeTruthy();
  });
});

describe('AuthCallbackPage', () => {
  const returnTo = { path: '/district/rajbari?tab=offices', scrollY: 640, sheet: 'contribute' };
  const withReturn = () => Promise.resolve<Session | null>({ sub: 'u', expiresAt: 1, returnTo });

  it('while the callback is handled: a busy page', () => {
    const { auth } = makeAuth({ init: () => new Promise<Session | null>(() => undefined) });
    callbackApp(auth);
    const main = screen.getByRole('main');
    expect(main.getAttribute('aria-busy')).toBe('true');
    expect(main.textContent).toContain('সাইন ইন হচ্ছে');
  });

  it('puts the user back: path, query and restore state, replacing the callback entry', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    const { auth } = makeAuth({ init: withReturn });
    callbackApp(auth);
    await settle(auth);
    expect(probe()).toBe(
      `REPLACE /district/rajbari?tab=offices ${JSON.stringify({ restore: returnTo })}`,
    );
    expect(raf).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(0, 640);
    expect(auth.getSnapshot().returnTo).toBeNull();
  });

  it('no return state: home, no scroll', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const { auth } = makeAuth();
    callbackApp(auth);
    await settle(auth);
    expect(probe()).toBe('REPLACE / null');
    expect(raf).not.toHaveBeenCalled();
  });

  it('mounted after sign-in under StrictMode: navigates once, to the return path', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    const { auth } = makeAuth({ init: withReturn });
    await auth.ready; // the shell may wait for init before it renders the router
    callbackApp(auth, true);
    await act(async () => {
      await Promise.resolve();
    });
    expect(probe()).toBe(
      `REPLACE /district/rajbari?tab=offices ${JSON.stringify({ restore: returnTo })}`,
    );
  });

  it('failure: the error and one retry that signs in to home', async () => {
    const { auth, login } = makeAuth({ init: () => Promise.reject(new Error('state mismatch')) });
    callbackApp(auth);
    await settle(auth);
    expect(screen.getByRole('alert').textContent).toContain('সাইন ইন সেবা এখন পাওয়া যাচ্ছে না');
    await click(screen.getByRole('button', { name: 'আবার চেষ্টা করুন' }));
    expect(login).toHaveBeenCalledWith({ returnTo: { path: '/', scrollY: 0 } });
  });
});
