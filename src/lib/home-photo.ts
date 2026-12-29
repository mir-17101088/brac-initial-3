import lights from './photo-light.json';

/** A placeholder until BRAC sends its own picture. index.html draws it before the app starts. */
export const HOME_PHOTO = '/photos/hero_82';

const LIGHTS: Record<string, readonly string[] | undefined> = lights;

/**
 * The two colours that shine behind the cards while a photo is open ("r, g, b", worked out by
 * scripts/mist.py). Without a photo, or for one that was never prepared, it is the home photo's
 * light: colour only, so it says nothing about the place.
 */
export const lightOf = (photo = HOME_PHOTO): readonly string[] =>
  LIGHTS[photo] ?? LIGHTS[HOME_PHOTO]!;
