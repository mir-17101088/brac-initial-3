// React side of permissions: the only place that reads me.capabilities (lint enforces it).
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import type { Me } from '../api/index.ts';
import {
  can,
  NO_GRANTS,
  parseGrants,
  type Capability,
  type CapabilityScopeArg,
  type Grants,
} from './capabilities.ts';
import { routeAccess, type RouteHandle } from './guards.ts';

const GrantsContext = createContext<Grants>(NO_GRANTS);

/** F9 renders this with the GET /me result (null while loading, signed out or offline-unknown). */
export function PermissionsRoot({
  me,
  children,
}: {
  me: Pick<Me, 'capabilities'> | null;
  children: ReactNode;
}) {
  const caps = me?.capabilities;
  const grants = useMemo(() => (caps ? parseGrants(caps) : NO_GRANTS), [caps]);
  return <GrantsContext.Provider value={grants}>{children}</GrantsContext.Provider>;
}

export function useGrants(): Grants {
  return useContext(GrantsContext);
}

export type CanFn = (action: Capability, scope?: CapabilityScopeArg) => boolean;

export function useCan(): CanFn {
  const grants = useGrants();
  return useCallback((action, scope) => can(grants, action, scope), [grants]);
}

export function Can({
  do: action,
  districtId,
  fallback = null,
  children,
}: {
  do: Capability;
  districtId?: string;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const grants = useGrants();
  const scope: CapabilityScopeArg = {};
  if (districtId !== undefined) scope.districtId = districtId;
  return can(grants, action, scope) ? children : fallback;
}

/** Renders `forbidden` (the 403 page) when the route's capability is missing. */
export function RequireCapability({
  handle,
  params,
  resolveDistrict,
  forbidden,
  children,
}: {
  handle: RouteHandle | undefined;
  params?: Readonly<Record<string, string | undefined>>;
  resolveDistrict?: (value: string) => string | null;
  forbidden: ReactNode;
  children: ReactNode;
}) {
  const grants = useGrants();
  return routeAccess(handle, grants, params, resolveDistrict) === 'ok' ? children : forbidden;
}
