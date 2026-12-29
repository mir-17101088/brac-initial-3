# Sample server

Answers everything the app calls, by the contract in `api/`, until BRAC's server stands. The rules in
`handlers/` are the reference for the back end. It remembers what you do until it stops or is reset.

| Where          | Start                                                                   | For                                                                 |
| -------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------- |
| In the browser | `VITE_API_MODE=mock VITE_AUTH_ADAPTER=mock corepack pnpm dev`           | Work on pages. `build:demo` puts it into a static page the same way |
| Over HTTP      | `corepack pnpm mock:serve --port 9090`, `--app dist/web`, `--log`       | curl, a phone, the app beside it: `API_PROXY=http://localhost:9090` |
| In tests       | `useMockApi()` from `node.ts`; first line `// @vitest-environment node` | Vitest                                                              |

## Who is asking

`Authorization: Bearer mock.<name>`. Nobody is real.

| Name        | May                                                                          |
| ----------- | ---------------------------------------------------------------------------- |
| `staff`     | Everything the app has. The person of the demo                               |
| `moderator` | The same, and the two rights of the later review queue                       |
| `no-access` | Nothing: `/me` answers 403 `account_not_permitted`, the rest 403 `forbidden` |

Without a token, or with another: 401; with `VITE_GUEST=1` a guest. Accounts made in the demo sign in
with a cookie (`handlers/account.ts`).

## Slow lines and failures

At the start, while it runs, or for one request:

```sh
MOCK_DELAY=real MOCK_FAIL="GET /districts/*/guide=503x2; /me=network" corepack pnpm mock:serve
curl -X PUT localhost:9090/__mock/config -d '{"delay": "300-1500", "fail": "/atlas=rate_limited"}'
curl -H "Authorization: Bearer mock.staff" "localhost:9090/api/v1/atlas?__fail=503"
```

- Delay: `800` (ms), `300-1500`, `real` (100 to 400), `0`.
- Failure: `[METHOD ]PATH=WITH[xN]`, several with `;`. In the path `*` is one part and `**` the rest.
  `WITH` is a status, a code from `api/errors.yaml`, or `network` (no answer at all). `x2` fails twice.
- `MOCK_FAIL_RATE=0.1`: one request in ten.
- In the browser the same as `VITE_MOCK_DELAY` and so on, in the address (`?mock_delay=real`), or in the
  console: `__bdMock.config({ fail: '/atlas=503' })`, `__bdMock.reset()`.
- `GET /__mock` lists people and settings, `DELETE /__mock/config` ends the failures,
  `POST /__mock/reset` goes back to the beginning. A real server has none of these.

## Files

- `core/kit.ts`: `route()`, which every handler is built with: request id, delays and failures, sign-in
  and rights, unknown parameters, Idempotency-Key, errors, ETag. `core/inject.ts`: the syntax above.
- `core/me.ts`, `core/areas.ts`; `handlers/`: one file per part (`atlas`, `game`, `mine` for visits and
  reports, `stories` with uploads, `account`). Every file there is found by itself.
- `db/`: what it remembers, the people, accounts, and each person's own things (`mine.ts`).
- `fixtures/`: the answers. `atlas/` is written by `scripts/intake.py`, `scripts/centres.py` and
  `data-pipeline/game`, the rest by `corepack pnpm data:build`. Don't edit them by hand.

**A new address:** first `api/`, then `corepack pnpm api:gen`, then a `route()` in `handlers/`, then a test
that holds the answer against the contract (`tests/mock-api/sent.test.ts` shows how). An address without
a handler answers 404 "No mock handler yet" and says so once in the console.
