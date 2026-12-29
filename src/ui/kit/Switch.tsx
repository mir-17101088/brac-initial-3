import type { ReactNode } from 'react';
import styles from './Switch.module.css';

/** One setting, on or off, applied at once. */
export function Switch({
  on,
  onChange,
  disabled = false,
  children,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      className={styles.switch}
      onClick={() => onChange(!on)}
    >
      <span>{children}</span>
      <i aria-hidden="true" />
    </button>
  );
}
