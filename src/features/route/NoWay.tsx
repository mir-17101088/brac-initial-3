// When there is no way by this means: why, and the ways that do lead there, each with its length and
// time so that one can choose without opening them.
import { bn } from '../../lib/format/index.ts';
import { isPlan, type Mode, type Network, type NoPlan, type Plan } from '../../lib/travel/index.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { changes, hoursText, nearestStation } from './journey.ts';
import type { End } from './places.ts';
import { MODES, type Plans } from './use-journey.ts';
import styles from './Route.module.css';

/** As in lib/travel/plan.ts: a station farther than this doesn't serve a place. */
const REACH = 45;
const BY: Record<Mode, string> = { road: 'সড়কপথে', rail: 'ট্রেনে', river: 'লঞ্চে' };

export function NoWay({
  plan,
  plans,
  mode,
  from,
  to,
  net,
  onMode,
  onPart,
}: {
  plan: NoPlan;
  plans: Plans;
  mode: Mode;
  from: End;
  to: End;
  net: Network;
  onMode: (mode: Mode) => void;
  /** As near as this means goes, and the road for the rest. */
  onPart: () => void;
}) {
  if (plan.none === 'same')
    return <p className={styles.answer}>দুই জায়গা একই। অন্য একটি বেছে নিন।</p>;
  const without =
    plan.none === 'no-rail'
      ? [to, from].find(
          (e) =>
            net.mainStation[e.district.id] === undefined &&
            (nearestStation(net, e.place)?.km ?? 99) > 8,
        )
      : undefined;
  const station = without && nearestStation(net, without.place);

  const part = plans.part?.[mode];
  // All at once: a button that comes later would push the others away from under the finger.
  const ready = mode === 'road' || (part !== undefined && MODES.every((m) => plans[m]));
  const ways: { text: string; plan: Plan; go: () => void; rank: number }[] = [];
  const add = (text: string, p: Plan, go: () => void, credit: number) =>
    ways.push({ text, plan: p, go, rank: p.hours[0] + p.hours[1] - credit });
  // Asked for a train: a way that is mostly train comes first unless it is much slower.
  if (part) add(changes(part, to.name), part, onPart, 2);
  MODES.forEach((m) => {
    const p = plans[m];
    if (m !== mode && p && isPlan(p)) add(`${BY[m]} ${to.name}`, p, () => onMode(m), 0);
  });
  ways.sort((a, b) => a.rank - b.rank);

  return (
    <div className={styles.answer} aria-live="polite">
      {plan.none === 'far-rail' || plan.none === 'far-launch' ? (
        <p>
          {plan.none === 'far-rail'
            ? 'রেলে গেলে অনেক ঘুরে যেতে হয়, তাই দেখানো হচ্ছে না।'
            : 'লঞ্চে গেলে অনেক ঘুরে যেতে হয়, তাই দেখানো হচ্ছে না।'}
        </p>
      ) : plan.none === 'no-launch' ? (
        <>
          <p>এই দুই জায়গার মধ্যে লঞ্চের পথ পাওয়া যায়নি।</p>
          <p className="small">লঞ্চ আছে ঢাকা থেকে চাঁদপুর, বরিশাল, ভোলা, পটুয়াখালী ও হাতিয়ায়।</p>
        </>
      ) : plan.none === 'no-rail' ? (
        <>
          <p>
            {without
              ? `${without.district.name} জেলা শহরে রেলস্টেশন নেই।`
              : 'রেলে এই দুই জায়গায় যাওয়ার টানা পথ নেই।'}
          </p>
          {station ? (
            <p className="small">
              সবচেয়ে কাছের স্টেশন {station.name}, সোজা পথে ~{bn(station.km)} কিমি দূরে
              {station.km > REACH ? '' : '। সেখান পর্যন্ত গিয়ে ট্রেনে ওঠার চেয়ে সড়কপথ ছোট'}।
            </p>
          ) : null}
        </>
      ) : (
        <p>এই দুই জায়গার মধ্যে পথ পাওয়া যায়নি।</p>
      )}
      {ready ? (
        <div className={styles.ways}>
          {ways.map((w, i) => (
            <Button key={w.text} kind={i ? 'plain' : 'main'} wide onClick={w.go}>
              {w.text}
              <small>
                ~{bn(w.plan.km)} কিমি, {hoursText(w.plan.hours)}
              </small>
            </Button>
          ))}
        </div>
      ) : (
        <p>অন্য পথ খুঁজছি</p>
      )}
    </div>
  );
}
