// Checks of rights (api/capabilities.yaml). Grammar: action[:qualifier].
//   scope none      "content.read"                       no qualifier
//   scope district  "review.decide:82" | ":*"            a district-scoped action without a
//                                                        qualifier grants nothing
// Unknown or malformed strings are ignored, so the server can ship a new capability first.
import { CAPABILITIES, CAPABILITY_SCOPE, type Capability } from '../api/index.ts';

export type { Capability };

export interface CapabilityScopeArg {
  /** 2-digit BBS district id, for district-scoped actions. */
  districtId?: string;
}

/** Parsed grants: action -> the set of qualifiers ("" for scope none). */
export type Grants = ReadonlyMap<Capability, ReadonlySet<string>>;

const KNOWN = new Set<string>(CAPABILITIES);
const DISTRICT = /^\d{2}$/;

function validQualifier(action: Capability, q: string | undefined): string | null {
  switch (CAPABILITY_SCOPE[action]) {
    case 'none':
      return q === undefined ? '' : null;
    case 'district':
      return q !== undefined && (q === '*' || DISTRICT.test(q)) ? q : null;
  }
}

export function parseGrants(strings: readonly unknown[] | null | undefined): Grants {
  const out = new Map<Capability, Set<string>>();
  for (const s of strings ?? []) {
    if (typeof s !== 'string') continue;
    const colon = s.indexOf(':');
    const action = colon < 0 ? s : s.slice(0, colon);
    if (!KNOWN.has(action)) continue;
    const cap = action as Capability;
    const q = validQualifier(cap, colon < 0 ? undefined : s.slice(colon + 1));
    if (q === null) continue;
    let set = out.get(cap);
    if (!set) out.set(cap, (set = new Set()));
    set.add(q);
  }
  return out;
}

export const NO_GRANTS: Grants = new Map();

/**
 * Does the user hold `action` for this scope? District-scoped actions without a districtId ask
 * "for any district" (menu entries).
 */
export function can(grants: Grants, action: Capability, scope: CapabilityScopeArg = {}): boolean {
  const qs = grants.get(action);
  if (!qs || qs.size === 0) return false;
  switch (CAPABILITY_SCOPE[action]) {
    case 'none':
      return true;
    case 'district':
      return scope.districtId === undefined || qs.has('*') || qs.has(scope.districtId);
  }
}

/** Districts the user holds a district-scoped action for: "*" or a list of ids. */
export function districtsFor(grants: Grants, action: Capability): '*' | string[] {
  const qs = grants.get(action);
  if (!qs) return [];
  if (qs.has('*')) return '*';
  return [...qs].sort();
}
