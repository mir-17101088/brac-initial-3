// Every route except /signin and /auth/callback (ARCHITECTURE §4): a session, then GET /me,
// then `auth.identify(me.user.id)` (a different user on this device purges first), then the
// permissions and the account's prefs. If the session runs out, a notice sits over the open page.
import { useQuery } from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { atlasQueries, isApiError, meQuery, type Atlas } from '../../api/index.ts';
import {
  GUEST_ME,
  isMine,
  RequireSession,
  sendHeld,
  useAuthState,
  useSessionExpired,
  type HeldRequest,
  type Why,
} from '../../auth/index.ts';
import { href } from '../../lib/paths/index.ts';
import { endDraft } from '../../lib/storage/drafts.ts';
import { useOnline } from '../../lib/shell/index.ts';
import { PermissionsRoot } from '../../permissions/index.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { toast } from '../../ui/kit/Toast.tsx';
import { DEMO } from '../pages/auth/Frame.tsx';
import { SignInForm, SignInPage } from '../pages/auth/index.ts';
import { ErrorPage } from '../pages/errors/ErrorPage.tsx';
import { useServices } from '../services.tsx';
import { BootSkeleton } from './BootSkeleton.tsx';
import styles from './SessionLayout.module.css';

export function SessionLayout() {
  const location = useLocation();
  return (
    <>
      <RequireSession fallback={<SessionFallback />} path={location.pathname + location.search}>
        <MeGate>
          <Held />
          <Outlet />
        </MeGate>
      </RequireSession>
      <Expired />
      <Ask />
    </>
  );
}

/** Loading, or signed out here (a sign-out, a failed callback): the sign-in page. */
function SessionFallback() {
  const { status, error, signedOut } = useAuthState();
  const online = useOnline();
  const location = useLocation();
  if (status === 'signed-out' && (error || signedOut)) {
    return <SignInPage returnTo={{ path: location.pathname + location.search, scrollY: 0 }} />;
  }
  // Signing in starts by itself once the line is back (RequireSession).
  if (status === 'signed-out' && !online)
    return (
      <main id="main" tabIndex={-1}>
        <ErrorPage
          title="ইন্টারনেট নেই"
          body="সাইন ইন করতে ইন্টারনেট লাগে। লাইন এলে পাতাটি নিজেই খুলবে।"
        />
      </main>
    );
  return <BootSkeleton />;
}

/** GET /me may take this long before the pages stored on this phone open without it. */
const PATIENCE = 3000;
/** No answer at all, or a server in trouble: it has not refused anybody. */
const isSilent = (e: unknown) => !isApiError(e) || e.status === 0 || e.status >= 500;

/**
 * GET /me is private, so it is never stored. On a phone with stored pages (a service worker is in
 * charge) they open all the same when the line gives no answer: as for a guest, reading only. When
 * the answer comes, the same page goes on as the person's own.
 */
function useReading(ready: boolean, waiting: boolean, error: unknown): boolean {
  const [late, setLate] = useState(false);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    // index.html came from the phone already, because the line gave nothing.
    const stored = document.documentElement.hasAttribute('data-stored');
    const timer = window.setTimeout(() => setLate(true), stored ? 300 : PATIENCE);
    return () => window.clearTimeout(timer);
  }, [waiting]);
  const silent = error ? isSilent(error) : late;
  if (!ready && !reading && silent && !!navigator.serviceWorker?.controller) setReading(true);
  return reading && (!error || silent);
}

