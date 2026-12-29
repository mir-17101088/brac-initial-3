# Hand-over to the back-end team

For BRAC's back-end team. The app is finished against a sample server that follows a written contract (`api/openapi.yaml`). You build the real server to the same contract; the screens don't change. State: 30 December 2026, contract 0.2.0. **Not yet agreed with you:** everything here can still be discussed.

**Ten minutes:** read sections 1 to 4. Then open `mocks/handlers/`: the sample server, each rule in running code.

| Word          | Means                                                             |
| ------------- | ----------------------------------------------------------------- |
| centre        | A BRAC office or service point; `service_point` in the contract   |
| guide         | BRAC's own text for one district                                  |
| map units     | Positions as `x`, `y` on the app's map, sent next to `lat`, `lon` |
| sample server | `mocks/`; also called "mock"                                      |

## 1. See it run

You need Node 24. Write `corepack pnpm` where `pnpm` is not found.

| What                                | Command                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| Install                             | `corepack pnpm install`                                                         |
| App and sample server               | `corepack pnpm demo`, then http://localhost:8090                                |
| Sample server alone                 | `node mocks/serve.mjs --port 9191`, then `http://127.0.0.1:9191/api/v1`         |
| Ask it something                    | `curl -H "Authorization: Bearer mock.staff" http://127.0.0.1:9191/api/v1/atlas` |
| Contract as one file, and as a page | `corepack pnpm api:bundle` writes `api/dist/openapi.json` and `index.html`      |
| App against your server             | `API_PROXY=http://localhost:3000 VITE_AUTH_ADAPTER=password corepack pnpm dev`  |

## 2. Build in this order

| Step | Build                                                                                                           | Then this works                         |
| ---- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1    | Import the data; `GET /atlas`, `/service-points/map`, `/admin-areas`, `/geo/districts/{id}`                     | Home, map, journeys                     |
| 2    | `GET /districts/{id}/guide`, `/districts/{id}/service-points`, `/service-points/{id}`, `/service-points/search` | Districts, upazilas, centres, search    |
| 3    | Sign-in (section 5), `GET /me`, `PATCH /me/prefs`, `/account/profile`                                           | Accounts                                |
| 4    | `/game/*`                                                                                                       | Today's district, practice, weekly list |
| 5    | `/me/footprint*`                                                                                                | My visits                               |
| 6    | Uploads, reports, stories (section 6), and a way for BRAC to accept or decline them                             | Colleagues can send something           |
| 7    | Later: `/account/deletion`, `/review/*`                                                                         | The app has no button for them yet      |

Steps 1 and 2 only read. They can go live first, behind sign-in.

## 3. Endpoints the app calls

All under `/api/v1`. "Kept" is how long the app uses an answer before it asks again; the browser then sends `If-None-Match`.

| Endpoint                                            | Called by, when                                                 | Kept   |
| --------------------------------------------------- | --------------------------------------------------------------- | ------ |
| `GET /atlas`                                        | Every page, at start: 64 districts, outlines, counts, one photo | 24 h   |
| `GET /service-points/map`                           | Every page, at start: each centre as a short row (45 KB zipped) | 24 h   |
| `GET /admin-areas`                                  | Upazila lists, "near me" on the map, quiz                       | 24 h   |
| `GET /geo/districts/{district_id}`                  | District, upazila and map pages: finer outlines                 | 24 h   |
| `GET /districts/{district_id}/guide`                | District page. 404 while BRAC has sent no text                  | 10 min |
| `GET /districts/{district_id}/service-points`       | Lists of centres, journeys                                      | 10 min |
| `GET /service-points/{id}`                          | A centre's page, its card on the map and on a journey           | 10 min |
| `GET /service-points/search?q=`                     | Search, journey picker: at a pause, from two characters on      | 10 min |
| `GET /game/today`                                   | Home, games                                                     | 1 min  |
| `POST /game/rounds`                                 | "Practice"                                                      |        |
| `POST /game/rounds/{round_id}/guesses`              | Each guess; `district_id: null` opens the next clue             |        |
| `GET`, `PUT /game/board`                            | Weekly list, account page; hide or show my name                 | 1 min  |
| `GET /me`                                           | After sign-in, after any 403                                    | 15 min |
| `PATCH /me/prefs`                                   | A changed setting; only the changed keys are sent               |        |
| `GET /me/footprint`                                 | My visits, map                                                  | 5 min  |
| `PUT`, `DELETE /me/footprint/{district_id}`         | "I was here", undo                                              |        |
| `GET`, `POST /me/corrections`                       | "Write to us": what I sent; send a report                       | 1 min  |
| `GET`, `POST /me/stories`                           | Stories: what I sent; send one                                  | 1 min  |
| `POST /uploads`, `POST /uploads/{file_id}/complete` | The photos of a story, the file of a report                     |        |
| `/account/*`                                        | Sign-in, sign-up and account pages (section 5)                  |        |

