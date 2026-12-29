import type { AtlasDistrict } from '../../api/index.ts';
import { href } from '../../lib/paths/index.ts';

const DHAKA = { slug: 'dhaka', name: 'ঢাকা' };

/**
 * The journey to a district: from my own, or from Dhaka while nobody knows where I am. In my own
 * district it starts there and the reader chooses where to.
 */
export function wayTo(
  d: AtlasDistrict,
  mine: AtlasDistrict | undefined,
): { from: string; to: string } {
  const start = mine ?? DHAKA;
  return start.slug === d.slug
    ? { from: d.name, to: href.route(d.slug) }
    : { from: start.name, to: href.route(start.slug, d.slug) };
}
