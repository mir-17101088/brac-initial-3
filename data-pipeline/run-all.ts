// The steps for borders and names, in order, or only the ones you name:
//
//   corepack pnpm data:build
//   node data-pipeline/run-all.ts fixtures upazilas
//
// They need the two large files in data-pipeline/sources/ (README there). Each step reads what the
// ones before it wrote.
import { isMain } from './lib/cli.ts';

export const STEPS = {
  'admin-master': () => import('./admin-master/build.ts').then((m) => m.main()),
  geo: () => import('./geo/build.ts').then((m) => m.main()),
  fixtures: () => import('./fixtures/build.ts').then((m) => m.main()),
  upazilas: () => import('./upazilas/build.ts').then((m) => m.main()),
  validate: () => import('./validate/build.ts').then((m) => m.main()),
} as const;

export type StepName = keyof typeof STEPS;
export const ORDER = Object.keys(STEPS) as StepName[];

export async function runAll(names: readonly string[] = ORDER): Promise<void> {
  const unknown = names.filter((n) => !(n in STEPS));
  if (unknown.length) {
    throw new Error(`Unknown step(s): ${unknown.join(', ')}. Steps: ${ORDER.join(', ')}`);
  }
  // In order, whatever order the names were given in.
  for (const name of ORDER.filter((n) => names.includes(n))) {
    const t = performance.now();
    console.log(`\n▶ ${name}`);
    await STEPS[name]();
    console.log(`  ${name} done in ${((performance.now() - t) / 1000).toFixed(1)} s`);
  }
}

if (isMain(import.meta.url)) {
  const names = process.argv.slice(2);
  await runAll(names.length ? names : ORDER);
}
