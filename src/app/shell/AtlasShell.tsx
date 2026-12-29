// The app frame: one live map behind every page, the header, the floating bar with the five places,
// and the page itself, which scrolls over the map. On a computer the bar joins the header and the
// page sits on the left.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { atlasQueries, meQuery, useApiClient, useVisits } from '../../api/index.ts';
import { useAuth, useAuthState } from '../../auth/index.ts';
import { bn } from '../../lib/format/index.ts';
import { ringState } from '../../lib/game/ring.ts';
import { href, PATHS } from '../../lib/paths/index.ts';
import { setTheme, useResolvedTheme } from '../../lib/prefs/index.ts';
import {
  depth,
  getPageChrome,
  subscribePageChrome,
  useDock,
  useOnline,
  type ShellTab,
} from '../../lib/shell/index.ts';
import { AtlasProvider, useAtlas, type LoadLayer } from '../../ui/atlas/AtlasProvider.tsx';
import type { MapPoint } from '../../ui/atlas/types.ts';
import { cx } from '../../ui/cx.ts';
import { GameRing } from '../../ui/kit/GameRing.tsx';
import { Icon, type IconName } from '../../ui/kit/Icon.tsx';
import { Logo } from '../../ui/kit/Logo.tsx';
import { useGoBack } from '../navigation.tsx';
import { useBootDone } from './BootSkeleton.tsx';
import { useShellHandle } from './handle.ts';
import styles from './AtlasShell.module.css';

/** Phones show the first five; a computer has a search field in the header, so there `me` replaces `find`. */
const TABS: readonly { id: ShellTab; to: string; label: string; icon: IconName }[] = [
  { id: 'home', to: href.home(), label: 'হোম', icon: 'home' },
  { id: 'map', to: href.map(), label: 'মানচিত্র', icon: 'map' },
  { id: 'play', to: href.play(), label: 'খেলা', icon: 'ask' },
  { id: 'route', to: href.route(), label: 'পথ', icon: 'route' },
  { id: 'find', to: href.find(), label: 'খুঁজুন', icon: 'search' },
  { id: 'me', to: href.me(), label: 'আমার দেখা', icon: 'foot' },
];

/** On the search page already: the bar item and the header field put the cursor in its field. */
function toField(e: React.MouseEvent): void {
  const field = document.querySelector<HTMLInputElement>('main input');
  if (!field) return;
  e.preventDefault();
  window.scrollTo({ top: 0 });
  field.focus({ preventScroll: true });
}

function layers(client: QueryClient): LoadLayer {
  return ((name) =>
    client.fetchQuery<unknown>(
      name === 'travel' ? atlasQueries.network() : atlasQueries.mapFile(name),
    )) as LoadLayer;
}

