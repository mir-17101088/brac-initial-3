The only code that talks to the server. `client.ts` calls `fetch`; `generated/` comes from the contract
(`corepack pnpm api:gen`, never edited by hand).

```ts
const api = useApiClient(); // or createApiClient({ baseUrl, auth }) outside React
const guide = useQuery(atlasQueries.guide(api, '82')); // one cache entry per question
await api.patch('/me/prefs', { body: { theme: 'dark' } }); // typed body; throws ApiError
```

- `ApiError` (`errors.ts`): `status`, `code` (always known), `serverCode`, `ui` and `retryable` from
  `api/errors.yaml`, `fields` (422), `userMessage`, `retryAfter`, `requestId`, and `operation` (the
  address without ids, safe to log).
- The client itself repeats lost connections, timeouts, 429, 502, 503 and 504, twice. React Query
  therefore runs with `retry: false`.
- `atlas-queries.ts` and `shared-queries.ts` hold the question for every endpoint; `uploads.ts` sends
  files and makes sure that a story or report is sent once; `static.ts` reads the map files of the app.
