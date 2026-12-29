// The five-part ring that stands for today's game, in the bar, on home and in the hub.

/** The parts of a GameRound the ring needs (this folder may not import the API types). */
export interface RoundLike {
  status: 'open' | 'solved' | 'missed';
  /** 5 while only the first clue is open, 1 at the last clue. */
  points_now: number;
  wrong: readonly string[];
}
export interface RingState {
  /** How many of the five arcs are amber. */
  arcs: number;
  state: 'fresh' | 'open' | 'solved' | 'missed';
  /** Read aloud with the link. */
  label: string;
}

/** The clue the player is on, 1 to 5. */
export const clueNumber = (r: RoundLike): number => (r.status === 'open' ? 6 - r.points_now : 5);

export function ringState(r: RoundLike | undefined): RingState {
  if (!r) return { arcs: 0, state: 'open', label: '' };
  if (r.status === 'solved') return { arcs: 5, state: 'solved', label: 'আজকের খেলা শেষ' };
  if (r.status === 'missed') return { arcs: 0, state: 'missed', label: 'আজকের খেলা শেষ' };
  if (r.points_now >= 5) return { arcs: 0, state: 'fresh', label: 'আজকের খেলা বাকি' };
  return { arcs: clueNumber(r), state: 'open', label: 'আজকের খেলা চলছে' };
}
