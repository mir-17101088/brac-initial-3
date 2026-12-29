The contract between the app and the back end (OpenAPI 3.1). Read `docs/BACKEND-HANDOVER.md` first.

| Where               | What                                                                        |
| ------------------- | --------------------------------------------------------------------------- |
| `openapi.yaml`      | Entry: every address, headers, error answers, conventions                   |
| `paths/`            | One file per part: `atlas`, `account`, `me`, `stories`, `uploads` and so on |
| `schemas/`          | What goes over the line, one file per part                                  |
| `examples/`         | Checked against the schemas by `tests/contract/contract.test.ts`            |
| `errors.yaml`       | Every error code: when, what the app does, what it says                     |
| `capabilities.yaml` | Every right that `GET /me` can return                                       |

It holds what the app calls, and nothing else. What the app does not call yet is marked `x-later: true`:
the review queue and the wish to delete an account. A test compares the contract with the app's code.

After a change: `corepack pnpm api:lint`, `corepack pnpm api:gen` (writes `src/api/generated/`),
`corepack pnpm typecheck`, `corepack pnpm test:contract`. `corepack pnpm api:bundle` writes one file and
a readable page to `api/dist/`. The tool behind them is `api/tools/api.mjs`.
