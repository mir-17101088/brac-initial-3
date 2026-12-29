# Architecture

A single-page app (React, Vite, TypeScript, CSS modules) that talks to one API. No server of our own: BRAC's back end is built by its own team against `api/openapi.yaml`.

```mermaid
flowchart LR
  Pages["Pages: src/features/*"] --> Kit["Shared looks: src/ui/kit"]
  Pages --> Stage["One map behind all pages: src/ui/atlas"]
  Pages --> Queries["src/api (React Query)"]
  Pages --> Phone["On the phone: src/lib (journeys, games, notes, photos)"]
  Queries --> Auth["src/auth: who is signed in"]
  Queries --> API["API: BRAC's server, or the sample server in mocks/"]
```

## Who does what

| Folder          | Job                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------- |
| `src/features`  | One folder per place in the app: its addresses (`routes.ts`), pages, styles, logic. Features never import each other  |
| `src/ui/atlas`  | The map: one canvas, kept alive between pages. A page asks for a view with `useStage()`                               |
| `src/ui/kit`    | Buttons, rows, fields, icons ([COMPONENTS.md](COMPONENTS.md))                                                         |
| `src/api`       | The only code that calls the API. Types are generated from the contract (`api:gen`)                                   |
| `src/auth`      | Sign-in behind one interface with several adapters, guests, held requests ([ACCOUNTS.md](ACCOUNTS.md))                |
| `src/sw`        | The service worker: opens the app without a line, see below                                                           |
| `src/lib`       | Logic without a screen: journeys (`travel`), games (`game`), Bangla numbers (`format`), data on the phone (`storage`) |
| `api`           | The contract. It is the agreement with the back end; change it first, then the code                                   |
| `mocks`         | The sample server: the same handlers run in tests, in the demo and over HTTP. Reference for the back end's rules      |
| `content`       | Facts with their sources: BRAC, districts, quiz questions, photo places                                               |
| `intake`        | BRAC's own texts, figures and photos on their way in ([WIRE-UP.md](WIRE-UP.md))                                       |
| `handover`      | Seed data for the back end ([BACKEND-HANDOVER.md](BACKEND-HANDOVER.md))                                               |
| `data-pipeline` | Scripts that make the files for borders, map, journeys, clues and the back end. Nothing here runs in the app          |

## Decisions that shape the code

- **The map is one canvas**, not one per page: opening a page moves the same map, and old phones keep one drawing in memory. Outlines are simplified ahead of time; no tiles, no map key.
- **Journeys are worked out on the phone** from small road, rail and river networks. No server is needed and it works without a line once loaded.
- **The daily game is judged by the server.** The answer never reaches the phone while a round is open. The short games run on the phone and never score.
- **Private things stay on the phone** (notes, photos of a visit, recent places), kept apart per account (`src/lib/storage/mine.ts`).
- **First paint without the app:** `index.html` draws the first home screen itself. Change it together with the home page; a test compares the two.

## Settings

Read from the environment when the app is built. None is a secret: what begins with `VITE_` ends up in the app.

| Setting                                                                                           | Value                       | For                                                                           |
| ------------------------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------- |
| `VITE_API_MODE`                                                                                   | `mock`, or not set          | Sample answers inside the browser. Never for the real app: `build` stops then |
| `VITE_API_BASE_URL`                                                                               | an address, or `/api/v1`    | Where the API is                                                              |
| `API_PROXY`                                                                                       | `http://localhost:9090`     | `dev` and `preview` pass `/api` on to this server                             |
| `VITE_AUTH_ADAPTER`                                                                               | `oidc` unless you say other | Sign-in, with the settings in the next row: [ACCOUNTS.md](ACCOUNTS.md)        |
| `VITE_AUTH_SSO`, `VITE_AUTH_CSRF_COOKIE`, `VITE_OIDC_ISSUER`, `VITE_OIDC_CLIENT_ID`, `VITE_GUEST` |                             | The same                                                                      |
| `VITE_MOCK_*`, `MOCK_*`                                                                           |                             | Slow lines and failures in the sample server: `mocks/README.md`               |
| `VITE_OFFLINE`                                                                                    | `0`, or not set             | `0` removes the service worker from every phone: "Without a line" below       |

Recipes: [WIRE-UP.md](WIRE-UP.md).

## Commands

| `corepack pnpm ...`                                                      | Does                                                              |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `dev`                                                                    | The app while you work on it                                      |
| `demo`, `build:demo`                                                     | The demo, built and served; the demo as plain files in `dist/web` |
| `build`, `preview`                                                       | The real app in `dist/`; look at it                               |
| `mock:serve`                                                             | The sample server alone: `mocks/README.md`                        |
| `typecheck`, `lint`, `test`, `format`                                    | Checks; the last one puts files in shape                          |
| `test:contract`, `test:mock-api`, `data:test`                            | Parts of the tests                                                |
| `api:lint`, `api:gen`, `api:check`, `api:bundle`                         | The contract: `api/README.md`                                     |
| `data:build`, `data:admin`, `data:geo`, `data:fixtures`, `data:validate` | Borders and names from new files: `data-pipeline/README.md`       |
| `seed`                                                                   | Data for the back end, `handover/seed/`                           |
| `smoke87:install`, `smoke87`                                             | The build in a real Chromium 87: `tests/smoke-chrome87/README.md` |

