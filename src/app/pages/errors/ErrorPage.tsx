// Page-level errors: not found, not allowed, offline and "something broke".
import { useEffect, type ReactNode } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { HOME_PHOTO } from '../../../lib/home-photo.ts';
import { href } from '../../../lib/paths/index.ts';
import { useOnline } from '../../../lib/shell/index.ts';
import { useStage } from '../../../ui/atlas/AtlasProvider.tsx';
import type { Scene } from '../../../ui/atlas/types.ts';
import { cx } from '../../../ui/cx.ts';
import { Button } from '../../../ui/kit/Button.tsx';
import { isMissing, reloadOnce } from '../../offline/missing.ts';
import { useBootDone } from '../../shell/BootSkeleton.tsx';
import styles from './ErrorPage.module.css';

export function ErrorPage({
  title,
  body,
  children,
}: {
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  useBootDone();
  return (
    <section className={cx('card', styles.page)}>
      <h1 tabIndex={-1}>{title}</h1>
      {body ? <p>{body}</p> : null}
      {children ? <div className={styles.actions}>{children}</div> : null}
    </section>
  );
}

const home = (
  <Button kind="main" to={href.home()}>
    হোমে ফিরুন
  </Button>
);

const NotFound = () => (
  <ErrorPage title="পাতাটি পাওয়া যায়নি" body="ঠিকানাটি বদলে গেছে, অথবা ভুল লেখা হয়েছে।">
    {home}
  </ErrorPage>
);

const country: Scene = { labels: 'none', soft: 0.6 };
/** The page for an address that leads nowhere: the country above, the card below it. */
export function NotFoundPage() {
  useStage({ size: 'band', photo: HOME_PHOTO, scene: country });
  return <NotFound />;
}

/** errorElement for every route and the root. */
export const RouteError = () => <Problem error={useRouteError()} />;

/** What went wrong with a page, in a few words, and the ways on. */
export function Problem({ error }: { error: unknown }) {
  const online = useOnline();
  const missing = isMissing(error);
  useEffect(() => {
    // The line is back, but the page's code is remembered as missing: the app loads again, once.
    if (online) reloadOnce(error);
  }, [online, error]);
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  if (isRouteErrorResponse(error) && error.status === 403)
    return <ErrorPage title="এই অংশ দেখার অনুমতি আপনার নেই">{home}</ErrorPage>;
  const [title, body] = !missing
    ? ['কিছু একটা ভুল হয়েছে', 'একটু পরে আবার চেষ্টা করুন।']
    : online
      ? ['পাতাটি নামানো যায়নি', 'ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।']
      : ['ইন্টারনেট নেই', 'পাতাটি এই ফোনে রাখা নেই। ইন্টারনেট এলে আবার চেষ্টা করুন।'];
  return (
    <ErrorPage title={title} body={body}>
      <Button onClick={() => window.location.reload()}>আবার চেষ্টা করুন</Button>
      {home}
    </ErrorPage>
  );
}