The contract holds nothing else, except what is marked `x-later: true`: the review queue (section 11) and the wish to delete an account. A test compares it with the app's code, so it stays that way.

## 4. Rules that must live on the server

The server checks everything. What the app checks as well is a courtesy, not a protection.

### Today's district (`mocks/handlers/game.ts`, `docs/GAMES.md`)

1. One district a day, the same for everybody. It changes at midnight in Dhaka (UTC+6).
2. All 64 come before one repeats. The order comes from `schedule()` in `src/lib/game/schedule.ts` and a secret. **Take a long random secret of your own and keep it off the client.** Who knows it knows every answer to come. The sample server uses the word "demo".
3. **The answer never leaves the server while the round is open:** not in `answer`, not in an id, a log line or an error text.
4. Round ids are `d<day>` (days since 1 January 1970, Dhaka) and `p<n>` for practice. Only today's daily round can be begun. Yesterday's can be finished by somebody who began it. Every other id is 404, because a guess at it would tell its answer.
5. One round per person and day. A wrong guess, or `null`, opens the next clue. Solved on clue 1 gives 5 points, on clue 5 gives 1; missed gives 0. A finished round takes no more guesses and comes back unchanged.
6. `area` lists the districts still lit: 64, 32, 16, 8, 4. The answer is among them. Send them in order of id; their order must not point to the answer (`litArea()`).
7. Clues come from the clue bank. Each district has 24 sets of four; the first 12 are for the daily round, the rest for practice, so practice never gives a day away. The fifth clue is the outline.
8. Practice never scores. The short games run on the phone and never reach you.

### Weekly list

Daily rounds only. The week starts on Sunday, Dhaka time. Ten rows; equal points share a place; `me` is the caller's own row, also outside the ten, and null before the first round of the week. A person who hides their name appears to others without it: send neutral words, no name and no id. `sample` is false on the real server.

### Search and centres (`mocks/handlers/search/`, `mocks/handlers/atlas.ts`)

Names are English; people type Bangla, or an English of their own. One request, one answer: the app never asks twice for one search. The rule stands as running code in four small files without imports from the app (`words.ts` lists, `sound.ts` how a word sounds, `vocabulary.ts` what a typed word fits, `centres.ts` order). Carry them over, or build your own: what counts is that `api/search-cases.json` passes (section 9).

1. **Words.** Cut the text at everything that is not a letter or a digit. NFC, small letters, Bangla digits as digits.
2. **Words that say nothing** (BRAC, শাখা, কেন্দ্র, জেলা, district …) are left out, unless nothing else was typed. "অফিস" is no filter either, but puts real offices first.
3. **Every other word must fit** something of the centre, in any order: name, code, upazila, district (with its old names) or kind ("হাসপাতাল", "ঋণ"). Two words that make one in the list count as one: Shib Char, Shibchar.
4. **A word fits** when it is the same, sounds the same, or is the start of a word. Sound: the consonants, those that sound alike as one, with i and u; a, e and o hardly count (Sador, Sadar, সদর). Numbers fit only whole; of a code three digits are enough.
5. **Order:** code, whole name, start of the name, all words in the name, name and place, place, kind. Then the closer spelling, then the shorter name.
6. **Nothing has every word:** send the centres with the most words, or with the same consonants, and `near: true`. A place counts more than a kind; "sadar", "bazar" or a number alone count for nothing.
7. **Answer:** at most 20 `items`, `total` for all that fit, `near`.

Work the words of each centre out when it is saved, not at each search. Over all 4,057 centres a search then takes about 3 ms on a laptop, 19 of 20 stay under 9 ms. Checked with the whole list: for "name district" and "district name", with the district in either script, each centre whose name is not used twice in its district is among the 20.

- `position`: `exact`, `approximate` (no directions button) or `unknown` (listed, not in `/service-points/map`).
- `upazila_id` is worked out from the position, not from what the list says. It is in the data files.
- `x`, `y` come from `lat`, `lon` by `toMapUnits()` in `src/lib/travel/project.ts`. Work them out when a centre is saved.

### Moderation

A story is public only once BRAC has accepted it; a report never is. Until then only the sender and the reviewers see it, files too. A declined report or story keeps its reason, in words, for the sender. People in a photo must have agreed; without that tick the server refuses the photo (422).

### Privacy and who may see what

