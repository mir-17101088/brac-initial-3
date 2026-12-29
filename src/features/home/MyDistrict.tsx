import { useAtlasIndex, useMyDistrict } from '../../api/index.ts';
import { count } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { DistrictPicture } from '../../ui/atlas/DistrictPicture.tsx';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Link } from 'react-router';
import styles from './Home.module.css';

export function MyDistrict() {
  const d = useMyDistrict();
  // The profile is there before any page (SessionLayout), the names of the districts may not be.
  const known = !!useAtlasIndex();
  if (!known) return <section className={cx(styles.waiting, 'card')} aria-hidden="true" />;
  if (!d)
    return (
      <section className={cx(styles.mine, 'card')}>
        <div>
          <h2>আপনার জেলা কোনটি?</h2>
          <Button kind="text" to={href.find()}>
            জেলা খুঁজুন
          </Button>
        </div>
      </section>
    );
  return (
    <section className={cx(styles.mine, 'card')} aria-labelledby="mine">
      <Link
        to={href.district(d.slug)}
        className={styles.minePicture}
        tabIndex={-1}
        aria-hidden="true"
      >
        <DistrictPicture id={d.id} photo={d.picture?.src} width={128} height={117} mine />
      </Link>
      <div>
        <h2 id="mine">
          <Link to={href.district(d.slug)}>
            আমার জেলা <br />
            {d.name}
          </Link>
        </h2>
        <p className="small">
          {count(d.point_total)} কেন্দ্র
          {d.upazila_count ? `, ${count(d.upazila_count)} উপজেলা` : ''}
        </p>
      </div>
      <div className={styles.mineLinks}>
        <Button icon="building" to={href.offices(d.slug)}>
          কেন্দ্র
        </Button>
        <Button icon="route" to={href.route(undefined, d.slug)}>
          পথ
        </Button>
        <Button icon="phone" to={href.district(d.slug, 'visit')}>
          জরুরি
        </Button>
      </div>
    </section>
  );
}
