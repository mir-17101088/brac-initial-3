# data-pipeline

Scripts that make files for the app ahead of time. Node 24 runs the TypeScript as it is. Nothing here
runs in the app.

## Borders and names: `corepack pnpm data:build`

About 25 seconds. Run it when new borders come. It needs the two large files in `sources/` (README
there). `node data-pipeline/run-all.ts <step> <step>` runs only some steps.

| Step           | Alone                               | Writes                                                                                                                            |
| -------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `admin-master` | `data:admin`                        | `out/admin-master.json`, `reports/bangla-names.md`                                                                                |
| `geo`          | `data:geo`                          | `out/geo/`, `mocks/fixtures/geo/districts/`, `reports/geo-sizes.md`                                                               |
| `fixtures`     | `data:fixtures`, with the next step | `mocks/fixtures/admin-areas.json`; outlines, marks and neighbours in `mocks/fixtures/atlas/atlas.json`                            |
| `upazilas`     |                                     | `mocks/fixtures/atlas/centre-upazilas.json`, `public/geo/upazilas.json`, missing Bangla names in the areas, `reports/upazilas.md` |
| `validate`     | `data:validate`                     | Nothing: holds the areas, outlines and guides against the contract                                                                |

Everything it writes is committed. Afterwards: `corepack pnpm seed`.

## On their own

| Script                                       | When                                                                   | Writes                                                                       |
| -------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `travel/fetch.mjs`                           | Newer OpenStreetMap data is wanted                                     | `.cache/osm/`, 115 MB, not committed                                         |
| `travel/build.ts`, `travel/water.ts`         | After that                                                             | `public/geo/travel.json`; `public/geo/water.json` and `public/geo/base.json` |
| `travel/audit.ts`, `travel/check.ts`         | After any change to journeys                                           | Nothing: `docs/ROUTE-AUDIT.md` says how to read them                         |
| `game/build-clues.ts`, `game/build-facts.ts` | Clues, facts or quiz questions changed; `scripts/` runs them by itself | `mocks/fixtures/atlas/clue-bank.json`, `src/features/play/facts.json`        |
| `district-pages/build.ts`                    | The same                                                               | `public/places/`                                                             |
| `corepack pnpm seed`                         | Centres, guides, clues or facts changed; a test fails until then       | `handover/seed/`                                                             |

`atlas/` holds what `scripts/centres.py` needs beside BRAC's list. `fonts/build.py` makes the app's one font
from `fonts/source/`; how and when stands at its top. BRAC's texts, photos and centres don't come through
here: `docs/WIRE-UP.md`.

Tests: `corepack pnpm data:test`. Those that need the large files are skipped without them.
