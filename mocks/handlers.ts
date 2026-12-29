// Every mock handler, in order: control (/__mock), feature handlers (mocks/handlers/*.ts), core, and
// the /api/v1 catch-all.
// MSW uses the first handler that answers, so a feature handler may take over a core route.
//
// The contract for a feature file:
//   export const handlers: RequestHandler[]   built with route() from mocks/core/kit.ts
import type { RequestHandler } from 'msw';
import { catchAllHandlers, controlHandlers, coreHandlers } from './core/index.ts';

interface FeatureModule {
  handlers?: unknown;
}

const modules = import.meta.glob<FeatureModule>(['./handlers/*.ts', '!./handlers/*.test.ts'], {
  eager: true,
});

/** The feature handler files found, by name ("stories"), sorted. */
export const FEATURES: readonly string[] = Object.keys(modules)
  .map((p) => p.replace('./handlers/', '').replace(/\.ts$/, ''))
  .sort();

function featureHandlers(): RequestHandler[] {
  return Object.keys(modules)
    .sort()
    .flatMap((path) => {
      const list = modules[path]?.handlers;
      if (!Array.isArray(list)) {
        throw new Error(`mocks: ${path} must export \`handlers\` (an array of MSW handlers)`);
      }
      return list as RequestHandler[];
    });
}

export const handlers: RequestHandler[] = [
  ...controlHandlers,
  ...featureHandlers(),
  ...coreHandlers,
  ...catchAllHandlers,
];
