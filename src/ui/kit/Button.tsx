import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cx } from '../cx.ts';
import styles from './Button.module.css';
import { Icon, type IconName } from './Icon.tsx';

export interface ButtonProps {
  /** `main`: the one magenta button of a screen. `plain`: outlined. `text`: a 44px text link. */
  kind?: 'main' | 'plain' | 'text';
  /** A link when set, otherwise a button. Outside links open in a new tab. */
  to?: string;
  /** Handed to the page that the link opens (React Router's location.state). */
  state?: unknown;
  onClick?: () => void;
  icon?: IconName;
  disabled?: boolean;
  /** Fill the row. */
  wide?: boolean;
  expanded?: boolean;
  children: ReactNode;
}

export function Button({
  kind = 'plain',
  to,
  state,
  onClick,
  icon,
  disabled = false,
  wide = false,
  expanded,
  children,
}: ButtonProps) {
  const cls = cx(styles.button, styles[kind], wide && styles.wide);
  const body = (
    <>
      {icon ? <Icon name={icon} size={20} /> : null}
      <span>{children}</span>
    </>
  );
  if (to?.startsWith('http'))
    return (
      <a className={cls} href={to} target="_blank" rel="noreferrer">
        {body}
      </a>
    );
  if (to !== undefined)
    return (
      <Link className={cls} to={to} state={state} onClick={onClick}>
        {body}
      </Link>
    );
  return (
    <button
      type="button"
      className={cls}
      onClick={onClick}
      disabled={disabled}
      aria-expanded={expanded}
    >
      {body}
    </button>
  );
}
