// Route guards. Each route declares handle: { requires?, scopeParam? }; the
// shell (F9) resolves the param to a district id and asks routeAccess().
import { can, type Capability, type Grants } from './capabilities.ts';

export interface RouteHandle {
  requires?: Capability;
  /** The route param that names the district ("slug" resolves through /admin-areas). */
  scopeParam?: string;
}

export type RouteAccess = 'ok' | 'forbidden';

/**
 * @param resolveDistrict turns the scope param's value into a 2-digit district id (slugs and
 *   aliases); null when it can't (the route's own 404 handles that, so access stays "ok").
 */
export function routeAccess(
  handle: RouteHandle | undefined,
  grants: Grants,
  params: Readonly<Record<string, string | undefined>> = {},
  resolveDistrict: (value: string) => string | null = (v) => v,
): RouteAccess {
  if (!handle?.requires) return 'ok';
  if (!handle.scopeParam) return can(grants, handle.requires) ? 'ok' : 'forbidden';
  const raw = params[handle.scopeParam];
  const districtId = raw === undefined ? null : resolveDistrict(raw);
  if (districtId === null) return can(grants, handle.requires) ? 'ok' : 'forbidden';
  return can(grants, handle.requires, { districtId }) ? 'ok' : 'forbidden';
}
