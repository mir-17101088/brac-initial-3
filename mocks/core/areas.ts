// GET /admin-areas and GET /geo/districts/{district_id}: the files as they are.
import { FILES } from '../db/index.ts';
import { districtParam, fixture, route } from './kit.ts';

export const areasHandlers = [
  route('get', '/admin-areas', {}, (ctx) => fixture(ctx, FILES.adminAreas)),
  route('get', '/geo/districts/:district_id', {}, (ctx) =>
    fixture(ctx, FILES.geoDistrict(districtParam(ctx.params.district_id))),
  ),
];
