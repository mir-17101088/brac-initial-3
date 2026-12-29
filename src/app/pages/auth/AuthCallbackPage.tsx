// /auth/callback: the adapter's init() has already exchanged the code (or read the BFF / mock
// callback). This page waits for it, then puts the user back where they were (§4 step 5).
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { useAuth, useAuthState } from '../../../auth/index.ts';
import { t } from './strings.ts';

export function AuthCallbackPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const { status } = useAuthState();
  // Once per page: returnTo is one-shot, so a second run (StrictMode's effect replay) would
  // otherwise navigate again to "/" and lose the path.
  const done = useRef(false);

  useEffect(() => {
    if (status !== 'signed-in' || done.current) return;
    done.current = true;
    const r = auth.consumeReturnTo();
    void navigate(r?.path ?? '/', { replace: true, state: r ? { restore: r } : null });
    if (r?.scrollY) {
      const y = r.scrollY;
      requestAnimationFrame(() => window.scrollTo(0, y));
    }
  }, [auth, navigate, status]);

  if (status === 'loading' || status === 'signed-in') {
    return (
      <main id="main" aria-busy="true">
        <h1>{t('callback.working')}</h1>
      </main>
    );
  }
  return (
    <main id="main">
      <section role="alert">
        <h1>{t('error.unavailable')}</h1>
        <p>{t('error.unavailableBody')}</p>
        <button
          type="button"
          onClick={() => void auth.login({ returnTo: { path: '/', scrollY: 0 } })}
        >
          {t('error.retry')}
        </button>
      </section>
    </main>
  );
}
