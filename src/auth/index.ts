// Public surface of src/auth (ARCHITECTURE §4). The app imports only this file. Adapters are
// loaded lazily by createAuth(), so nothing here pulls in oidc-client-ts.
export { createAuth, loadAdapter, type CreateAuthOptions } from './load.ts';
export {
  createAuthSession,
  type AuthSession,
  type AuthSessionDeps,
  type PurgeReason,
} from './session.ts';
export {
  authConfig,
  CALLBACK_PATH,
  OIDC_SCOPE,
  SIGNIN_PATH,
  type AuthConfig,
  type AuthEnv,
} from './config.ts';
export { isMine, useEnter } from './enter.ts';
export { GUEST_ME, guestAware, type Why } from './guest.ts';
export { sendHeld, type HeldRequest } from './held.ts';
export { toReturnState } from './storage.ts';
export {
  AuthRoot,
  RequireSession,
  useAuth,
  useAuthState,
  useSessionExpired,
  useWithAccount,
} from './react.tsx';
export {
  isPersonaId,
  MOCK_TOKEN_PREFIX,
  mockToken,
  PERSONAS,
  personaFromToken,
  type PersonaId,
} from './adapters/personas.ts';
export type {
  AuthKind,
  AuthMethods,
  AuthProvider,
  AuthSnapshot,
  AuthStatus,
  LoginOptions,
  ReturnState,
  Session,
} from './types.ts';
