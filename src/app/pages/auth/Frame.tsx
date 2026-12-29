// The sign-in pages: the home photo, one glass card with one task, a way back.
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { HOME_PHOTO } from '../../../lib/home-photo.ts';
import { PATHS } from '../../../lib/paths/index.ts';
import { Backdrop } from '../../../ui/atlas/Backdrop.tsx';
import { Icon } from '../../../ui/kit/Icon.tsx';
import { Logo } from '../../../ui/kit/Logo.tsx';
import { useBootDone } from '../../shell/BootSkeleton.tsx';
import styles from './Auth.module.css';

export const DEMO = import.meta.env.VITE_AUTH_ADAPTER === 'mock' || import.meta.env.MODE === 'test';

export function Frame({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  useBootDone();
  const navigate = useNavigate();
  const back = () =>
    void ((window.history.state as { idx?: number } | null)?.idx
      ? navigate(-1)
      : navigate(PATHS.home));
  return (
    <div className={styles.page}>
      <div className={styles.behind}>
        <Backdrop src={HOME_PHOTO} />
      </div>
      <header className={styles.top}>
        <button type="button" onClick={back} aria-label="ফিরে যান">
          <Icon name="back" size={20} />
        </button>
        <Logo width={88} />
      </header>
      <main id="main" tabIndex={-1} className={styles.card}>
        <h1>{title}</h1>
        {intro ? <p>{intro}</p> : null}
        {children}
        {DEMO ? (
          <p className={styles.demo}>
            এটি নমুনা। আসল পাসওয়ার্ড লিখবেন না। যা লিখবেন, তা শুধু এই ফোনেই থাকে।
          </p>
        ) : null}
      </main>
    </div>
  );
}
