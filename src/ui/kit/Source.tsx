import { asOf, type Fact } from '../../lib/brac-facts.ts';
import styles from './Source.module.css';

const once = (list: readonly (string | null)[]) => [...new Set(list.filter((x) => x))];

export function SourceLink({ source, url }: { source: string; url: string }) {
  return (
    <a
      className={styles.link}
      href={url}
      target="_blank"
      rel="noreferrer"
      lang={/^[A-Z]/.test(source) ? 'en' : undefined}
    >
      {source}
    </a>
  );
}

/** Year and source under what BRAC says about itself, each named once however many facts share it. */
export function Source({ of }: { of: readonly Fact[] }) {
  const urls = new Map(of.map((f) => [f.source, f.url]));
  return (
    <p className="small">
      {once(of.map(asOf)).map((year) => `${year}। `)}
      সূত্র:{' '}
      {[...urls].map(([source, url], i) => (
        <span key={source}>
          {i ? '; ' : ''}
          <SourceLink source={source} url={url} />
        </span>
      ))}
    </p>
  );
}
