# Product requirements: BRAC district app

Version 1, 29 December 2026. Sources: the BRAC meeting of 23 December 2026, BRAC's workbook of 15 content sections, the client's reaction to the first demo, and the design brief of 29 December. "BRAC" in the last column means the item waits for something from BRAC; the screen is built and shows a placeholder.

## 1. What and for whom

An internal web app for BRAC staff. It explains each of the 64 districts, shows every BRAC centre there, helps someone travel to it, and gives a reason to come back. About nine in ten users are on a phone, many in the field with an old Android and a weak signal. They look for a few seconds, between other work.

**Success:** a colleague finds any centre and the way to it in under a minute; a new joiner understands what BRAC does in a district without reading a report; people return for the daily game.

**Not in scope:** a social network, an admin panel (the back end's side; the review endpoints are described in the contract), an English version, native apps.

## 2. Requirements

### Home and about BRAC

| ID  | Requirement                                                                                                                                               | Waits for                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| H1  | The phone home page is large and generous: the country fills the width, words are easy to read at arm's length. The client called the first one too small |                           |
| H2  | Home says what BRAC is and does: since when, by whom founded, its fields of work, its centres by kind, each leading to the map                            | Final wording and figures |
| H3  | Search for a district, centre or code is always one tap away                                                                                              |                           |
| H4  | Today's game, my district and somewhere new to go stay on home, below the main thing                                                                      |                           |
| H5  | `/brac` tells the whole story: beginnings, fields of work, social enterprises, reach, values. Every fact has a source                                     | Photos, wording           |

### Districts, upazilas, centres

| ID  | Requirement                                                                                                                                              | Waits for                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| D1  | All 64 districts have the same page with BRAC's 15 sections. A section without content says that it is coming and what it will hold; it never disappears | Text, figures and photos for 62 districts |
| D2  | Facts we can work out from the data fill in: centres by kind, neighbours, upazilas, rivers, landscape, distance                                          |                                           |
| D3  | Every upazila has a page: its centres, its outline, its neighbours, the way there                                                                        |                                           |
| D4  | Every centre has a page: kind, address, upazila, position and how exact it is, the way there, Google Maps, nearby centres, report a mistake              | Address, phone, opening hours, photo      |
| D5  | Sources, drafts and dates are visible where text is not BRAC's own                                                                                       |                                           |

### Map and journeys

| ID  | Requirement                                                                                                                                                                         | Waits for      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| M1  | The country map never shows all pins with names at once: country, district, upazila, centre                                                                                         |                |
| M2  | Filter by kind of centre and by landscape; "near me"                                                                                                                                | Char districts |
| M3  | A journey between any two districts or centres by road, rail and river. Every pair of districts has been checked by a script; what cannot be reached says so and offers another way |                |
| M4  | Centres along the journey are shown on the map and in a list in travel order. Tapping one shows its details and leads to its page; Back returns to the same journey                 |                |
| M5  | Distances are measured on mapped lines, times are ranges and labelled as estimates                                                                                                  |                |

### Games

| ID  | Requirement                                                                                                                                               | Waits for            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| G1  | Today's district: the same for everyone, five clues, changes at midnight in Dhaka. All 64 districts come up before one repeats, and then with other clues |                      |
| G2  | 60 seconds, How far, and a quiz made from many kinds of questions. Truly random order, nothing repeats until its pool is used up, harder as you do well   | BRAC's own questions |
| G3  | The number of different questions is counted by a script and written down                                                                                 |                      |
| G4  | Only today's district counts for the weekly list. A person can hide their name                                                                            |                      |
| G5  | Every answer teaches one true thing                                                                                                                       |                      |

### Me

| ID  | Requirement                                                                                                                                                | Waits for       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| A1  | Sign-up, sign-in, forgotten password, sign-out. One account per employee: name, PIN, office e-mail, programme, posting district                            | Which sign-in   |
| A2  | An account page: profile, look, privacy, sign-out                                                                                                          |                 |
| A3  | Looking around works without an account where BRAC allows it (a switch); visits, points and sending something need one, and the app says so at that moment | BRAC's decision |
| F1  | My visits: mark a district, date, a private note, photos; stamps; my map                                                                                   |                 |
| F2  | Stories and photos from colleagues per district; sending one; its state (waiting, published, declined)                                                     | First stories   |
| F3  | Report a mistake or add something, prefilled from the profile                                                                                              |                 |

### Everywhere

| ID  | Requirement                                                                                                                       |
| --- | --------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Smooth on a 2 GB Android with Chrome 84 to 87; usable at 320 px; day and night                                                    |
| Q2  | Opens and works with a bad line; what was seen before opens without one                                                           |
| Q3  | Keyboard and screen reader work; contrast AA; reduced motion                                                                      |
| Q4  | Not listed by search engines                                                                                                      |
| Q5  | BRAC's content and photos go in through one folder and one command (`docs/WIRE-UP.md`); the real API through environment settings |

## 3. Released in this order

1. This build: everything above with the data at hand.
2. BRAC's content and the real API (`docs/WIRE-UP.md`).
3. Beta with staff, then phases.