/** Once the lights are on and the phone is idle: fetch the other pages and the road map ahead. */
function useHeadStart(ready: boolean, client: QueryClient, pages: () => void): void {
  useEffect(() => {
    if (!ready || document.documentElement.classList.contains('lite')) return;
    const idle = (f: () => void) => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(f);
      else setTimeout(f, 200);
    };
    const timer = window.setTimeout(() => {
      idle(() => {
        pages();
        void client
          .prefetchQuery(atlasQueries.mapFile('base'))
          .then(() => idle(() => void client.prefetchQuery(atlasQueries.network())));
      });
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [ready, client, pages]);
}

export function AtlasShell({ warm }: { warm: () => void }) {
  useBootDone();
  const api = useApiClient();
  const client = useQueryClient();
  const atlas = useQuery(atlasQueries.atlas(api));
  const points = useQuery(atlasQueries.points(api));
  const districts = useMemo(
    () =>
      atlas.data?.districts.map((d) => ({
        id: d.id,
        name: d.name,
        outline: d.outline,
        label: d.label,
        total: d.point_total,
      })),
    [atlas.data],
  );
  const lights = useMemo(
    () =>
      points.data?.rows.map(([id, district, type, x, y, approx]): MapPoint => ({
        id: String(id),
        district: String(district),
        type: String(type),
        x: Number(x),
        y: Number(y),
        approx: approx === 1,
      })),
    [points.data],
  );
  const [loadLayer] = useState(() => layers(client));
  useHeadStart(!!lights && !!districts, client, warm);
  const chrome = useSyncExternalStore(subscribePageChrome, getPageChrome);
  const handle = useShellHandle();
  const opened = useOpened();
  /** At the very end of the page, where the bar is always tall. */
  const end = useRef<HTMLElement>(null);

  return (
    <AtlasProvider districts={districts} points={lights} loadLayer={loadLayer}>
      <a className={styles.skip} href="#main">
        মূল লেখায় যান
      </a>
      <Header
        title={chrome.titleSeen && !handle.keepTitle ? undefined : (chrome.title ?? handle.title)}
        root={!!handle.root && !opened}
        up={chrome.up ?? handle.up ?? '/'}
        tab={handle.tab}
      />
      {chrome.bar === false ? null : <Bar tab={handle.tab} end={end} />}
      <OfflineStrip />
      <MapNote
        failed={atlas.isError || points.isError}
        retry={() => {
          if (atlas.isError) void atlas.refetch();
          if (points.isError) void points.refetch();
        }}
      />
      <main
        id="main"
        tabIndex={-1}
        className={cx(styles.page, chrome.bar === false && styles.bare)}
      >
        <Outlet />
        <i ref={end} className={styles.last} aria-hidden="true" />
      </main>
    </AtlasProvider>
  );
}

/**
 * The map or the journey, opened on a place from another page (a district, a search): the header
 * shows the way back instead of the logo. Opened from the bar they are main screens.
 */
function useOpened(): boolean {
  const [, page, place] = useLocation().pathname.split('/');
  const now = { page, opened: !!place && depth() > 0 };
  const [first, setFirst] = useState(now);
  if (first.page !== page) setFirst(now);
  return !!place && (first.page === page ? first : now).opened;
}

/** Has the page moved up under the header? Watched without a scroll listener. */
function useScrolled(): [React.RefObject<HTMLDivElement | null>, boolean] {
  const mark = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!mark.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setScrolled(!e?.isIntersecting));
    io.observe(mark.current);
    return () => io.disconnect();
  }, []);
  return [mark, scrolled];
}

function Header({
  title,
  root,
  up,
  tab,
}: {
  title: string | undefined;
  root: boolean;
  up: string;
  tab: ShellTab | undefined;
}) {
  const [mark, scrolled] = useScrolled();
  const back = useGoBack(up);
  const dark = useResolvedTheme() === 'dark';
  const auth = useAuth();
  const guest = useAuthState().status === 'signed-out' && auth.guest;
  return (
    <>
      <div ref={mark} className={styles.mark} />
      <header className={cx(styles.header, scrolled && styles.solid)}>
        <Link
          to={href.home()}
          aria-label="ব্র্যাক, হোমে যান"
          className={cx(styles.logo, !root && styles.wide)}
        >
          <Logo />
        </Link>
        {root ? null : (
          <button
            type="button"
            className={cx(styles.back, tab === 'me' && styles.narrow)}
            aria-label="ফিরে যান"
            onClick={back}
          >
            <Icon name="back" />
          </button>
        )}
        {title && tab !== 'home' ? <p className={styles.title}>{title}</p> : null}
        <div className={styles.end}>
          <Link
            to={href.find()}
            state={{ focus: true }}
            className={styles.find}
            aria-current={tab === 'find' ? 'page' : undefined}
            onClick={tab === 'find' ? toField : undefined}
          >
            <Icon name="search" />
            <span>জেলা, কেন্দ্র বা কোড</span>
          </Link>
          {root && !guest ? <Visits /> : null}
          <button
            type="button"
            className={cx(styles.theme, !(root && guest) && styles.wide)}
            aria-label={dark ? 'দিনের রঙে দেখুন' : 'রাতের রঙে দেখুন'}
            onClick={() => setTheme(dark ? 'light' : 'dark')}
          >
            <Icon key={String(dark)} name={dark ? 'sun' : 'moon'} />
          </button>
          <Account guest={guest} wide={!root} />
        </div>
      </header>
    </>
  );
}

/** First letters of the first two names, without short titles such as মো. or ডা. */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => w && !w.endsWith('.'))
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join(' ');

