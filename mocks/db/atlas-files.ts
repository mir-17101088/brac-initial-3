// The sample answers in mocks/fixtures/atlas/, loaded once and shared by the feature handlers.
import type { Schema } from '../../src/api/types.ts';
import { MockProblem } from '../core/kit.ts';

const file = import.meta.glob<unknown>('../fixtures/atlas/**/*.json', { import: 'default' });
const cache = new Map<string, Promise<unknown>>();
export function load<T>(name: string): Promise<T | null> {
  const get = file[`../fixtures/atlas/${name}`];
  if (!get) return Promise.resolve(null);
  let p = cache.get(name);
  if (!p) cache.set(name, (p = get()));
  return p as Promise<T>;
}
export const must = async <T>(name: string): Promise<T> => {
  const v = await load<T>(name);
  if (!v) throw new MockProblem(404, 'not_found');
  return v;
};

/** 422 for one field, in the shape of api/errors.yaml. */
export const invalid = (field: string, code: Schema<'FieldError'>['code'] = 'invalid_value') =>
  new MockProblem(422, 'validation_failed', {
    errors: [
      {
        field,
        code,
        message: { bn: 'এই তথ্যটি আবার দেখুন', en: 'Check this value' },
      },
    ],
  });