| Data                            | Who sees it                                                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| Districts, centres, guides, map | Everybody signed in (`content.read`); guests only if BRAC allows it                           |
| Visits                          | Only the person. Private notes and photos of a visit stay on the phone                        |
| Name and points of the week     | Everybody signed in, unless the person hides the name                                         |
| What somebody sent              | The sender (`submission.read_own`) and reviewers. An accepted story everybody, a report never |
| PIN, e-mail, programme, posting | The person; reviewers see the sender's name and PIN                                           |

- Take the sender from the session, never from the request.
- No private phone numbers of staff in the centre list, only official ones.
- No names, PINs, e-mails or texts in logs and in `Problem.detail`.
- The sample tokens `Bearer mock.<name>` must not work on your server.

## 5. Sign-in

BRAC has not chosen. The app can do all three; `docs/ACCOUNTS.md` has the flows, the limits and the security rules.

| Choice                                         | App setting                  | You build                                                                              |
| ---------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------- |
| Own accounts                                   | `VITE_AUTH_ADAPTER=password` | All of `api/paths/account.yaml`                                                        |
| BRAC's single sign-on through you (our advice) | `cookie`                     | The two pages below; `/account/profile` with `editable: []`; later `/account/deletion` |
| Single sign-on straight from the browser       | `oidc`                       | Check the bearer token; `/account/profile`; later `/account/deletion`                  |

- **Session (first two):** an HttpOnly, Secure, SameSite=Lax cookie, and a second, readable cookie `XSRF-TOKEN`. The app sends its value as `X-CSRF-Token` with every write. Set and clear both together.
- `GET /auth/login?return_to=/auth/callback`: goes to BRAC's sign-on, comes back, sets both cookies, sends the browser to `return_to`. Accept only a path with one leading `/`.
- `POST /auth/logout`: a form with `csrf_token`. 403 if it doesn't match; otherwise end the session, clear both cookies, 303 to `/signin`.
- **From the browser:** public client, code with PKCE, redirect `<app>/auth/callback`, after sign-out `<app>/signin`, refresh tokens that change with each use.
- **Rights** (`capabilities` in `GET /me`, `api/capabilities.yaml`): `content.read`, `footprint.manage_own`, `submission.create`, `submission.read_own`. Today everybody who may use the app gets all four. Two more belong to the review queue.
- **Guests, if BRAC wants them:** the reads in section 3 and `POST /game/rounds*` answer without a session. Today's round of a guest moves to the account at sign-in, unless the account has already played.

## 6. Uploads, reports, stories

**Reports** (`/me/corrections`, schemas `Correction*` in `api/schemas/atlas.yaml`): the kind comes first and decides what is needed. Anything missing is 422 with the field's name.

| Kind      | Meaning                     | Needs                                        | May have                         |
| --------- | --------------------------- | -------------------------------------------- | -------------------------------- |
| `mistake` | Something is wrong          | District, section, text                      | Centre, link to the source, file |
| `missing` | Something is not there      | District, section, text                      | Centre, link to the source, file |
| `source`  | Where a fact can be checked | District, section, link or file              | Centre, text                     |
| `idea`    | A suggestion about the app  | Text; `district_id` and `section` are `null` |                                  |

Text 3 to 2,000 characters. The sections are the parts of a district's page. The file (purpose `submission_attachment`) is for the reader at BRAC only, never published. Never fetch the link from the server.

**Stories** (`/me/stories`, `api/paths/stories.yaml`): district, text of 3 to 4,000 characters, up to five photos. With photos, `photo_consent` must be true; otherwise 422 with the field code `consent_required`. The photos have the purpose `story_photo`.

**State and reason,** the same for both: `status` is `waiting` when it arrives, later `accepted` or `declined`. A declined one always has its reason in `note`, in words the sender can use; otherwise `note` is `null`. The app shows both.

**Not in the contract yet,** to be settled with you:

- An address that gives out accepted stories. The app shows none until then.
- Taking back what was sent.
- Private notes and photos of a visit. They stay on the phone.

**Files**, in three steps:

1. `POST /uploads` with name, type, size and purpose. You answer with a place to send the file, and until when.
2. The phone sends the bytes there, without the session. A signed address of your storage is best.
3. `POST /uploads/{file_id}/complete`. Now check the real type and size, scan for viruses, remove what the camera wrote into the file (place, phone), then store it.

JPEG, PNG, WebP or PDF; 10 MB a file, five files. The phone makes pictures smaller first, but enforce the limits yourself. Too late: 410 `upload_expired`; bad file: 422 `upload_rejected`.

## 7. Headers, caching, limits