function MeGate({ children }: { children: ReactNode }) {
  const { auth, api, prefsSync } = useServices();
  const { status } = useAuthState();
  // Somebody looking around: the same tree with a guest's rights, so signing in changes nothing else.
  const guest = auth.guest && status === 'signed-out';
  const me = useQuery({ ...meQuery(api), enabled: status === 'signed-in' || status === 'expired' });
  const data = guest ? GUEST_ME : me.data;
  const userId = data?.user.id;
  const [identified, setIdentified] = useState<string | null>(null);

  // Before any user data renders: the cookie adapter can't see `sub`, so this is where a
  // different user on a shared phone is caught (and the last user's caches purged).
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void auth.identify(userId).then(
      () => live && setIdentified(userId),
      () => live && setIdentified(userId),
    );
    return () => {
      live = false;
    };
  }, [auth, userId]);

  const { sub } = useAuthState();
  const ready = !!data && (guest || sub === data.user.id || identified === data.user.id);
  const prefs = ready && !guest ? data.prefs : undefined;
  useEffect(() => {
    if (prefs) prefsSync.setServer(prefs);
  }, [prefs, prefsSync]);

  const reading = useReading(ready, !data, data ? null : me.error);
  if (ready || reading)
    return <PermissionsRoot me={ready ? data : GUEST_ME}>{children}</PermissionsRoot>;
  if (me.error && !data) {
    if (isApiError(me.error) && me.error.code === 'account_not_permitted') {
      return <SignInPage noAccess />;
    }
    return (
      <main id="main" tabIndex={-1}>
        <ErrorPage
          title="আপনার অ্যাকাউন্টের তথ্য লোড করা যায়নি"
          body="ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।"
        >
          <Button kind="main" disabled={me.isFetching} onClick={() => void me.refetch()}>
            আবার চেষ্টা করুন
          </Button>
        </ErrorPage>
      </main>
    );
  }
  return <BootSkeleton />;
}

/** The session ran out while a page was open: the page stays, and one button signs in again. */
function Expired() {
  const { auth } = useServices();
  const { expired, signInAgain } = useSessionExpired();
  const [busy, setBusy] = useState(false);
  if (!expired) return null;
  return (
    <div className={styles.notice} role="alertdialog" aria-labelledby="expired">
      <p id="expired">সেশনের সময় শেষ। আবার সাইন ইন করলে এই পাতাতেই ফিরবেন।</p>
      <Button
        kind="main"
        disabled={busy}
        onClick={() => {
          if (auth.methods.password) return void auth.gate.ask('expired');
          setBusy(true);
          signInAgain().catch(() => setBusy(false));
        }}
      >
        সাইন ইন করুন
      </Button>
    </div>
  );
}

const VISIT = '/me/footprint/{district_id}';
/** What is said about a request that waited for an account, by its path. */
const WAITED: Readonly<Record<string, { sending: string; failed: string }>> = {
  [VISIT]: {
    sending: 'জেলাটি আপনার তালিকায় রাখা হচ্ছে',
    failed: 'জেলাটি আপনার তালিকায় রাখা গেল না।',
  },
  '/me/stories': {
    sending: 'আপনার গল্প পাঠানো হচ্ছে',
    failed: 'গল্পটি পাঠানো গেল না। লেখাটি এই ফোনে আছে।',
  },
  '/me/corrections': {
    sending: 'আপনার লেখা পাঠানো হচ্ছে',
    failed: 'লেখাটি পাঠানো গেল না। সেটি এই ফোনে আছে।',
  },
  '/game/board': {
    sending: 'সাপ্তাহিক তালিকা বদলানো হচ্ছে',
    failed: 'সাপ্তাহিক তালিকা বদলানো গেল না।',
  },
};

/**
 * What a guest wanted before signing in took them off the page (single sign-on, a new account): sent
 * now, once, under the key it got then. It stays in the tab until it has arrived, a text also in its
 * draft, so a lost line costs nothing.
 */
