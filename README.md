# BRAC district app

A phone-first web app for BRAC staff: 64 districts of Bangladesh on one living map, with 4,080 BRAC centres, a daily guessing game, journeys between places and a record of the districts you have visited. In Bangla.

This repository holds the whole front end, the API contract and a sample server that keeps to it. The app runs today on sample answers; BRAC's back-end team builds the real server. What works and what is missing: [STATUS.md](STATUS.md).

## You build the back end? Start here

1. **Read** [docs/BACKEND-HANDOVER.md](docs/BACKEND-HANDOVER.md), sections 1 to 4: what to build in which order, every endpoint, the rules that must live on the server.
2. **The contract** is `api/openapi.yaml`. `pnpm api:bundle` writes it as one file and as a page to browse (`api/dist/`).
3. **The data to import** lies in `handover/seed/`; its README names every file, field, source and licence.
4. **The reference** is the sample server: `pnpm mock:serve --port 9191`, then `http://127.0.0.1:9191/api/v1` with the header `Authorization: Bearer mock.staff`. Each rule stands in running code in `mocks/handlers/`.
5. **The app against your server** at another address: write `API_PROXY=http://localhost:8000` and `VITE_AUTH_ADAPTER=cookie` into `.env.local`, then `pnpm dev`. Requests to `/api/v1` go to your server. All settings: [.env.example](.env.example).
6. **Test your server** against the contract: set `CONTRACT_BASE_URL` and `CONTRACT_TOKEN`, then `pnpm exec vitest run tests/contract/live.test.ts` (section 9 of the hand-over).
7. **Build it without Vercel:** `pnpm build`, with the same sign-in setting. Serve `dist/` with any web server: files as they are, `/api` to your back end, every other address answers `index.html`. Details: [docs/WIRE-UP.md](docs/WIRE-UP.md), recipes 4 to 6.
8. **Only for the demo on Vercel:** `vercel.json` and `mocks/build-demo.mjs`. Ignore or delete both; nothing else needs them.

## See it

You need [Node 24](https://nodejs.org). The first two commands are needed once:

```
corepack enable
pnpm install
pnpm demo
```

Then open http://localhost:8090. A phone on the same Wi-Fi can use the second address the last command prints. On Windows, double-clicking `OPEN-DEMO.cmd` does the last step too. If `pnpm` is not found, write `corepack pnpm` instead.

## What to show

1. **Home.** The country with 4,080 centres; choose a kind of centre and only those stay lit. Below: what BRAC is, and its story year by year (`/brac`).
2. **Find a centre** by name, place, kind or code, in Bangla or English, and the way there.
3. **Rajbari** and **Tangail**, the two districts with full text. Rajbari's is BRAC's own; Tangail's is a draft and says so.
4. **Any other district.** Its centres and upazilas, facts worked out from the data, sourced facts, and one short list of what is still coming.
5. **The games** (`খেলা`). Today's district counts for the weekly list; the quiz, the 60-second game and `কত দূর?` are for a spare minute.
6. **A journey** (`পথ`), for example Dhaka to Tangail by road, with the BRAC centres along the way.
7. **Sign up**, then mark a visit, keep a note and a photo, send a story.

## Put it online

The repository is ready for Vercel: import it and deploy, no settings to change (`vercel.json` has them; if Vercel asks for a Node version, choose 24). The sample answers are built in, so there is no server to run. Every visitor starts fresh, and their visits and games stay in their own browser. Search engines are told not to list it.

## Good to know

`?theme=light` or `?theme=dark` at the end of an address forces the day or night look.

## What is only for the demo

- Names and points on the weekly list, the visits already marked and the signed-in person are samples.
- Photos are stand-ins from Wikimedia Commons, each with its credit.
- 62 districts have no text from BRAC yet.
- Local emergency numbers have not been checked, so the app shows 999 and 102 only.
- The daily game has clues for all 64 districts, but they were not re-checked one by one.
- Distances follow the mapped roads; times are estimates.

## More to read

How it is built: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/ROUTES.md](docs/ROUTES.md), [docs/COMPONENTS.md](docs/COMPONENTS.md). What it must do and why it is this way: [docs/PRD.md](docs/PRD.md), [docs/DECISIONS.md](docs/DECISIONS.md). When BRAC's texts, photos or a new list of centres arrive: [docs/WIRE-UP.md](docs/WIRE-UP.md).

Map data © OpenStreetMap contributors (ODbL). Anek Bangla font: SIL Open Font Licence.

Design and front end: Mir Rownak, for BRAC.
