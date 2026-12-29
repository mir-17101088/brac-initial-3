# Games

How the games draw, what the back end must keep to, and what is left. Numbers from 29 December 2026.

## Chance

- `src/lib/game/random.ts`: one generator (sfc32), whole numbers without bias, shuffle. Seed from the phone's random source; fixed in tests.
- `src/lib/game/bag.ts`: draws without repeats. A bag is remembered on the phone (`bd.game.bags.1`), goes on at the next visit, and keeps the last 8 back when it is filled again. Works with a full or blocked store.

## Today's district (rules for the back end)

- Clue bank: `mocks/fixtures/atlas/clue-bank.json`, made by `node data-pipeline/game/build-clues.ts`. It can be imported as it is: 64 districts, 2,330 clues (196 of them sourced facts about districts, only those the research marked as proven) in four tiers (1 is said first and leaves the most districts), 24 sets of four clues per district.
- `sets` holds places in `clues`. The first `daily_sets` (12) are for the daily game, the other 12 for practice, so practice never gives a daily round away. 12 x 64 = 768 days without the same set.
- Order (`src/lib/game/schedule.ts`): all 64 districts come before one repeats; between two rounds with the same district lie more than 20 days, also from one cycle to the next. The mock uses the secret "demo": **the real server needs a long random secret of its own**, or anyone can work out the answers.
- A daily round changes at midnight in Dhaka. Only today's id exists (yesterday's only if it was begun); any other id is 404, because a guess at it would tell its answer.
- Lit area: 64, 32, 16, 8, 4 districts. The map is cut in half along random lines that do not depend on the answer, and the ids are sent in order of id.
- `answer` stays null while the round is open; the outline comes with the fifth clue. Points 5, 4, 3, 2, 1. Practice never scores. The week starts on Sunday; ties share a place.
- Every data clue is a sentence with a test (`data-pipeline/game/clues.ts`); the script stops if one is not true. "Maybe" (a closed railway, a river whose name is disputed) counts as true for the others and is never said of the district itself.

## Short games

- 60 seconds: 28 big districts, then 22 middling, then 14 small, one bag for each size.
- How far: five pairs, 40 to 120 km first, 250 to 420 km last; towns come from one bag.
- Quiz (`quiz.ts`, `QuizPage.tsx`): ten questions, 17 kinds (16 in use), four levels: two right in a row make it harder, one wrong easier. No kind twice in a row; a question comes back only when its kind has run out. 66 questions about BRAC come from `content/brac-facts.json` through `node data-pipeline/game/build-facts.ts`, which writes `src/features/play/facts.json`.

## Known flaws in the sources

- The official upazila list has city thanas in eight districts, names that occur twice, and about 14 misspelled ones. Games leave them out (`src/lib/game/upazilas.ts`).

## Left to do

1. `src/features/play/quiz.ts`, kind `district-fact`: written, but it has no facts. All proven district facts are clues of the daily game, and no fact may be both (the phone would hold the answer). Needs more facts in `content/district-facts.json`.
2. Show `source` after a quiz answer (`QuizPage.tsx`): every BRAC question carries title and link already.
3. Contract: move the game parts of `api/paths/atlas.yaml` and `api/schemas/atlas.yaml` to files of their own, add `answer.source` (the bank has it), then `corepack pnpm api:gen`.
4. 60 seconds by upazila or by outline (`dash.ts`, `DashPage.tsx`); How far between a centre and a town (`far.ts`).
5. What was learned on the results of 60 seconds and How far.
6. A script that counts the possible questions of every game, and its numbers here.
7. Look at and play in a browser: today's district, 60 seconds and How far after these changes; the quiz in the light theme. Seen so far: hub at 390x844, a full quiz at 390x844 and 320x568, dark theme, before the BRAC questions came in.
8. Tests to run once more together: `mocks`, `tests/mock-api`, `tests/contract`. Passed so far: all tests of the games.
