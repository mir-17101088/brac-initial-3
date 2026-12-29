import axe from 'axe-core';
import { expect } from 'vitest';

/**
 * Runs axe-core on a rendered ui component in jsdom (ARCHITECTURE §8 component tests) and
 * fails with the violations listed. Off here, covered elsewhere:
 * - `color-contrast`: jsdom has no layout or computed colours (Playwright + @axe-core/playwright
 *   runs it on real pages, both themes and languages);
 * - `region`: components render outside the app's landmarks.
 */
export async function expectNoAxeViolations(
  container: Element,
  disable: readonly string[] = [],
): Promise<void> {
  const rules: Record<string, { enabled: boolean }> = {
    'color-contrast': { enabled: false },
    region: { enabled: false },
  };
  for (const id of disable) rules[id] = { enabled: false };
  const result = await axe.run(container, { rules, resultTypes: ['violations'] });
  const found = result.violations.map(
    (v) => `${v.id}: ${v.help}\n  ${v.nodes.map((n) => n.html).join('\n  ')}`,
  );
  expect(found, found.join('\n')).toEqual([]);
}
