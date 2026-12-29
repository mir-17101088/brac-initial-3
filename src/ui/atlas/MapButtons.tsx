import { Icon } from '../kit/Icon.tsx';
import { StageTools, useAtlas } from './AtlasProvider.tsx';
import styles from './MapButtons.module.css';

/** Zoom buttons, for people who don't pinch and for the keyboard. */
export function MapButtons() {
  const { engine } = useAtlas();
  return (
    <StageTools>
      <div className={styles.group} role="group" aria-label="মানচিত্র বড় বা ছোট করুন">
        <button type="button" aria-label="বড় করুন" onClick={() => engine?.zoom(1.8)}>
          <Icon name="plus" />
        </button>
        <button type="button" aria-label="ছোট করুন" onClick={() => engine?.zoom(1 / 1.8)}>
          <Icon name="minus" />
        </button>
      </div>
    </StageTools>
  );
}
