// @vitest-environment node
// What colleagues send (/me/corrections, /me/stories, /uploads): the same three states and the same
// field for a reason in both, and what is refused.
import { describe, expect, it } from 'vitest';
import { mine } from '../../mocks/db/mine.ts';
import { authorizationFor, useMockApi } from '../../mocks/node.ts';
import type { Schema } from '../../src/api/types.ts';
import { bundleSpec, makeValidator, obj } from '../contract/spec.ts';

useMockApi();
const validate = makeValidator(bundleSpec());
const shape = (schema: string, body: unknown) =>
  validate({ $ref: `#/components/schemas/${schema}` }, body);

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`https://app.test/api/v1${path}`, {
    method,
    headers: { Authorization: authorizationFor('staff'), 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as unknown };
}
async function upload(purpose: Schema<'UploadPurpose'>): Promise<string> {
  const file = { name: 'signboard.jpg', mime: 'image/jpeg', bytes: 1024, purpose };
  const slot = (await call('POST', '/uploads', file)).body as Schema<'UploadSlot'>;
  expect(shape('UploadSlot', slot)).toBeNull();
  const done = await call('POST', `/uploads/${slot.file_id}/complete`);
  expect(shape('UploadedFile', done.body)).toBeNull();
  return slot.file_id;
}
/** 422 and the field that is wrong, with its code. */
async function refused(path: string, body: unknown): Promise<string> {
  const res = await call('POST', path, body);
  expect(res.status).toBe(422);
  expect(shape('Problem', res.body)).toBeNull();
  const [first] = obj(res.body).errors as Schema<'FieldError'>[];
  return `${first?.field} ${first?.code}`;
}

const REPORT = { kind: 'mistake', district_id: '82', section: 'contacts', text: 'নম্বরটি ভুল' };
const STORY = { district_id: '82', text: 'মাঠের একটি গল্প' };

describe.each([
  ['a report', '/me/corrections', REPORT, 'Correction'],
  ['a story', '/me/stories', STORY, 'SentStory'],
] as const)('%s', (_name, path, body, schema) => {
  it('waits, without a reason, and is in the list of its sender', async () => {
    const sent = await call('POST', path, body);
    expect(sent.status).toBe(201);
    expect(shape(schema, sent.body)).toBeNull();
    expect(sent.body).toMatchObject({ status: 'waiting', note: null });
    expect((await call('GET', path)).body).toEqual({ items: [sent.body] });
  });

  it('when declined, tells its sender why in `note`', async () => {
    await call('POST', path, body);
    const [item] = [...mine().corrections, ...(mine().stories ?? [])];
    Object.assign(item!, { status: 'declined', note: 'ছবিতে নম্বরটি পড়া যায় না' });
    const list = (await call('GET', path)).body as { items: unknown[] };
    expect(shape(`${schema}List`, list)).toBeNull();
    expect(list.items[0]).toMatchObject({ status: 'declined', note: 'ছবিতে নম্বরটি পড়া যায় না' });
  });
});

describe('what is refused', () => {
  it('a report: what its kind needs', async () => {
    const path = '/me/corrections';
    expect(await refused(path, { ...REPORT, kind: 'error_report' })).toBe('kind invalid_value');
    expect(await refused(path, { ...REPORT, district_id: null })).toBe('district_id invalid_value');
    expect(await refused(path, { ...REPORT, section: null })).toBe('section invalid_value');
    expect(await refused(path, { ...REPORT, text: null })).toBe('text invalid_value');
    const source = { ...REPORT, kind: 'source', text: null };
    expect(await refused(path, source)).toBe('source_url invalid_value');
    const file_id = await upload('submission_attachment');
    expect((await call('POST', path, { ...source, file_id })).status).toBe(201);
    const idea = { kind: 'idea', district_id: null, section: null, text: 'বড় অক্ষর চাই' };
    expect((await call('POST', path, idea)).status).toBe(201);
  });

  it('a story: photos only with the consent of the people in them', async () => {
    const photos = [await upload('story_photo')];
    expect(await refused('/me/stories', { ...STORY, photos })).toBe(
      'photo_consent consent_required',
    );
    const sent = await call('POST', '/me/stories', { ...STORY, photos, photo_consent: true });
    expect(sent.body).toMatchObject({ status: 'waiting', photo_count: 1 });
  });
});
