// Stories from colleagues, and the files of stories and reports. What somebody sends is seen by nobody
// else and stays "waiting".
import type { Schema } from '../../src/api/types.ts';
import { json, MockProblem, noContent, readJson, route } from '../core/kit.ts';
import { invalid } from '../db/atlas-files.ts';
import { db } from '../db/index.ts';
import { keep, mine, uploads } from '../db/mine.ts';

type Upload = Schema<'CreateUploadRequest'>;

export const handlers = [
  route('get', '/me/stories', { auth: 'submission.read_own' }, (ctx) =>
    json(ctx, { items: mine().stories ?? [] }, { etag: false }),
  ),
  route('post', '/me/stories', { auth: 'submission.create' }, async (ctx) => {
    const b = (await readJson(ctx)) as Schema<'StoryCreate'>;
    const text = b?.text?.trim() ?? '';
    if (text.length < 3 || text.length > 4000) throw invalid('text');
    if (!db.isDistrict(b.district_id)) throw invalid('district_id');
    const photos = b.photos ?? [];
    if (photos.length > 5 || photos.some((id) => !uploads().has(id))) throw invalid('photos');
    if (photos.length && b.photo_consent !== true)
      throw invalid('photo_consent', 'consent_required');
    const all = (mine().stories ??= []);
    const story: Schema<'SentStory'> = {
      id: `sto_${all.length + 1}`,
      district_id: b.district_id,
      text,
      photo_count: photos.length,
      status: 'waiting',
      note: null,
      sent_at: new Date().toISOString(),
    };
    all.unshift(story);
    keep();
    return json(ctx, story, { status: 201 });
  }),

  route('post', '/uploads', { auth: 'submission.create' }, async (ctx) => {
    const b = (await readJson(ctx)) as Upload;
    if (b.bytes > 10_485_760) throw new MockProblem(413, 'payload_too_large');
    const file_id = `fil_${uploads().size + 1}_${Date.now().toString(36)}`;
    uploads().set(file_id, b);
    const slot: Schema<'UploadSlot'> = {
      file_id,
      upload: { method: 'PUT', url: `/api/v1/uploads/${file_id}/bytes`, headers: {}, fields: {} },
      expires_at: new Date(Date.now() + 600_000).toISOString(),
    };
    return json(ctx, slot, { status: 201 });
  }),
  // Stands for the storage: the sample keeps no bytes.
  route('put', '/uploads/:file_id/bytes', { auth: 'public' }, (ctx) => noContent(ctx)),
  route('post', '/uploads/:file_id/complete', { auth: 'submission.create' }, (ctx) => {
    const file_id = ctx.params.file_id ?? '';
    const b = uploads().get(file_id);
    if (!b) throw new MockProblem(404, 'not_found');
    return json(ctx, { file_id, name: b.name, mime: b.mime, bytes: b.bytes, status: 'ready' });
  }),
];
