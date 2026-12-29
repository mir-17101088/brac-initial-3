import type { ReactNode } from 'react';
import styles from './Fold.module.css';

/** A titled row that opens. Several under each other make a list with hairlines. */
export function Fold({
  title,
  children,
  open = false,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details className={styles.fold} open={open}>
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  );
}
