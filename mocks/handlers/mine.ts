// The user's own visits and corrections (/me/footprint, /me/corrections).
import type { Schema } from '../../src/api/types.ts';
import { districtParam, json, noContent, readJson, route } from '../core/kit.ts';
import { invalid } from '../db/atlas-files.ts';
import { db } from '../db/index.ts';
import { keep, mine, uploads } from '../db/mine.ts';

type Correction = Schema<'Correction'>;

const footprint = (): Schema<'Footprint'> => {
  const visits = Object.entries(mine().visits)
    .map(([district_id, marked_at]) => ({ district_id, marked_at, source: 'self' as const }))
    .sort((a, b) => b.marked_at.localeCompare(a.marked_at));
  return { visibility: 'private', count: visits.length, visits };
};

export const handlers = [
  route('get', '/me/footprint', { auth: 'footprint.manage_own' }, (ctx) =>
    json(ctx, footprint(), { etag: false }),
  ),
  route('put', '/me/footprint/:district_id', { auth: 'footprint.manage_own' }, async (ctx) => {
    const id = districtParam(ctx.params.district_id);
    const body = (await readJson(ctx)) as Schema<'FootprintMark'>;
    mine().visits[id] = body.marked_at;
    keep();
    return json(ctx, { district_id: id, marked_at: body.marked_at, source: 'self' });
  }),
  route(
    'delete',
    '/me/footprint/:district_id',
    { auth: 'footprint.manage_own', query: ['marked_at'] },
    (ctx) => {
      delete mine().visits[districtParam(ctx.params.district_id)];
      keep();
      return noContent(ctx);
    },
  ),

  route('get', '/me/corrections', { auth: 'submission.read_own' }, (ctx) =>
    // Reports from before the kinds came are left out.
    json(ctx, { items: mine().corrections.filter((c) => c.kind) }, { etag: false }),
  ),
  route('post', '/me/corrections', { auth: 'submission.create' }, async (ctx) => {
    const b = (await readJson(ctx)) as Schema<'CorrectionCreate'>;
    const text = b?.text?.trim() || null;
    if (!['mistake', 'missing', 'idea', 'source'].includes(b?.kind)) throw invalid('kind');
    if (b.kind !== 'idea') {
      if (!b.district_id || !db.isDistrict(b.district_id)) throw invalid('district_id');
      if (!b.section) throw invalid('section');
    }
    if (text ? text.length < 3 || text.length > 2000 : b.kind !== 'source') throw invalid('text');
    if (b.source_url && !/^https?:\/\//.test(b.source_url)) throw invalid('source_url');
    const file = b.file_id ? uploads().get(b.file_id) : undefined;
    if (b.file_id && !file) throw invalid('file_id');
    if (b.kind === 'source' && !b.source_url && !file) throw invalid('source_url');
    const item: Correction = {
      id: `cor_${mine().corrections.length + 1}`,
      kind: b.kind,
      district_id: b.district_id,
      section: b.section,
      service_point_id: b.service_point_id ?? null,
      text,
      source_url: b.source_url ?? null,
      file_name: file?.name ?? null,
      status: 'waiting',
      note: null,
      created_at: new Date().toISOString(),
    };
    mine().corrections.unshift(item);
    keep();
    return json(ctx, item, { status: 201 });
  }),
];
