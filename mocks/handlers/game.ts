// The daily clue game and the weekly list (api/paths/atlas.yaml, /game). The reference for the real
// back end: the rules, what each reply contains and the weekly reset are all here.
import type { Schema } from '../../src/api/types.ts';
import { freshSeed } from '../../src/lib/game/random.ts';
import { litArea, schedule } from '../../src/lib/game/schedule.ts';
import { json, MockProblem, readJson, route } from '../core/kit.ts';
import { invalid, must } from '../db/atlas-files.ts';
import { db } from '../db/index.ts';
import { keep, mine, type Play } from '../db/mine.ts';

type Atlas = Schema<'Atlas'>;
type Round = Schema<'GameRound'>;
type Board = Schema<'GameBoard'>;
type Source = { title: string; url: string } | null;
/** The clue bank (data-pipeline/game/build-clues.ts). The back end can import this file as it is. */
interface Bank {
  daily_sets: number;
  districts: {
    district_id: string;
    clues: { text: string }[];
    facts: { text: string; source: Source }[];
    sets: number[][];
  }[];
}

const DAY = 86_400_000;
/** Days since 1970 in Dhaka (UTC+6): the round changes at midnight there. */
const today = () => Math.floor((Date.now() + 6 * 3_600_000) / DAY);
const isoDay = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
/** The Sunday that starts the week of day n (day 3 was Sunday 4 January 1970). */
const sunday = (n: number) => n - ((((n - 3) % 7) + 7) % 7);

const fresh = (): Play => ({ step: 0, wrong: [], status: 'open', points: 0 });

/** The first day of the schedule: 1 January 2026. */
const FIRST_DAY = 20_454;
/** Who knows this knows every answer to come: the real server takes a long random one of its own. */
const SECRET = 'demo';

const PRACTICE_KEY = 'bd.demo.game';
let practiceSeed = '';
/** Each player has a practice order of their own; on a real server it is stored with the account. */
function practiceSecret(): string {
  try {
    practiceSeed ||= localStorage.getItem(PRACTICE_KEY) ?? '';
    if (!practiceSeed) localStorage.setItem(PRACTICE_KEY, (practiceSeed = freshSeed()));
  } catch {
    practiceSeed ||= freshSeed();
  }
  return practiceSeed;
}
const orders = new Map<string, ReturnType<typeof schedule>>();

interface Asked {
  district_id: string;
  clues: string[];
  fact: string;
}
/**
 * Round ids: `d<day>` for the daily round, `p<n>` for the nth practice round. A day that has not come
 * yet does not exist: guessing at it would tell its answer. Yesterday can be finished, not begun.
 */
