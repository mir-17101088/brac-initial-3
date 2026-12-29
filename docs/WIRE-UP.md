# When something arrives from BRAC

One recipe per event. Each has the command, the check and what to look at. All commands run in the project folder, in Git Bash.

**You need:** Node 24, the packages (`corepack pnpm install --offline --frozen-lockfile`), Python 3.11 or newer with `openpyxl` and `Pillow`. Start from a clean `git status`, on a branch of its own. Nothing here pushes or publishes.

**To see the app:** `corepack pnpm build:demo`, then `node mocks/serve.mjs --app dist/web --port 8090`, then open `http://127.0.0.1:8090/?as=staff`. A district is `/d/<name>`, for example `/d/rajbari`; add `?theme=dark` for the night colours.

**What is still missing** stands in `docs/PLACEHOLDERS.md`. The scripts write that list; don't edit it by hand.

**Never into the repo:** personal phone numbers, e-mail addresses, PINs. The scripts leave them out and say so. BRAC's own lists and original photos lie in folders that git ignores.

## 1. Texts and figures

1. **Which file is it?**
   - Our workbook, filled in: save it as `intake/brac-content.xlsx`.
   - BRAC's own (one column per district): `python scripts/intake.py --from-brac "<file>"`. It writes `intake/from-brac.xlsx`. Settle the yellow rows there; the sheet "দেখে নিন" says what to do with each. Then add `--book intake/from-brac.xlsx` to the commands below.
2. **Check, changes nothing:** `python scripts/intake.py --check`
   - "To fix" was left out, with sheet and row. Correct it or send the list back to BRAC. The rest goes in without it.
   - "To look at" went in as it is: too long for a phone, English digits, a number nobody has checked.
3. **Take it in:** `python scripts/intake.py`. It writes the district pages (`mocks/fixtures/atlas/guides/`), `content/`, the quiz and clue files, and the list of what is missing.
4. **Test:** `corepack pnpm exec vitest run tests/contract/content.test.ts tests/mock-api`
5. **Look at** three districts, one full, one with few sections, one with long texts, at 320 and 390 wide: the line under the name, the introduction and its "আরও পড়ুন", the risks on the map, the emergency numbers (call one).
6. **Commit** the workbook with everything the script wrote.

How it decides: a sheet that has rows for a district replaces that list on its page; a sheet without rows changes nothing, so files can come one after the other. An empty cell keeps what the app has, a dash (`-`) clears it. A district gets its page as soon as the first sheet has its line and introduction. Local emergency numbers show only with a date of checking.

A fresh workbook to send to BRAC, with everything the app has now: `python scripts/intake.py --template` (the old one stays beside it as `.before.xlsx`).

## 2. Photos

1. Put them here, as they came from the camera, 1,200 pixels or more on the long side:
   - `intake/photos/<district>/`: any name. The district's folder name stands in the workbook's last sheet. Write the file name into the photo column of the row it belongs to; "বড় ছবি" on the first sheet is the large picture at the top of the page.
   - `intake/photos/pages/<id>.jpg`: home and the pages about BRAC. The ids are in `intake/photo-places.json`; `home-top` is the large picture of home.
   - `intake/photos/landscapes/<haor|coast|hills|char>.jpg`.
2. One line for each in `intake/photos/credits.csv` (save as "CSV UTF-8"): file (`rajbari/ghat.jpg`), who took it, terms, and whether the people in it agreed ("না" keeps it out).
3. `python scripts/intake.py --check`, then without `--check`. It makes both sizes, the blurred copies and the colours of large pictures, drops what the camera wrote into the file, and names photos that no page uses any more: delete those.
4. **Test:** `corepack pnpm exec vitest run tests/contract/content.test.ts src/lib/home-photo.test.ts`
5. **Look at** each page with a new photo, in light and dark, at 320, 390 and 1366: is the subject cut off, can the words over a large picture be read, is the credit right?
6. Commit `public/photos`, `src/lib/photo-light.json` and the rest. Keep the originals outside the repo.

## 3. A new list of centres

1. Put BRAC's workbook into `intake/centres/`, the second list (Aarong, AAF, BLC and others) beside it if there is one, and `upazila.json` into `data-pipeline/sources/`.
2. `python scripts/centres.py --check`, then without `--check`. Every centre keeps its number, so links and saved visits go on working. The counts, the clue bank and the upazila of every centre are made again if they have to be.
3. **Read** `data-pipeline/reports/centres.md`: new, gone, moved, outside its district, and where the two lists disagree. The main list's pin wins; the reason stands in the report.
4. **If the total has changed:** write it into `index.html` (search for "ব্র্যাক কেন্দ্র"), `CLAUDE.md` and `README.md`.
5. **Test:** `corepack pnpm exec vitest run tests/contract/content.test.ts tests/mock-api data-pipeline/upazilas data-pipeline/travel`, `node data-pipeline/travel/audit.ts` (no faults).
6. **Look at** the map, one centre that moved, one that is new, and one outside its district (it offers no way there).

