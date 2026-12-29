// One BRAC centre, chosen on a map or in a list: what it is, where it lies, and three ways on.
import type { ReactNode } from 'react';
import { href } from '../../lib/paths/index.ts';
import { Button } from './Button.tsx';
import { Icon } from './Icon.tsx';
import styles from './Centre.module.css';

export interface CentreCardProps {
  id: string;
  /** In English, as BRAC's list has it; undefined while it loads. */
  name: string | undefined;
  /** Kind and area, in Bangla. */
  about: string;
  /** Where it lies on a journey, or how far away it is. */
  note?: ReactNode;
  /** Link to the way there. */
  way: string;
  /** Google Maps; left out when the exact place isn't known. */
  maps?: string | undefined;
  onClose: () => void;
}

export function CentreCard({ id, name, about, note, way, maps, onClose }: CentreCardProps) {
  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <div aria-live="polite">
          <h2 lang="en">{name ?? ' '}</h2>
          <p className="small">{about}</p>
          {note ? <p className="small">{note}</p> : null}
        </div>
        <button type="button" aria-label="বাছাই তুলে দিন" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <Button kind="main" wide to={href.office(id)}>
        বিস্তারিত দেখুন
      </Button>
      <div className={styles.acts}>
        <Button kind="text" icon="route" to={way}>
          এখানে যাওয়ার পথ
        </Button>
        {maps ? (
          <Button kind="text" to={maps}>
            গুগল ম্যাপ
          </Button>
        ) : null}
      </div>
    </div>
  );
}
