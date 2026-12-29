// Pure parts of the request kit: rights and the validator for ETag.
import { expect, it } from 'vitest';
import { PERSONAS } from '../db/index.ts';
import { fnv1a, personaCan } from './kit.ts';

it('personaCan: the right itself, or for any district; nothing without access', () => {
  expect(personaCan(PERSONAS.staff, 'content.read')).toBe(true);
  expect(personaCan(PERSONAS.staff, 'review.read')).toBe(false);
  expect(personaCan(PERSONAS.moderator, 'review.read')).toBe(true);
  expect(personaCan({ ...PERSONAS.staff, access: false }, 'content.read')).toBe(false);
  expect(personaCan(PERSONAS['no-access'], 'content.read')).toBe(false);
});

it('fnv1a is stable 8-digit hex', () => {
  expect(fnv1a('')).toBe('811c9dc5');
  expect(fnv1a('a')).toBe('e40c292c');
  expect(fnv1a('রাজবাড়ী')).toMatch(/^[0-9a-f]{8}$/);
});
