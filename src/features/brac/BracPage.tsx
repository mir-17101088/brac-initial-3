// /brac is the story of BRAC, /brac/<topic> one part of its work.
import { useState } from 'react';
import { useParams } from 'react-router';
import { findFact } from '../../lib/brac-facts.ts';
import { href } from '../../lib/paths/index.ts';
import { useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { Button } from '../../ui/kit/Button.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { Story } from './Story.tsx';
import { Topic } from './Topic.tsx';

export function BracPage() {
  const { topic } = useParams();
  // Kept here, so that coming back from a topic finds the year one had reached.
  const [at, setAt] = useState(0);
  if (!topic) return <Story at={at} onStep={setAt} />;
  const f = findFact(topic);
  return f?.sure ? <Topic key={f.id} f={f} /> : <Missing />;
}

const QUIET = { labels: 'none', base: 0.3, glow: 1 } as const;

function Missing() {
  useStage({ size: 'page', scene: QUIET });
  return (
    <div>
      <Title>এই পাতাটি নেই</Title>
      <Button kind="text" to={href.brac()}>
        ব্র্যাকের গল্পে যান
      </Button>
    </div>
  );
}
