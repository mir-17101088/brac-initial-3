import { useEffect, useRef, useState } from 'react';
import { Button } from './Button.tsx';
import styles from './Confirm.module.css';

/**
 * A button for what can't be undone: it asks once more, in its own place, before it does anything.
 */
export function Confirm({
  children,
  ask,
  yes,
  onYes,
  kind = 'text',
}: {
  /** On the first button, "এই ছবি মুছুন". */
  children: string;
  /** What will be gone. */
  ask: string;
  /** On the second button, the deed again: "মুছে ফেলুন". */
  yes: string;
  onYes: () => void;
  kind?: 'plain' | 'text';
}) {
  const [asking, setAsking] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // The question takes the place of the pressed button, and the focus with it.
  useEffect(() => {
    if (asking) box.current?.focus({ preventScroll: true });
  }, [asking]);
  if (!asking)
    return (
      <Button kind={kind} wide={kind === 'plain'} onClick={() => setAsking(true)}>
        {children}
      </Button>
    );
  return (
    <div ref={box} className={styles.ask} role="group" aria-label={ask} tabIndex={-1}>
      <p>{ask}</p>
      <div>
        <Button
          onClick={() => {
            setAsking(false);
            onYes();
          }}
        >
          {yes}
        </Button>
        <Button kind="text" onClick={() => setAsking(false)}>
          থাক
        </Button>
      </div>
    </div>
  );
}