The 23 places that only the second list has (11 driving schools, 8 nurseries, 4 others) are in the app since 30 December 2026; the total is 4,080. Their pins, and those of the Ayesha Abed centres, come from the Google Maps links in that list: `data-pipeline/sources/map-pins.csv`. A new second list with new links needs `python -I scripts/map_links.py` first; it opens Google Maps addresses, so ask before you run it. If BRAC says the links are right for its learning centres too, put that kind into `PIN_WINS` in `scripts/centres.py`.

Switched off: `--addresses` shows the address of every centre, not only in Rajbari and Tangail; the list grows by a third. About 20 addresses name the owner of the house, so ask BRAC first.

## 4. The API is ready

1. **Does it keep the contract?** Read-only, against the test server: `CONTRACT_BASE_URL=https://<server>/api/v1 CONTRACT_TOKEN=<token> corepack pnpm exec vitest run tests/contract/live.test.ts`. To see the test work without a server: `node mocks/serve.mjs --port 9191`, address `http://127.0.0.1:9191/api/v1`, token `mock.staff`.
2. **Work against it:** `API_PROXY=https://<server> VITE_AUTH_ADAPTER=<see 5> corepack pnpm dev --port <port> --strictPort`. Without `VITE_API_MODE=mock` no sample answer is left in the app.
3. **Build:** `VITE_AUTH_ADAPTER=<see 5> corepack pnpm build`. The API is expected at `/api/v1` on the same address; another one goes into `VITE_API_BASE_URL`. The build stops if sample code got in.
4. **If the API differs:** change `api/`, then `corepack pnpm api:gen` and `corepack pnpm typecheck`; the errors show every place in the app that has to follow. Only `src/api/` calls the API.
5. **Look at** the network panel on home, a district, the map, a centre, a journey and today's game: every request answered, none twice. Then switch the network off and on again.

These stay files of the app and don't come from the API: `content/` (facts about BRAC, photos of pages), `public/photos`, `public/geo`, `public/places`. After a later delivery the back end needs the new guides and centres as well (`docs/BACKEND-HANDOVER.md`).

## 5. Sign-in is decided

1. Set for `dev` and `build`:

   | BRAC chooses                         | Settings                                                                                                                            |
   | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
   | Own accounts (PIN and password)      | `VITE_AUTH_ADAPTER=password`                                                                                                        |
   | Single sign-on through the back end  | `VITE_AUTH_ADAPTER=cookie`                                                                                                          |
   | Single sign-on from the browser      | `VITE_AUTH_ADAPTER=oidc VITE_OIDC_ISSUER=<url> VITE_OIDC_CLIENT_ID=<id>`; allow `https://<app>/auth/callback` at the sign-on server |
   | Both                                 | `VITE_AUTH_ADAPTER=password VITE_AUTH_SSO=1`                                                                                        |
   | Guests may look round                | add `VITE_GUEST=1`                                                                                                                  |
   | Remove the service worker everywhere | add `VITE_OFFLINE=0` ([ARCHITECTURE.md](ARCHITECTURE.md), "Without a line")                                                         |

   These are public settings and end up in the app. Passwords and keys belong on the server only.

2. **Test:** `corepack pnpm exec vitest run src/auth`
3. **Look at:** sign in, close and open the app, sign out, Back after signing out, a wrong password, a session that ends while a page is open, a second person on the same phone. What the server must do: `docs/ACCOUNTS.md`.

## 6. Going live

1. First: `docs/PLACEHOLDERS.md` seen by BRAC, the questions in `STATUS.md` answered.
2. All checks once: `corepack pnpm typecheck`, `corepack pnpm lint`, `corepack pnpm test`, `python scripts/test_intake.py`, `python scripts/test_centres.py`.
3. Build with the settings of 4 and 5. What goes to the server is `dist/`; the `.map` files stay at home.
4. The server: HTTPS (sign-in needs it); every address that is not a file answers with `index.html`; `/api` leads to the back end; `/assets/` may be kept for a year, `index.html` must be asked for anew each time. `vercel.json` is for the demo only: it builds with sample answers.
5. The back end has a secret of its own for the daily district (`docs/GAMES.md`) and no sample people or points.
6. **Look at** the live address on a real, old phone with mobile data: first visit, sign-in, a district, a journey, today's game, then the same in dark. Keep the last build at hand to go back to it.
