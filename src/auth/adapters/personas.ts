// The sample people the mock adapter can sign in. The sample server turns the token
// `mock.<persona id>` into an answer to GET /me (mocks/db/personas.ts).
//
// Plain data without imports, so that mocks/ can mirror it: mocks may import only api and lib.

export const MOCK_TOKEN_PREFIX = 'mock.';

export const PERSONAS = [{ id: 'staff' }, { id: 'moderator' }, { id: 'no-access' }] as const;

export type PersonaId = (typeof PERSONAS)[number]['id'];

export function isPersonaId(v: unknown): v is PersonaId {
  return PERSONAS.some((p) => p.id === v);
}

export function mockToken(id: PersonaId): string {
  return MOCK_TOKEN_PREFIX + id;
}

/** The persona a mock bearer token names, or null. For MSW handlers and tests. */
export function personaFromToken(token: string | null | undefined): PersonaId | null {
  if (!token?.startsWith(MOCK_TOKEN_PREFIX)) return null;
  const id = token.slice(MOCK_TOKEN_PREFIX.length);
  return isPersonaId(id) ? id : null;
}
