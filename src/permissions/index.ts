// Public surface of src/permissions. Only this folder reads me.capabilities.
export {
  can,
  districtsFor,
  NO_GRANTS,
  parseGrants,
  type Capability,
  type CapabilityScopeArg,
  type Grants,
} from './capabilities.ts';
export { routeAccess, type RouteAccess, type RouteHandle } from './guards.ts';
export {
  Can,
  PermissionsRoot,
  RequireCapability,
  useCan,
  useGrants,
  type CanFn,
} from './react.tsx';
