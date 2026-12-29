// The daily district: five clues, a map that gets smaller, one answer. The only game that scores.
import { useMemo, useState } from 'react';
import { useAtlasIndex, type AtlasDistrict } from '../../api/index.ts';
import { useAtlas, useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { MapButtons } from '../../ui/atlas/MapButtons.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { usePhotoOnMap } from '../../ui/atlas/use-district.ts';
import { usePeek } from '../../ui/atlas/usePeek.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Clues, type Note } from './Clues.tsx';
import { Result } from './Result.tsx';
import { useRound } from './use-round.ts';

export function TodayPage() {
  const all = useAtlasIndex();
  const { engine } = useAtlas();
  const game = useRound();
  const { round } = game;
  const [picked, setPicked] = useState<AtlasDistrict | null>(null);
  const [note, setNote] = useState<Note>(null);
  /** Found just now, so the page may celebrate; coming back later it stays calm. */
  const [fresh, setFresh] = useState(false);
  const [panel, peek] = usePeek();

  const step = round ? 5 - round.points_now : 0;
  const answer = round?.answer?.district_id;
  const photo = usePhotoOnMap(answer, all?.byId.get(answer ?? '')?.picture?.src);
  const scene = useMemo<Scene>(() => {
    if (!round) return { labels: 'none' };
    if (answer)
      return {
        only: [answer],
        focus: answer,
        labels: 'none',
        base: 0.3,
        // The prize is the picture: in daylight, with no lights over it.
        ...(photo ? { photo: 1, dusk: 0, dim: 0, points: () => false } : { dim: 0.1 }),
      };
    const whole = round.area.length === 64;
    return {
      ...(whole ? {} : { only: round.area }),
      borders: true,
      water: 1, // the clues speak of rivers
      soft: whole ? 0.62 : 0.8,
      dim: 0.05,
      haze: 0,
      warm: picked ? [picked.id] : [],
      warmPoints: picked ? [picked.id] : [],
      wrong: round.wrong,
      labels: 'named',
      quietUnder: true,
      named: [...(picked ? [picked.id] : []), ...(step >= 2 ? round.area : [])],
    };
  }, [round, answer, photo, picked, step]);

  useStage({
    size: 'full',
    peek,
    scene,
    mode: round && !answer ? 'full' : 'tap',
    fit: answer ? [answer] : round && round.area.length < 64 ? round.area : 'country',
    maxScale: answer ? 3.4 : 5,
    on: {
      tap: ({ district }) => {
        if (!round || answer || game.busy || !district) return;
        const lit = round.area.includes(district) && !round.wrong.includes(district);
        setPicked(lit ? (all?.byId.get(district) ?? null) : null);
        setNote(lit ? null : 'dark');
      },
    },
  });

  if (!all || !round)
    return (
      <div ref={panel}>
        <h1 className="vh">আজকের জেলা</h1>
        {game.failed ? (
          <>
            <p>আজকের সূত্র আসেনি।</p>
            <Button kind="text" onClick={game.retry}>
              আবার চেষ্টা করুন
            </Button>
          </>
        ) : (
          <p className="small">সূত্র আসছে</p>
        )}
      </div>
    );

  const send = (d: AtlasDistrict | null) =>
    game.guess(d?.id ?? null, {
      onSuccess: (r) => {
        setPicked(null);
        setNote(d && r.status === 'open' ? { wrong: d.name } : null);
        if (r.status !== 'solved' || !d) return;
        setFresh(true);
        const place = engine?.model.district(d.id);
        if (place) engine?.burst(place.label[0], place.label[1]);
      },
    });

  return (
    <div ref={panel}>
      {round.answer ? (
        <Result
          round={round}
          district={all.byId.get(round.answer.district_id)!}
          fresh={fresh}
          photo={photo}
          onPractice={() => {
            setFresh(false);
            game.startPractice();
          }}
        />
      ) : (
        <>
          <MapButtons />
          <Clues
            key={round.id}
            round={round}
            lit={round.area
              .filter((id) => !round.wrong.includes(id))
              .map((id) => all.byId.get(id)!)}
            picked={picked}
            note={game.lost ? 'lost' : note}
            busy={game.busy}
            onPick={(d) => {
              setPicked(d);
              setNote(null);
            }}
            onAnswer={() => picked && send(picked)}
            onNext={() => send(null)}
          />
        </>
      )}
    </div>
  );
}
