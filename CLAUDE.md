# BRAC district app: working notes

Phone-first web app in Bangla for BRAC staff: 64 districts, 4,080 BRAC centres, journeys, games, my visits, accounts. This repository holds the front end, the API contract (`api/`) and a sample server that keeps to it (`mocks/`). The back end is built elsewhere, against the contract.

## Where things are

| Looking for                                   | Open                                                                         |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| What works, what is still missing             | `STATUS.md`                                                                  |
| Building the server                           | `docs/BACKEND-HANDOVER.md`, then `api/`, `mocks/handlers/`, `handover/seed/` |
| How the app is built, its addresses, parts    | `docs/ARCHITECTURE.md`, `docs/ROUTES.md`, `docs/COMPONENTS.md`               |
| BRAC's texts, photos, centre list; going live | `docs/WIRE-UP.md`                                                            |
| What the app must do, and why it is this way  | `docs/PRD.md`, `docs/DECISIONS.md`                                           |
| One feature                                   | `src/features/<name>/`                                                       |

## Commands

Node 24. Write `corepack pnpm` where `pnpm` is not found. Settings for all of them: `.env.example`.

| What                                              | Command                                                                             |
| ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Install                                           | `pnpm install --frozen-lockfile`                                                    |
| App with the sample answers                       | `pnpm demo`, or while working: `VITE_API_MODE=mock VITE_AUTH_ADAPTER=mock pnpm dev` |
| App against your server                           | `API_PROXY=http://localhost:8000 VITE_AUTH_ADAPTER=cookie pnpm dev`                 |
| Checks                                            | `pnpm typecheck`, `pnpm lint`, `pnpm test`                                          |
| After a change in `api/`                          | `pnpm api:lint`, `pnpm api:gen`, `pnpm typecheck`                                   |
| After a change to centres, guides, clues or facts | `pnpm seed`                                                                         |
| Build for the real server                         | `VITE_AUTH_ADAPTER=cookie pnpm build`, output in `dist/`                            |

## Rules

- **No invented facts, people, quotes, photos or figures.** Missing: show "তথ্য আসছে" and list it in `docs/PLACEHOLDERS.md`. Estimates carry "~". BRAC's own text stays word for word. A fact from outside needs its source beside it in `content/`.
- **Bangla only** in the interface, Bangla digits (`src/lib/format`), short everyday words, no em dash, no emoji. Centre names stay in English (`lang="en"`), as BRAC's list has them.
- **Design:** one primary focus per screen, an easy way back from every page, little colour. Magenta is a BRAC light or the one main button; amber is yours or selected. Sizes, spacing and colours come from `src/styles/tokens-atlas.css`.
- **Old phones:** Chrome 84 is the floor (no `aspect-ratio`, `:has`, `:is`, `inset`, `dvh`, container queries, `color-mix`, `.at()`, `replaceAll`). Animate only `transform` and `opacity`; every movement has a still version (`html.rm`, `html.lite`). Works down to 320 px. Touch targets 44 px or more.
- **No CDN.** Fonts, pictures and libraries are served by the app itself. Think twice before adding a dependency: phones are old and lines are slow.
- **Code:** only `src/api/` calls the API; links go through `src/lib/paths`; a feature never imports another feature. Comments say why, not what.
- **Privacy:** no personal phone numbers, e-mail addresses or PINs in the repository, in logs or in error texts. BRAC's original lists stay out of it (`.gitignore`).

## Traps

- `index.html` draws the first home screen before the app starts. Change it together with the home page and `stageHeight()` in `src/ui/atlas/AtlasProvider.tsx`.
- One canvas map lives behind all pages. A page asks for a view with `useStage()`; it never draws a map of its own.
- Every new `GET /me/...` needs its answer for guests in `ANSWERS` (`src/auth/guest.ts`). Buttons that need an account go through `useWithAccount()`. Anything kept on the phone for a person goes through `src/lib/storage/mine.ts`.
- A card or a picker is a step in the browser's history: the first one is pushed, the next ones replace it, closing goes back. Keep to this on new pages.
- Take screenshots against a build, not the dev server; it is much faster.
- In Git Bash on Windows set `MSYS_NO_PATHCONV=1` when an argument starts with `/`.