| Topic                           | Rule                                                                                                                                                                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `X-Request-Id`                  | Sent with every request. Send it back in the header and in errors; write it to the log                                                                                                                                                                 |
| `Idempotency-Key`               | Sent with every POST, the same on a retry. Keep the first answer 24 hours. Same key, other body: 422 `idempotency_key_reused`. For stories and reports keep the key with the entry for good: a draft can lie on a phone for days before its second try |
| Reads                           | `ETag` and `Cache-Control: private, no-cache`; 304 when nothing changed. No shared cache: answers belong to a signed-in person                                                                                                                         |
| Never store                     | `no-store` on errors and on addresses that expire soon                                                                                                                                                                                                 |
| Good to keep in your own memory | `/atlas`, `/service-points/map`, `/admin-areas`, `/geo/districts/*`: they change only with an import                                                                                                                                                   |
| Compression                     | gzip or Brotli on all JSON. Phones are slow: the app gives up after 15 seconds on a read, 60 on a write, body included                                                                                                                                 |
| Retries                         | The app repeats 429, 502, 503, 504 and lost connections twice, after about 1 and 3 seconds, or after `Retry-After` (up to 30). Never PATCH, never 500                                                                                                  |
| Lists                           | Come whole. Only the review queue (later) has pages                                                                                                                                                                                                    |
| Unknown query parameter         | 400 `unknown_parameter`                                                                                                                                                                                                                                |
| Other address than the app's    | Allow the app's origin with these headers and expose `X-Request-Id`, `ETag`, `Retry-After`. Same address is simpler, and needed for cookies                                                                                                            |
| Serving the app itself          | The service worker needs a few headers: "What the server must send" in [ARCHITECTURE.md](ARCHITECTURE.md)                                                                                                                                              |

Every key in an answer is always there: `null` means "not supplied yet", `[]` means "none". Numbers are plain; the app writes Bangla digits. Times carry an offset (`2026-12-29T09:30:00+06:00`).

## 8. Errors

`application/problem+json` with `status`, `code`, `request_id`, and `errors[]` for single fields. All codes with their meaning: `api/errors.yaml`.

```json
{
  "type": "about:blank",
  "title": "Unprocessable Content",
  "status": 422,
  "code": "validation_failed",
  "errors": [
    {
      "field": "text",
      "code": "too_short",
      "message": { "bn": "আরও একটু লিখুন", "en": "Write a little more" }
    }
  ],
  "request_id": "c4d5e6f7-0819-4a2b-b3c4-d5e6f708192a"
}
```

Three that are easy to get wrong:

- **401 only means "no session, or it has ended".** The app then asks the person to sign in again.
- **Wrong PIN or password is 422** `sign_in_failed`, and never says which one was wrong.
- **Too many tries is 403** `too_many_tries` with `retry_after`, not 429: the app would repeat a 429 by itself.

## 9. Test your server against the contract

```sh
CONTRACT_BASE_URL=https://<server>/api/v1 CONTRACT_TOKEN=<token> corepack pnpm exec vitest run tests/contract/live.test.ts
```

It only reads: the GETs of section 3 (all but `/service-points/{id}`), `/account/options` and `/account/profile`, each compared with its schema. Then the searches of `api/search-cases.json`; every declined report and story must have its reason; last a 404 and an unknown parameter. `CONTRACT_DISTRICT` picks the district (82, Rajbari, unless you say otherwise). See it pass first against the sample server: port 9191 as in section 1, token `mock.staff`.

It does not test writes, the game's rules or rights. For those read `tests/mock-api/` and `mocks/handlers/account.test.ts`: they say what the sample server must do, and yours too. After a change in `api/`: `corepack pnpm api:lint`, `api:gen`, `typecheck`. The type errors show each place in the app that has to follow.

## 10. Data to import

`handover/seed/` (its README names every file, field, source and licence). Clues and texts are BRAC's or sourced; don't invent more. Photos, rivers and roads are files of the app and don't pass through you. If you ever serve photos yourself: the app asks for `<src>.webp` and `<src>-600.webp`, and for a large picture at the top of a page also for the two small blurred copies that `scripts/mist.py` makes.

## 11. Later: a review page

Not part of the app; it belongs to your admin panel. `api/paths/review.yaml` describes a queue in three calls: the list (what is waiting, the oldest first), one item, and the decision: `accepted`, or `declined` with a reason. An item holds the report or story in the shape its sender sees, with the sender's name and PIN and the files. If two people decide at once, the second gets 409 `already_decided`. The rights are `review.read` and `review.decide`, for one district or for all. The sample server has none of it.

## 12. Questions for you

1. Which sign-in, and can your server hold the session (our advice)?
2. Is the API on the same address as the app?
3. Where are files stored, and can the storage give signed addresses?
4. Who sends the e-mail with the six digits, and how fast does it arrive?
5. Is there a staff list to check a PIN against?
6. Who enters guides and centres later: your panel, or our workbook and an import?
7. Do you want a test server that we can reach, and from when?
8. How long are sessions, visits and deleted accounts kept? BRAC decides, you know what is possible.