/** "Sign in" for a guest, the person's initials otherwise. */
function Account({ guest, wide }: { guest: boolean; wide: boolean }) {
  const { data } = useQuery({ ...meQuery(useApiClient()), enabled: !guest });
  const { pathname, search } = useLocation();
  if (guest)
    return (
      <Link
        to={PATHS.signin}
        state={{ returnTo: { path: pathname + search, scrollY: 0 } }}
        className={cx(styles.visits, styles.account, wide && styles.wide)}
      >
        সাইন ইন
      </Link>
    );
  return (
    <Link
      to={PATHS.account}
      aria-label="আমার অ্যাকাউন্ট"
      className={cx(styles.visits, styles.account, wide && styles.wide)}
    >
      {data ? initials(data.user.name) : <Icon name="person" size={20} />}
    </Link>
  );
}

/** The number the header showed last, so that only a new stamp makes it move. */
let shown: number | undefined;

function Count({ n }: { n: number }) {
  const [more] = useState(() => shown !== undefined && n > shown);
  useEffect(() => {
    shown = n;
  }, [n]);
  return <b className={cx(more && styles.more)}>{bn(n)}</b>;
}

/** Districts I have been to. Phones only: on a computer it is one of the places in the bar. */
function Visits() {
  const n = useVisits().seen?.size;
  return (
    <Link
      to={href.me()}
      className={styles.visits}
      aria-label={n === undefined ? 'আমার দেখা' : `আমার দেখা, ${bn(n)}টি জেলা`}
    >
      <Icon name="foot" size={20} />
      {n === undefined ? null : (
        <span>
          <Count key={n} n={n} />
          /৬৪
        </span>
      )}
    </Link>
  );
}

/** The floating bar on phones; on a computer the same links stand in the header. */
function Bar({
  tab,
  end,
}: {
  tab: ShellTab | undefined;
  end: React.RefObject<HTMLElement | null>;
}) {
  const ring = ringState(useQuery(atlasQueries.today(useApiClient())).data);
  const dock = useRef<HTMLDivElement>(null);
  useDock(dock, end, useLocation().pathname);
  const now = tab === 'me' ? -1 : TABS.findIndex((t) => t.id === tab);
  /** Where the mark stands. On a page outside the bar it fades out where it was. */
  const [at, setAt] = useState(Math.max(0, now));
  if (now >= 0 && now !== at) setAt(now);
  return (
    <div ref={dock} className={styles.dock} data-bar>
      <i className={styles.fade} aria-hidden="true" />
      <nav aria-label="মূল পাতা">
        <i className={styles.low} aria-hidden="true" />
        <i className={styles.high} aria-hidden="true" />
        <i
          className={cx(styles.spot, (now < 0 || tab === 'play') && styles.none)}
          style={{ transform: `translateX(${at * 100}%)` }}
          aria-hidden="true"
        >
          <i />
        </i>
        {TABS.map((t) => (
          <Link
            key={t.id}
            to={t.to}
            aria-current={t.id === tab ? 'page' : undefined}
            className={cx(t.id === 'me' && styles.wide, t.id === 'find' && styles.narrow)}
            onClick={(e) => {
              if (t.id !== tab) return;
              if (tab === 'find') toField(e);
              else window.scrollTo({ top: 0 });
            }}
          >
            <span className={styles.icon}>
              {t.id === 'play' ? (
                <GameRing ring={ring} size={32} chosen={tab === 'play'} />
              ) : (
                <Icon name={t.icon} />
              )}
            </span>
            <span className={styles.label}>{t.label}</span>
            {t.id === 'play' && ring.label ? <span className="vh">, {ring.label}</span> : null}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function OfflineStrip() {
  if (useOnline()) return null;
  return (
    <p className={styles.offline} role="status">
      ইন্টারনেট নেই। আগে দেখা পাতাগুলো দেখা যাবে।
    </p>
  );
}

/** Says so when the lights are late or didn't come; everything below the map keeps working. */
function MapNote({ failed, retry }: { failed: boolean; retry: () => void }) {
  const { lit } = useAtlas();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (lit) return;
    const timer = window.setTimeout(() => setLate(true), 6000);
    return () => window.clearTimeout(timer);
  }, [lit]);
  if (lit || (!late && !failed)) return null;
  return (
    <div className={styles.note} role="status">
      {failed ? (
        <>
          মানচিত্র আসেনি।{' '}
          <button type="button" className="link" onClick={retry}>
            আবার চেষ্টা করুন
          </button>
        </>
      ) : (
        'মানচিত্র আসতে দেরি হচ্ছে।'
      )}
    </div>
  );
}
