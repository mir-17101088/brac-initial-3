import styles from './MapCredit.module.css';

/** Rivers, roads and railways come from OpenStreetMap, whose licence asks for this line on the map. */
export function MapCredit() {
  return (
    <p className={styles.credit}>
      মানচিত্রের তথ্য: ©{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        OpenStreetMap
      </a>
    </p>
  );
}
