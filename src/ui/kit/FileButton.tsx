import type { ReactNode } from 'react';
import { cx } from '../cx.ts';
import button from './Button.module.css';
import styles from './FileButton.module.css';
import { Icon } from './Icon.tsx';

/** A button that opens the phone's camera or gallery. The input lies in it, so keys and screen readers find it. */
export function FileButton({
  kind = 'plain',
  accept = 'image/*',
  busy = false,
  many = true,
  onFiles,
  children,
}: {
  kind?: 'main' | 'plain';
  accept?: string;
  busy?: boolean;
  many?: boolean;
  onFiles: (files: File[]) => void;
  children: ReactNode;
}) {
  return (
    <label className={cx(button.button, button[kind], button.wide, styles.file)}>
      <input
        type="file"
        accept={accept}
        multiple={many}
        className="vh"
        disabled={busy}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = ''; // the same photo can be chosen again
          if (files.length) onFiles(files);
        }}
      />
      <Icon name="plus" size={20} />
      <span>{busy ? 'ছবি ছোট করা হচ্ছে' : children}</span>
    </label>
  );
}
