# Status

30 December 2026. The front end is finished against the contract and the sample server. No real server has answered it yet.

## What works

| Part                            | State                                                                                                                                                                                                  |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home, "What is BRAC"            | Done, every figure with its source                                                                                                                                                                     |
| 64 districts, 595 upazilas      | Done. Full text for Rajbari and Tangail; the others show data, sourced facts and what is still coming                                                                                                  |
| 4,080 centres                   | Done: map, lists, one page each, search by name, place, kind and code in both scripts                                                                                                                  |
| Journeys                        | Done: road, rail and river, with the BRAC centres on the way. Distances follow mapped roads, times are estimates                                                                                       |
| Games                           | Done: district of the day, quiz, 60 seconds, "how far?", weekly list                                                                                                                                   |
| Visits, notes, stories, reports | Done against the sample server. Private notes and photos of a visit stay on the phone. Two gaps: accepted stories can not be read yet (no address in the contract), and a visit has no date of its own |
| Accounts                        | Done for three ways to sign in; BRAC has not chosen one                                                                                                                                                |
| Without a line                  | Done: opens, and shows what was seen before; private answers are never stored. A server must send a few headers for it (docs/ARCHITECTURE.md, "What the server must send")                             |

## Waits for the server

Everything in [docs/BACKEND-HANDOVER.md](docs/BACKEND-HANDOVER.md), in the order of its section 2. Until then visits, games, stories and accounts live in the sample server and are gone when it stops. Open questions to the back-end team stand in its last section.

## Waits for BRAC

- **Sign-in:** single sign-on, own accounts, or both; who may sign up; may guests look round; how long a session lasts; when an account is deleted.
- **Texts, photos, contacts for 62 districts:** [docs/PLACEHOLDERS.md](docs/PLACEHOLDERS.md) lists every gap.
- **Centres:** 34 pins outside their district, 27 without a place, 402 only roughly known; 16 learning centres and both BCDM stand elsewhere behind BRAC's own map links, up to 21 km ([data-pipeline/reports/centres.md](data-pipeline/reports/centres.md)). 16 upazilas have no Bangla name.
- **Figures BRAC's own pages disagree on:** its reach, the start and the clients of microfinance, the families out of ultra-poverty, the number of countries.
- **The list of programmes** for the profile, and the kinds of report BRAC wants.

## Handle with care

- Ten district clues marked `medium` rest on one weaker source. The clues were not re-checked one by one.
- Origin and licence of the upazila outlines are unknown; BRAC should confirm them before the app goes public.
- 524 centres have an estimated last stretch of more than 5 km on a journey.
- `handover/seed/clue-bank.json` holds the answers of the daily game. Keep it away from the people who play.

## Not checked

A real phone, a real server, a real delivery of BRAC's texts for all districts, a screen reader, a very slow line. Checked: Chrome, and Chromium 87 for old phones.
