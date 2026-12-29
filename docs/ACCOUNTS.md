# Accounts

Every BRAC employee has one account: name, PIN, office e-mail, programme, posting. BRAC has not chosen yet between its single sign-on and own accounts, so the app can do both; a build switch decides.

## Switches (build variables)

| Variable                | Values     | What it does                                                            |
| ----------------------- | ---------- | ----------------------------------------------------------------------- |
| `VITE_AUTH_ADAPTER`     | `password` | Own accounts: PIN or office e-mail and password, in the app's own pages |
|                         | `cookie`   | BRAC single sign-on through the back end (recommended for sign-on)      |
|                         | `oidc`     | BRAC single sign-on straight from the browser (default)                 |
|                         | `mock`     | Demo and development only                                               |
| `VITE_AUTH_SSO`         | `1`        | With `password`: also show the single sign-on button                    |
| `VITE_GUEST`            | `1`        | Looking around without an account. On in the demo, off otherwise        |
| `VITE_AUTH_CSRF_COOKIE` | name       | Default `XSRF-TOKEN`                                                    |

## Flows

- **Sign up** `/signup`: who you are, where you work, password, six-digit code by e-mail. The step sits in the history (Back works); what was typed stays for the tab, the password never does. The code on its way stays too: a reload opens at the code while it counts, afterwards the password is asked for again.
- **Sign in** `/signin`; the header shows "সাইন ইন" to a guest and the initials to a person (they lead to `/account`).
- **Forgotten password** `/forgot`: e-mail, code, new password, signed in. A reload opens at the code.
- **Back to where it began**: `/signin`, `/signup` and `/forgot` take `returnTo` in `location.state`; `returnOf()` lets only pages of this app through.
- **Session ended**: a notice over the open page; own accounts sign in again in the sheet, without leaving the page.
- **Guest**: reading, map, journeys and games are open. A visit, a place in the weekly list or sending something opens a small sheet (`Ask` in `src/app/shell/SessionLayout.tsx`). After signing in, the held request is sent, also when signing in loads the page again (single sign-on, the sample person, a new account): it waits in the tab for up to 30 minutes and goes once, under the same `Idempotency-Key` (`src/auth/held.ts`; `Held` in the same layout). One with files is not kept; the person comes back to the page and its draft. If it can't be sent, a notice says so and offers another try, and the draft stays. Today's round, played as a guest, moves to the account with its points.

## For the other features

- `useWithAccount()` from `src/auth`: `withAccount('visit', () => ...)` runs at once for a person, after the sheet for a guest. Use it before anything that shows success or uploads files. The third argument gives the call it will make (`() => visitRequest(id)`, `null` with files); without it the call is lost when signing in loads the page. A new kind of call needs a line in `MAY_WAIT` in `src/auth/held.ts`, never one with a secret in it.
- Without it the client still holds writes to `/me/*`, `/submissions`, `/uploads`, `/stories` and `PUT /game/board` (`needs` in `src/auth/guest.ts`). A closed sheet rejects with `aborted`.
- A new `GET /me/...` needs a line in `ANSWERS` in the same file, otherwise a guest gets a 401.

## What the back-end team provides

**Own accounts:** all of `api/paths/account.yaml`, plus `GET /me`. **Single sign-on:** `GET /auth/login`, `POST /auth/logout` (`docs/BACKEND-HANDOVER.md`, section 5), `GET /me`, and of the account paths only `/account/profile` (with `editable: []`) and `/account/deletion`. With guests allowed, the content and game reads and `POST /game/rounds*` must answer without a session, and an anonymous round must move to the account at sign-in.

## Security

- The session is an HttpOnly cookie; the app sees only the CSRF value and sends it back on every write. No password and no token is stored in the browser.
- The server never returns a password, hash, code or token, and never says which detail was wrong. Wrong details are 422 and too many tries 403, because the client treats 401 as "session ended" and repeats 429 by itself.
- Limits: code 10 minutes, 5 tries, a new one after 60 seconds; 5 wrong passwords lock for 15 minutes. Passwords: length only (10 or more), known ones refused, hashed with Argon2id.
- An unfinished sign-up never holds a PIN. Compare the PIN with BRAC's staff list, or switch on approval.

## The demo

Accounts live on the phone (`bd.demo.accounts`): PBKDF2 hash with salt, never the password; over plain http on a local network nothing is written. No e-mail is sent, the code stands on the page. A PIN that starts with 99 shows the waiting state. The lock lasts one minute. `?as=staff` opens as the sample person (for screenshots).

## BRAC decides

1. Single sign-on, own accounts, or both. 2. Guests in the real app or not. 3. Who may sign up (staff list, approval, e-mail domains). 4. The list of programmes and departments: until it comes, people type it. 5. How long a PIN is. 6. Whom to ask when name, PIN or e-mail is wrong. 7. How long a session lasts, how fast an account is deleted and what stays.

## Left to do

State: 30 December 2026. The pages were walked through on a build on 29 December at 390x844 and 320x568 (dark only). What came on 30 December, the held request after a page load and the code step after a reload, is tested (`src/app/shell/held.test.tsx`, `src/app/pages/auth/signup.test.tsx`) and the held request was tried in a browser: a guest marks a visit, signs in, and finds it marked.

1. **Look again:** all pages in light and at 1366x768, the glass card on the photo in light, and the photo edge fixed after the last pictures (`src/app/pages/auth/Auth.module.css`, `.behind`). New: the notice after a held request that failed, and the two text buttons under the code.
2. **Welcome after the first sign-in** is missing: a small sheet on home that asks only for a posting that is not known yet (`src/app/shell/SessionLayout.tsx`).
3. **Sign-out without a line:** the server session stays alive; note it on the phone and end it at the next start (`logout()` in `src/auth/session.ts`).
4. **An offer after today's district** for guests: a line in the result card, `useWithAccount()('points', ...)` (games).
5. **Account deletion:** in the contract and the mock, no button yet.
6. `setOwner()` in `mocks/db/mine.ts` is one value for the page; on the HTTP demo server two people at the same moment could mix. `src/app/pages/auth/strings*.ts` and `SignIn.module.css` are partly unused.
7. Tests still missing: the sheet inside the app, the guest's round moving to an account.
