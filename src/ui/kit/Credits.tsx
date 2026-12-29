import styles from './Credits.module.css';

export interface CreditRow {
  name: string;
  credit: string;
  /** A borrowed picture that BRAC's own will replace. */
  sample: boolean;
}

/** Who took the photos: one line for one photo, a fold for several. */
export function Credits({ rows }: { rows: readonly CreditRow[] }) {
  if (!rows.length) return null;
  const label = rows.some((r) => r.sample) ? 'নমুনা ছবি' : 'ছবি';
  if (rows.length === 1) return <p className={styles.one}>{`${label}: ${rows[0]!.credit}`}</p>;
  return (
    <details className={styles.fold}>
      <summary>ছবির সূত্র</summary>
      <ul>
        {rows.map((r) => (
          <li key={r.name + r.credit}>
            {r.name}: {r.sample ? 'নমুনা ছবি, ' : ''}
            {r.credit}
          </li>
        ))}
      </ul>
    </details>
  );
}