function Held() {
  const { auth, api, queryClient } = useServices();
  const { status } = useAuthState();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const here = useRef(pathname);
  const [now, setNow] = useState<{
    request: HeldRequest;
    state: 'sending' | 'failed' | 'refused';
  }>();
  useEffect(() => {
    here.current = pathname;
  }, [pathname]);

  const send = useCallback(
    (request: HeldRequest) => {
      const { path, init } = request;
      // Only on a slow line does anybody need to hear that it is on its way.
      const slow = window.setTimeout(() => setNow({ request, state: 'sending' }), 600);
      sendHeld(api, request).then(
        () => {
          window.clearTimeout(slow);
          setNow(undefined);
          auth.gate.drop();
          endDraft(path, init.body);
          void queryClient.invalidateQueries({ predicate: isMine });
          const id = init.params?.path?.district_id ?? init.body?.district_id;
          const d = queryClient
            .getQueryData<Atlas>(atlasQueries.atlas(api).queryKey)
            ?.districts.find((x) => x.id === id);
          if (path === VISIT) toast(`${d ? `${d.name} ` : ''}জেলার সিল জমা হলো`);
          else if (path === '/game/board') toast('তালিকা বদলানো হয়েছে');
          else toast(DEMO ? 'জমা হয়েছে। নমুনা সংস্করণে শুধু আপনি দেখছেন।' : 'জমা হয়েছে, ধন্যবাদ');
          // As when the page itself has sent it: on to the list where it now stands.
          if (path === '/me/stories' && here.current.startsWith('/share'))
            void navigate(href.stories(d?.slug), { replace: true });
        },
        (e: unknown) => {
          window.clearTimeout(slow);
          // A refusal stays one, however often it is sent; everything else is worth another try.
          const refused =
            isApiError(e) &&
            e.status >= 400 &&
            e.status < 500 &&
            ![401, 408, 429].includes(e.status);
          if (refused) auth.gate.drop();
          setNow({ request, state: refused ? 'refused' : 'failed' });
        },
      );
    },
    [api, auth, navigate, queryClient],
  );
  useEffect(() => {
    const held = status === 'signed-in' ? auth.gate.take() : null;
    if (held?.request) send(held.request);
    else if (held) {
      auth.gate.drop();
      toast('সাইন ইন হয়েছে। লেখা ও ফাইল আছে, এবার পাঠিয়ে দিন।');
    }
  }, [auth, send, status]);

  if (!now) return null;
  const words = WAITED[now.request.path];
  if (now.state === 'sending')
    return (
      <div className={styles.notice} role="status">
        <p>{words?.sending}</p>
      </div>
    );
  return (
    <div className={styles.notice} role="alert">
      <p>{words?.failed}</p>
      {now.state === 'failed' ? (
        <Button
          kind="main"
          onClick={() => {
            setNow({ ...now, state: 'sending' });
            send(now.request);
          }}
        >
          আবার চেষ্টা করুন
        </Button>
      ) : null}
      <Button
        kind="text"
        onClick={() => {
          auth.gate.drop();
          setNow(undefined);
        }}
      >
        {now.state === 'failed' ? 'এখন নয়' : 'ঠিক আছে'}
      </Button>
    </div>
  );
}

const ASK: Record<Why, string> = {
  visit: 'ঘুরে আসা জেলা মনে রাখতে সাইন ইন করুন',
  send: 'পাঠাতে সাইন ইন করুন',
  points: 'সাপ্তাহিক তালিকায় নাম তুলতে সাইন ইন করুন',
  expired: 'আবার সাইন ইন করুন',
};

/** The small sheet that asks for an account at the moment one is needed, then lets things go on. */
function Ask() {
  const { auth } = useServices();
  const why = useSyncExternalStore(auth.gate.subscribe, auth.gate.open);
  const ref = useRef<HTMLDialogElement>(null);
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (why && ref.current && !ref.current.open) ref.current.showModal();
  }, [why]);
  // Going to another page (a new account, a forgotten password) closes the question.
  useEffect(() => () => auth.gate.answer(false), [auth, pathname]);
  if (!why) return null;
  return (
    <dialog
      ref={ref}
      className={styles.ask}
      aria-labelledby="ask"
      onClose={() => auth.gate.answer(false)}
    >
      <h2 id="ask">{ASK[why]}</h2>
      <SignInForm
        returnTo={{ path: pathname + search, scrollY: Math.round(window.scrollY) }}
        onDone={() => auth.gate.answer(true)}
      />
      <Button kind="text" onClick={() => auth.gate.answer(false)}>
        এখন নয়
      </Button>
    </dialog>
  );
}
