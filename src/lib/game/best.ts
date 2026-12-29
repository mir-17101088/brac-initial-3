// Personal bests of the short games. They stay on this phone, each account's apart, and never enter
// the weekly list.
import { readMine, writeMine } from '../storage/mine.ts';

const KEY = 'bd.game.best';
/** `dash`: districts found in 60 seconds. `far`: average km off over five roads (lower is better). `quiz`: right answers of ten. */
export interface Best {
  dash?: number;
  far?: number;
  quiz?: number;
}

export function readBest(): Best {
  const v = (readMine(KEY) ?? {}) as Best;
  return {
    ...(typeof v.dash === 'number' ? { dash: v.dash } : {}),
    ...(typeof v.far === 'number' ? { far: v.far } : {}),
    ...(typeof v.quiz === 'number' ? { quiz: v.quiz } : {}),
  };
}

/** Keeps the score if it beats the old one; says whether it did. */
export function keepBest(game: keyof Best, score: number): boolean {
  const best = readBest();
  const old = best[game];
  if (old !== undefined && (game === 'far' ? score >= old : score <= old)) return false;
  writeMine(KEY, { ...best, [game]: score });
  return true;
}
