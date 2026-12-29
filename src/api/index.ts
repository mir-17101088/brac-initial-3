// Public surface of src/api. Only client.ts calls fetch.
export {
  createApiClient,
  type ApiClient,
  type ApiClientOptions,
  type ApiData,
  type ApiPath,
} from './client.ts';
export type { ApiAuth } from './auth.ts';
export {
  ApiError,
  ERRORS,
  codeForStatus,
  isApiError,
  type ApiErrorCode,
  type ApiFieldIssue,
  type ClientErrorCode,
  type ErrorSpec,
  type ErrorUi,
  type ServerErrorCode,
} from './errors.ts';
export {
  CAPABILITIES,
  CAPABILITY_SCOPE,
  type Capability,
  type CapabilityScope,
} from './generated/capabilities.ts';
export type * from './types.ts';
export { ApiClientProvider, useApiClient } from './context.tsx';
export { atlasQueries } from './atlas-queries.ts';
export type { Place, PlaceFact } from './static.ts';
export { keyFor, sendOnce, uploadFile, type Trace } from './uploads.ts';
export { useVisits, visitRequest, type Visits } from './use-visits.ts';
export { matchDistricts, nearestDistricts } from './district-names.ts';
export {
  useAtlasIndex,
  useAtlasLost,
  useMyDistrict,
  type Atlas,
  type AtlasDistrict,
  type AtlasIndex,
} from './use-atlas.ts';
export { useOfficeSearch, type OfficeSearch } from './use-office-search.ts';
export {
  ADMIN_AREAS_KEY,
  adminAreasQuery,
  ME_KEY,
  meQuery,
  type AdminAreasData,
  type MeData,
} from './shared-queries.ts';
