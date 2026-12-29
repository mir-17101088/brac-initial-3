// In place of something that is still on its way or can't come. It says which of the two, and never
// that something doesn't exist: nobody knows that before an answer has arrived.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { depth, useOnline } from '../../lib/shell/index.ts';
import { cx } from '../cx.ts';
import { Button } from './Button.tsx';
import styles from './Coming.module.css';
import { Title } from './Title.tsx';

/** After so long the page says that the line is slow, and the person can ask again. */
const SLOW = 8000;

export interface ComingProps {
  /** What is awaited, as the subject of a sentence: "এই কেন্দ্রের পাতা". */
  what: string;
  failed: boolean;
  again: () => void;
  /** Stands for the whole page: with a heading and a way back, which leads here if there is none. */
  up?: string;
  /** Without a line, in place of "it isn't kept on this phone". */
  why?: string;
}

export function Coming({ what, failed, again, up, why }: ComingProps) {
  const online = useOnline();
  const navigate = useNavigate();
  const [late, setLate] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => setLate(true), SLOW);
    return () => window.clearTimeout(timer);
  }, [tries]);

  if (!failed && !late) return <p className="small">{what} আসছে</p>;
  const offline = failed && !online;
  const title = offline ? 'ইন্টারনেট নেই' : failed ? `${what} আসেনি` : `${what} আসতে দেরি হচ্ছে`;
  const text = offline
    ? (why ?? `${what} এই ফোনে রাখা নেই। ইন্টারনেট এলে আবার চেষ্টা করুন।`)
    : 'লাইন দুর্বল, অথবা সার্ভার উত্তর দিচ্ছে না।';
  const retry = () => {
    setLate(false);
    setTries((n) => n + 1);
    again();
  };
  if (up === undefined)
    return (
      <div className={styles.part} role="status">
        <p>
          {title}। {text}
        </p>
        <Button kind="text" onClick={retry}>
          আবার চেষ্টা করুন
        </Button>
      </div>
    );
  return (
    <section className={cx('card', styles.page)}>
      <Title>{title}</Title>
      <p>{text}</p>
      <div className={styles.actions}>
        <Button kind="main" onClick={retry}>
          আবার চেষ্টা করুন
        </Button>
        <Button
          onClick={() => (depth() > 0 ? void navigate(-1) : void navigate(up, { replace: true }))}
        >
          ফিরে যান
        </Button>
      </div>
    </section>
  );
}
