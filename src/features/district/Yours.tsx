// My part of a district page (sections 13 to 15): its stamp, a private note, stories and corrections,
// and where to go next.
import { Link } from 'react-router';
import { useAtlasIndex, type AtlasDistrict } from '../../api/index.ts';
import { useNote } from '../../lib/notes.ts';
import { href } from '../../lib/paths/index.ts';
import { Shape } from '../../ui/atlas/Shape.tsx';
import { Stamp } from '../../ui/atlas/Stamp.tsx';
import { Button } from '../../ui/kit/Button.tsx';
import styles from './District.module.css';

interface YoursProps {
  d: AtlasDistrict;
  been: boolean;
  /** My posting district. */
  own: boolean;
  /** Marked just now: the stamp lands. */
  fresh: boolean;
}

export function Yours({ d, been, own, fresh }: YoursProps) {
  const all = useAtlasIndex();
  const [note, setNote] = useNote(d.id);
  return (
    <>
      {been ? (
        <section className={styles.stamp}>
          <Stamp mark={d.mark} size={112} fresh={fresh} />
          <div>
            <p className={styles.kept}>
              {own ? 'এটি আপনার নিজের জেলা' : 'যেসব জেলায় গিয়েছেন, তার তালিকায় আছে'}
            </p>
            {own ? <p>তাই সিলটি প্রথম দিন থেকেই আছে।</p> : null}
          </div>
        </section>
      ) : null}

      <section>
        <h3>
          <label htmlFor="note">আমার নোট</label>
        </h3>
        <textarea
          id="note"
          className={styles.note}
          rows={3}
          value={note}
          placeholder="কার সঙ্গে দেখা হলো, কী মনে রাখবেন"
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
        <p className="small">নোট শুধু এই ফোনে থাকে।</p>
      </section>
      <section>
        <h3>ছবি ও গল্প</h3>
        <p>এই জেলার ছবি বা গল্প থাকলে সহকর্মীদের দেখান।</p>
        <div className={styles.links}>
          <Button kind="text" to={href.share(d.slug)}>
            ছবি বা গল্প দিন
          </Button>
          <Button kind="text" to={href.stories(d.slug)}>
            গল্প দেখুন
          </Button>
          <Button kind="text" to={href.contribute(d.slug)}>
            ভুল বা নতুন তথ্য জানান
          </Button>
        </div>
      </section>
      <section>
        <h3>পাশের জেলা</h3>
        <ul className={styles.neighbours}>
          {d.neighbours.map((id) => {
            const n = all?.byId.get(id);
            return n ? (
              <li key={id}>
                <Link to={href.district(n.slug)}>
                  <Shape mark={n.mark} size={56} />
                  {n.name}
                </Link>
              </li>
            ) : null;
          })}
        </ul>
      </section>
    </>
  );
}
