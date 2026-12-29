import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthRoot, RequireSession, useAuth, useAuthState, useSessionExpired } from './react.tsx';
import { createAuthSession, type AuthSession } from './session.ts';
import { fakeChannel, fakeProvider } from './test-utils.ts';
import type { AuthProvider, LoginOptions, Session } from './types.ts';

afterEach(cleanup);

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/district/rajbari?tab=offices');
});

function session(over: Partial<AuthProvider> = {}) {
  const login = vi.fn<(opts?: LoginOptions) => Promise<void>>(() => Promise.resolve());
  const channel = fakeChannel();
  const p = fakeProvider({ login, ...over });
  const auth = createAuthSession({
    kind: 'oidc',
    load: () => Promise.resolve<AuthProvider>(p),
    channel,
    navigate: vi.fn(),
  });
  return { auth, login, p, channel };
}

const wrap =
  (auth: AuthSession) =>
  ({ children }: { children: ReactNode }) => <AuthRoot auth={auth}>{children}</AuthRoot>;

function gate(auth: AuthSession, props: { path?: string } = {}) {
  return render(
    <AuthRoot auth={auth}>
      <RequireSession fallback={<p>waiting</p>} {...props}>
        <h1>District</h1>
      </RequireSession>
    </AuthRoot>,
  );
}

const settle = (auth: AuthSession) => act(async () => void (await auth.ready));

describe('hooks', () => {
  it('useAuth outside <AuthRoot> throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useAuth())).toThrow(/AuthRoot/);
  });

  it('useAuthState follows the session', async () => {
    const { auth } = session();
    const { result } = renderHook(() => useAuthState(), { wrapper: wrap(auth) });
    expect(result.current.status).toBe('loading');
    await settle(auth);
    expect(result.current.status).toBe('signed-in');
    act(() => auth.apiAuth.onSessionExpired?.());
    expect(result.current.status).toBe('expired');
  });
});

describe('RequireSession', () => {
  it('loading: the fallback, no sign-in yet', () => {
    const { auth, login } = session({ init: () => new Promise<Session | null>(() => undefined) });
    gate(auth);
    expect(screen.getByText('waiting')).toBeTruthy();
    expect(login).not.toHaveBeenCalled();
  });

  it('signed in: the route', async () => {
    const { auth, login } = session();
    gate(auth);
    await settle(auth);
    expect(screen.getByRole('heading').textContent).toBe('District');
    expect(login).not.toHaveBeenCalled();
  });

  it('signed out: one sign-in redirect back to this path and scroll', async () => {
    Object.defineProperty(window, 'scrollY', { value: 412.4, configurable: true });
    try {
      const { auth, login } = session({ init: () => Promise.resolve(null) });
      gate(auth);
      await settle(auth);
      expect(login).toHaveBeenCalledTimes(1);
      expect(login).toHaveBeenCalledWith({
        returnTo: { path: '/district/rajbari?tab=offices', scrollY: 412 },
      });
      expect(screen.getByText('waiting')).toBeTruthy();
    } finally {
      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    }
  });

  it('signed out under StrictMode: still one redirect', async () => {
    const { auth, login } = session({ init: () => Promise.resolve(null) });
    render(
      <StrictMode>
        <AuthRoot auth={auth}>
          <RequireSession>
            <h1>District</h1>
          </RequireSession>
        </AuthRoot>
      </StrictMode>,
    );
    await settle(auth);
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('the path prop overrides the location', async () => {
    const { auth, login } = session({ init: () => Promise.resolve(null) });
    gate(auth, { path: '/review/82' });
    await settle(auth);
    expect(login).toHaveBeenCalledWith({ returnTo: { path: '/review/82', scrollY: 0 } });
  });

  it('load or callback failure: no redirect loop, the fallback stays', async () => {
    const { auth, login } = session({ init: () => Promise.reject(new Error('bad state')) });
    gate(auth);
    await settle(auth);
    expect(auth.getSnapshot().error).toBe('callback_failed');
    expect(login).not.toHaveBeenCalled();
    expect(screen.getByText('waiting')).toBeTruthy();
  });

  it('expired: the route stays (read-only mode), no redirect', async () => {
    const { auth, login } = session();
    gate(auth);
    await settle(auth);
    act(() => auth.apiAuth.onSessionExpired?.());
    expect(screen.getByRole('heading').textContent).toBe('District');
    expect(login).not.toHaveBeenCalled();
  });

  it('sign-out in this tab: no new sign-in races the sign-out redirect', async () => {
    const logout = vi.fn(() => Promise.resolve());
    const { auth, login } = session({ logout });
    gate(auth);
    await settle(auth);
    await act(() => auth.logout());
    expect(logout).toHaveBeenCalledTimes(1);
    expect(login).not.toHaveBeenCalled();
    expect(screen.getByText('waiting')).toBeTruthy();
  });

  it('sign-out in another tab: no new sign-in (the IdP session may still be alive)', async () => {
    const { auth, login, channel } = session();
    gate(auth);
    await settle(auth);
    await act(async () => {
      channel.peer().postMessage('signout');
      await vi.waitFor(() => expect(auth.getSnapshot().signedOut).toBe('other-tab'));
    });
    expect(login).not.toHaveBeenCalled();
    expect(screen.getByText('waiting')).toBeTruthy();
  });
});

describe('useSessionExpired', () => {
  it('reports expiry and signs in again back to the same place, sheet and draft included', async () => {
    Object.defineProperty(window, 'scrollY', { value: 980, configurable: true });
    try {
      const { auth, login } = session();
      const { result } = renderHook(() => useSessionExpired(), { wrapper: wrap(auth) });
      await settle(auth);
      expect(result.current.expired).toBe(false);
      act(() => auth.apiAuth.onSessionExpired?.());
      expect(result.current.expired).toBe(true);
      await act(() => result.current.signInAgain({ sheet: 'contribute', draftId: 'draft-7' }));
      expect(login).toHaveBeenCalledWith({
        returnTo: {
          path: '/district/rajbari?tab=offices',
          scrollY: 980,
          sheet: 'contribute',
          draftId: 'draft-7',
        },
      });
      await act(() => result.current.signInAgain());
      expect(login).toHaveBeenLastCalledWith({
        returnTo: { path: '/district/rajbari?tab=offices', scrollY: 980 },
      });
    } finally {
      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    }
  });
});