async function askedIn(id: string): Promise<Asked> {
  const bank = await must<Bank>('clue-bank.json');
  const m = /^([dp])(\d+)$/.exec(id);
  const n = Number(m?.[2]);
  const daily = m?.[1] === 'd';
  const begun = !!mine().rounds[id];
  if (!m || (daily ? n !== today() && !(n === today() - 1 && begun) : !begun))
    throw new MockProblem(404, 'not_found');
  const ids = bank.districts.map((d) => d.district_id);
  const secret = daily ? SECRET : practiceSecret();
  const turn = daily ? n - FIRST_DAY : n - 1;
  const order = orders.get(secret) ?? schedule(ids, secret);
  orders.set(secret, order);
  const cycle = Math.floor(turn / ids.length);
  const answer = order(cycle)[turn % ids.length]!;
  const d = bank.districts.find((x) => x.district_id === answer)!;
  // Practice has sets of its own, so that it never gives a daily round away.
  const sets = daily ? d.sets.slice(0, bank.daily_sets) : d.sets.slice(bank.daily_sets);
  return {
    district_id: answer,
    clues: sets[cycle % sets.length]!.map((i) => d.clues[i]!.text),
    fact: d.facts[cycle % d.facts.length]!.text,
  };
}
async function roundOf(id: string): Promise<Round> {
  const [atlas, asked] = await Promise.all([must<Atlas>('atlas.json'), askedIn(id)]);
  const p = mine().rounds[id] ?? fresh();
  const over = p.status !== 'open';
  const outline = atlas.districts.find((d) => d.id === asked.district_id)!.mark;
  const spots = atlas.districts.map((d) => ({ id: d.id, x: d.label[0]!, y: d.label[1]! }));
  return {
    id,
    kind: id.startsWith('d') ? 'daily' : 'practice',
    date: isoDay(today()),
    clues: asked.clues.slice(0, over ? 4 : p.step + 1),
    clue_count: 5,
    points_now: over ? 0 : 5 - p.step,
    area: over
      ? [asked.district_id]
      : litArea(spots, asked.district_id, p.step, `${practiceSecret()} ${id}`),
    wrong: p.wrong,
    outline: p.step === 4 || over ? outline : null,
    status: p.status,
    answer: over ? { district_id: asked.district_id, fact: asked.fact, points: p.points } : null,
  };
}
async function guess(id: string, district: string | null): Promise<Round> {
  const clue = await askedIn(id);
  const me = mine();
  const p = me.rounds[id] ?? fresh();
  if (p.status === 'open') {
    if (district === clue.district_id) {
      p.status = 'solved';
      p.points = 5 - p.step;
    } else {
      if (district && !p.wrong.includes(district)) p.wrong.push(district);
      if (p.step === 4) p.status = 'missed';
      else p.step++;
    }
    me.rounds[id] = p;
    if (p.status !== 'open' && id.startsWith('d')) {
      const day = Number(id.slice(1));
      const week = (me.weeks[String(sunday(day))] ??= {});
      week[id] = p.points;
    }
    keep();
  }
  return roundOf(id);
}
/** Demo names and scores, shown with a "নমুনা" label (sample: true). */
const SAMPLE = [23, 21, 21, 19, 18, 16, 15, 13, 12, 10, 8, 7];
const digits = (n: number) => String(n).replace(/\d/g, (c) => '০১২৩৪৫৬৭৮৯'[Number(c)]!);
function board(): Board {
  const me = mine();
  const start = sunday(today());
  const week = me.weeks[String(start)];
  const rows = SAMPLE.map((points, i) => ({
    rank: 0,
    name: `সহকর্মী ${digits(i + 1)}`,
    points,
    me: false,
  }));
  if (week)
    rows.push({
      rank: 0,
      name: me.hidden ? 'নাম গোপন (আপনি)' : 'আপনি',
      points: Object.values(week).reduce((a, b) => a + b, 0),
      me: true,
    });
  rows.sort((a, b) => b.points - a.points || Number(b.me) - Number(a.me));
  rows.forEach((r, i) => {
    r.rank = i && rows[i - 1]!.points === r.points ? rows[i - 1]!.rank : i + 1; // ties share a place
  });
  return {
    week_start: isoDay(start),
    sample: true,
    hidden: me.hidden,
    rows: rows.slice(0, 10),
    me: rows.find((r) => r.me) ?? null,
  };
}

export const handlers = [
  route('get', '/game/today', {}, async (ctx) =>
    json(ctx, await roundOf(`d${today()}`), { etag: false }),
  ),
  route('post', '/game/rounds', {}, async (ctx) => {
    const me = mine();
    me.practice++;
    const id = `p${me.practice}`;
    me.rounds[id] = fresh();
    keep();
    return json(ctx, await roundOf(id), { status: 201 });
  }),
  route('post', '/game/rounds/:id/guesses', {}, async (ctx) => {
    const body = (await readJson(ctx)) as Schema<'GameGuess'>;
    const id = body?.district_id ?? null;
    if (id !== null && !db.isDistrict(id)) throw invalid('district_id');
    return json(ctx, await guess(ctx.params.id ?? '', id));
  }),
  route('get', '/game/board', {}, (ctx) => json(ctx, board(), { etag: false })),
  route('put', '/game/board', {}, async (ctx) => {
    const body = (await readJson(ctx)) as Schema<'BoardVisibility'>;
    if (typeof body?.hidden !== 'boolean') throw invalid('hidden');
    mine().hidden = body.hidden;
    keep();
    return json(ctx, board());
  }),
];