## What the checks hold

- **Old phones, one floor:** `browserslist` in `package.json` and `FLOOR` in `vite.config.ts` say Chrome 84; keep them the same. TypeScript knows only ES2020, so `.at()` or `replaceAll` fail the type check. ESLint catches `structuredClone`, `crypto.randomUUID` and `AbortSignal.timeout`, Stylelint `aspect-ratio`, `dvh`, `:has()`, `:is()` and container queries.
- **Folders:** `eslint.config.js` says who may import whom. Features never import each other; `src/ui` knows only `src/lib`, `src/i18n` and styles; only `src/api` calls `fetch`; only `src/permissions` reads rights.
- **The contract:** a test compares `api/` with the calls in `src/`, another every sample answer with its schema.
- **Packages** are pinned. Nothing younger than 14 days is taken, and no install script runs but esbuild's (`pnpm-workspace.yaml`).

## Without a line

A service worker (`src/sw`, built to `/sw.js` by `scripts/offline.ts`) opens the app, and what was seen before, on a bad line or without one. `dev` has none.

| What                                                 | Comes from                                                                                  | Is stored                                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| A page: `index.html`, whatever the address           | The network for 3 seconds, then the phone                                                   | When the worker is installed, with all that the page loads by itself  |
| Files of the build: code, styles, font, `geo/*.json` | The phone, once they are there                                                              | When used. The rest when the phone is idle, not with data saver or 2G |
| Answers that are the same for everybody              | The network for 3 seconds, then the phone. After one timeout, the phone at once for a while | When read; 250 at most, for 30 days at most                           |
| Photos under `/photos`                               | The phone; after a day it also asks the network                                             | When seen; 60 at most, for 30 days at most                            |
| Everything else                                      | The network; the worker stays out of it                                                     | Never                                                                 |

- **Private things are never stored.** `src/sw/where.ts` lists what may be: the atlas, areas, centres, guides, outlines. `/me`, `/account`, `/auth`, `/game`, uploads, searches and writes are not on it, and a new endpoint stays out until somebody adds it. Answers are stored under their address alone, without the token. Signing out, or another person signing in, deletes answers and photos. When the shape of an answer changes, raise the number of `CONTENT` in `src/lib/offline/stores.ts`.
- **Who is reading?** `GET /me` is not stored either. When it gives no answer in 3 seconds, a signed-in person reads on with a guest's rights; own district, visits and account come with the line (`src/app/shell/SessionLayout.tsx`).
- **One build, one store.** The worker carries the list of its build's files and stores no others. A new worker takes along what was used on this phone, in its new version, and deletes the old store when it takes over.
- **On a bad line** the page of a new version counts as arrived only with its scripts and styles; until then the stored version opens.
- **A new version** is looked for at the start and when the app comes back to the front, at most once an hour (`src/app/offline/register.ts`); the browser itself also looks whenever a page is opened. If the open page is older, one line above the bar offers the new one. Whoever ignores it gets it at the next fresh start. If the page is the new one already, the worker changes without a word.
- **Old files gone.** When an open page asks for code that the server no longer has, the app loads itself again, once per file and build (`src/app/offline/missing.ts`).
- **What can't come says so** with `ui/kit/Coming`: no line, or a slow one, a way to try again and a way back. "Not found" is only said when the server has said it.

### Switching it off for everybody

If the worker ever misbehaves: build with `VITE_OFFLINE=0` and put that build on the server. Its `/sw.js` removes the worker and all it stored from each phone the next time the app is opened there, and loads the page again. Leave that file on the server for some months, because a phone that never fetches it keeps the old worker. Deleting `/sw.js` does not switch anything off. A build without the setting switches it on again.

### What the server must send

`vercel.json` does this for the demo and `mocks/server.ts` for tests; BRAC's server needs the same.

| Address                                              | Headers and rules                                                                                                              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| All                                                  | HTTPS (without it there is no worker, and the app works as before). With a CSP: `worker-src 'self'`                            |
| `/sw.js`                                             | `Content-Type: text/javascript`, `Cache-Control: no-cache`. Never `index.html` in its place                                    |
| Pages (any address without a file gets `index.html`) | `Cache-Control: no-cache`, better with an `ETag`                                                                               |
| `/assets/*`                                          | `Cache-Control: public, max-age=31536000, immutable`; a missing file is a 404, not `index.html`                                |
| `/geo/*`, `/fonts/*`, `/places/*`, `/photos/*`       | `no-cache` or a short time, with an `ETag`                                                                                     |
| API                                                  | As in [BACKEND-HANDOVER.md](BACKEND-HANDOVER.md): `private, no-cache` and an `ETag`. An answer with `no-store` is never stored |

Put a new build's files on the server before its `index.html` and `/sw.js`. Proof of all this in a real Chrome: `python tests/tools/offline.py real`, and again with `demo`.
