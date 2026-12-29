# Data model

What the app knows, how the parts hang together, and how values are written. Fields in full: `api/schemas/`. Data to start with: `handover/seed/`. The table names are a proposal; the contract fixes only what goes over the line.

```mermaid
erDiagram
  DIVISION ||--|{ DISTRICT : has
  DISTRICT ||--|{ UPAZILA : has
  DISTRICT ||--o{ CENTRE : has
  UPAZILA |o--o{ CENTRE : "holds, by position"
  CENTRE_TYPE ||--o{ CENTRE : groups
  LANDSCAPE }o--o{ DISTRICT : covers
  DISTRICT ||--o| GUIDE : "has BRAC's text"
  DISTRICT ||--|{ CLUE : has
  ACCOUNT }o--o| DISTRICT : "is posted to"
  ACCOUNT ||--o{ VISIT : marks
  DISTRICT ||--o{ VISIT : "is visited"
  ACCOUNT ||--o{ ROUND : plays
  ACCOUNT ||--o{ REPORT : sends
  ACCOUNT ||--o{ STORY : sends
  DISTRICT ||--o{ REPORT : "is about"
  DISTRICT ||--o{ STORY : "is about"
  STORY ||--o{ FILE : shows
  REPORT ||--o| FILE : shows
```

## Reference data (changes with an import)

| Entity                 | Key                        | Belongs to                            | Good to know                                                                                         |
| ---------------------- | -------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Division               | `id`, two digits           |                                       | 8                                                                                                    |
| District               | `id`, two digits; `slug`   | division                              | 64. Counts of centres are worked out from the centre list, never typed in                            |
| Upazila                | `id`, eight digits; `slug` | district                              | 595: 495 upazilas, 100 areas of cities. Digits five and six say which city corporation; `00` is none |
| Centre (service point) | `id`, a text; `code`       | district, upazila (may be null), type | 4,080. The `id` stays when a new list comes, so links and visits go on working                       |
| Centre type            | `id`, for example `mf`     |                                       | 15 groups for the map. BRAC's own name for the kind is in `kind`                                     |
| Landscape              | `id`                       | many districts                        | Haor, coast, hills, char                                                                             |
| Guide                  | `district_id`              | district                              | One document per district with BRAC's 15 sections. `null` in a section: nothing supplied             |
| Clue, set, fact        | `id`; place in the list    | district                              | Server only. A set is four clues; the fifth clue is the outline                                      |

## What people make

State of 30 December 2026. What is not settled about reports and stories: `docs/BACKEND-HANDOVER.md`, section 6.

| Entity           | Key                                 | Good to know                                                                                                                |
| ---------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Account          | `id`; PIN and e-mail each only once | Name, programme, posting (district, maybe upazila), settings, hides name or not, wish to be deleted                         |
| Session          | a random value                      | Kept as a cookie; ends at sign-out, and all of them after a forgotten password                                              |
| Visit            | account + district                  | One each. The time comes from the phone (`marked_at`), because it may have been offline. Private                            |
| Round            | account + round id                  | `d20816` is the daily round of day 20,816 since 1 January 1970, `p3` the third practice. Step, wrong guesses, state, points |
| Points of a week | account + Sunday                    | A sum over daily rounds; needs no table of its own                                                                          |
| Report           | `id`                                | Kind, district, section, centre, text, link, one file, state, reason. Never public                                          |
| Story            | `id`                                | District, text, up to five photos, state, reason. Public once accepted                                                      |
| File             | `file_id`                           | Belongs to one story or report. A story's photos become public with it, a report's file never                               |

**State and reason** are the same for reports and stories: `waiting`, then `accepted` or `declined`. A declined one always has its reason in words, in `note`.

Notes and photos of a visit, recent places, best scores and drafts stay on the phone.

## How values are written

- **Names.** Bangla first. In `/atlas`, centres and guides a name is plain Bangla text with the English beside it (`name_en`), for search only. In `/admin-areas` it is a pair, `{ "bn": "...", "en": "..." }`; `bn` is null where nobody has given us the Bangla. Centre names are English, as in BRAC's list; `area` holds the Bangla name of the place.
- **Slugs** are lower-case Latin letters with hyphens, for addresses: `/d/rajbari`. Upazila slugs are unique in the whole country: a name used twice carries the district (`kaliganj-gazipur`). Never change one that is in use.
- **Ids are texts,** also when they look like numbers: `"01"`, not 1.
- **Numbers** plain, without separators; the app writes Bangla digits. Points, metres and kilometres as numbers, no units in the value. A figure that BRAC words itself (`"৫৫০+"`) is text.
- **Times** in ISO 8601 with offset. Days and weeks of the game follow Dhaka (UTC+6); the week starts on Sunday.
- **Phones** only official ones, as they are dialled (`"999"`).
- **Missing** is `null` ("not supplied yet"), none is `[]`. A key is never left out.

## Positions

- `lat`, `lon` in degrees (WGS 84), as BRAC supplies them. `position` says how far to trust them:

  | Value         | Means                                | In the app                     |
  | ------------- | ------------------------------------ | ------------------------------ |
  | `exact`       | The place itself                     | Pin, way there                 |
  | `approximate` | Somewhere near: the area, the bazaar | Pin with a note, no directions |
  | `unknown`     | None, or one that cannot be right    | In lists only                  |

- `x`, `y` are the same place in map units, so that phones calculate nothing. The formula is `toMapUnits()` in `src/lib/travel/project.ts` (web mercator, scaled and shifted). One unit is about half a kilometre. One decimal is enough.
- `/geo/districts/{id}` has a finer scale of its own; its `projection` says which.
- Outlines are SVG paths in the same units. `mark` is the outline in a box of 64 by 64.
- A centre's upazila is the one whose outline holds its position (`data-pipeline/upazilas/build.ts`). BRAC's own entry, sometimes older, stays in `upazila`.
