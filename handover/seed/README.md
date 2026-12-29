# Data for the back end

Written by `corepack pnpm seed` from the app's own files; don't edit by hand. UTF-8 JSON, one row a line. A test (`tests/contract/seed.test.ts`) holds every row against the contract, looks for private numbers and e-mails, and fails when a file is out of date.

**`clue-bank.json` stays on the server.** While a round is open its answer never leaves it: no district, no clue id, not this file.

| File                   | Rows  | One row is                                                   | Schema in the contract | Source |
| ---------------------- | ----- | ------------------------------------------------------------ | ---------------------- | ------ |
| `divisions.json`       | 8     | A division                                                   | `Division`             | A      |
| `districts.json`       | 64    | A district as `GET /atlas` sends it                          | `AtlasDistrict`        | A, B   |
| `district-index.json`  | 64    | The same district as `GET /admin-areas` sends it             | `DistrictIndexEntry`   | A      |
| `upazilas.json`        | 595   | 495 upazilas and 100 city areas                              | `Upazila`              | A      |
| `centre-types.json`    | 15    | A kind of centre: `id`, Bangla `name`, `count`               | in `Atlas`             | B      |
| `centres.json`         | 4,080 | A BRAC centre                                                | `ServicePoint`         | B      |
| `landscapes.json`      | 4     | Haor, coast, hills, char, with their districts               | `Landscape`            | D      |
| `guides.json`          | 2     | BRAC's text for Rajbari; a draft for Tangail (`draft: true`) | `DistrictGuide`        | B, D   |
| `clue-bank.json`       | 64    | The clues of a district for the daily game                   | none, see below        | A to D |
| `facts-brac.json`      | 84    | A fact about BRAC                                            | none, see below        | D      |
| `facts-districts.json` | 206   | A fact about a district                                      | none, see below        | D      |

The fields of rows with a schema are explained in `api/schemas/atlas.yaml` and `api/schemas/areas.yaml`. The finer outlines for `GET /geo/districts/{id}` are 64 files in `mocks/fixtures/geo/districts/`; serve them as they are (source A).

## Fields that matter most

- **Districts:** `id` two-digit BBS code, `slug` for addresses, `name`, `name_en`, `division_id`, `outline` and `mark` (SVG paths), `label` (where the name stands), `neighbours`, `upazila_count` (null in the eight districts whose list mixes in city thanas), `point_total`, `points_by_type`, `picture`, `has_guide`. In the index: `order` within the division, `updated_at`.
- **Upazilas:** `id` eight-digit code, `district_id`, `slug`, `name` (`bn` is null for 16), `order`.
- **Centres:** `id`, `code`, `name` (English, as BRAC writes it), `type` (our group), `kind` (BRAC's name for it), `district_id`, `upazila_id` (worked out from the position), `upazila` (as BRAC writes it), `area` (Bangla), `address` (filled for 125), `lat`, `lon`, `x`, `y` (map units), `position` (`exact`, `approximate`, `unknown`).
- **Clue bank:** `notice`, `version`, `daily_sets` (12), then per district: `district_id`; `clues` with `id`, `tier` (1 hardest to 4 easiest), `kind`, `text`, `true_for` (in how many districts it is true), `source` (null when worked out from our data); `facts` (shown after the round) with `text`, `source`; `sets`: 24 lists of four places in `clues`, the first 12 for the daily round, the others for practice.
- **Facts:** Bangla text `bn`, `source_title`, `source_url`, `confidence` (`medium`: one weaker source, keep out of the daily game). About BRAC also `id`, `topic`, `title_bn`, `value_bn`, `as_of`, `accessed`, `use`, `note`; about districts `district_id`, `slug`, `kind`, `tier`, `shared_with`.

## Sources and licences

| Key | Source                                                                                                                          | May be used                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| A   | List and outlines of upazilas with BBS codes (`upazila.json`), as supplied to us; Bangla names partly from BRAC's own addresses | Origin and licence of the outlines are **not known**: BRAC should confirm before anything is public  |
| B   | BRAC: list of centres, workbook for Rajbari                                                                                     | BRAC's own, internal                                                                                 |
| C   | OpenStreetMap: rivers, roads, railways (only behind some clues)                                                                 | ODbL 1.0, credit "© OpenStreetMap contributors"                                                      |
| D   | Our own short Bangla text from the pages named in each row, in `docs/SOURCES.md`                                                | Facts with their source; photos named in `picture` and `photo`: Wikimedia Commons, credit in the row |
