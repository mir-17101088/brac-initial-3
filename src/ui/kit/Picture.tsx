import styles from './Picture.module.css';

export interface PictureProps {
  /** Path without size or extension, as in Photo.src. */
  src: string;
  /** Height over width of the frame, in percent. */
  ratio: number;
  alt?: string;
}

/** A photo that fills a frame of fixed shape, so nothing jumps while it loads. */
export function Picture({ src, ratio, alt = '' }: PictureProps) {
  return (
    <span className={styles.frame} style={{ paddingBottom: `${ratio}%` }}>
      <img
        src={`${src}-600.webp`}
        srcSet={`${src}-600.webp 600w, ${src}.webp 1200w`}
        sizes="(min-width: 1024px) 520px, 92vw"
        alt={alt}
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}
