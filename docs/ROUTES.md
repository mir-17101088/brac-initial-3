# Addresses

All patterns and link builders stand in `src/lib/paths/index.ts`; each feature ties its own to pages in `routes.ts`. Search words and personal data never go into an address.

| Address                         | Page                                                        | Feature      | Needs an account    |
| ------------------------------- | ----------------------------------------------------------- | ------------ | ------------------- |
| `/`                             | Home: country, search, kinds of centre, what BRAC is, today | `home`       | no                  |
| `/brac`, `/brac/:topic`         | The story of BRAC; one field of its work                    | `brac`       | no                  |
| `/map/:show?/:id?`              | Map: by kind of centre, landscape or near me                | `map`        | no                  |
| `/d/:slug/:group?`              | One district in five groups, 15 sections                    | `district`   | no                  |
| `/d/:slug/offices`              | Its centres as a list                                       | `district`   | no                  |
| `/d/:slug/u/:area`              | One upazila                                                 | `district`   | no                  |
| `/o/:id`                        | One centre: the way there first                             | `district`   | no                  |
| `/route/:from?/:to?/:mode?`     | A journey; a place is a district or `o-<id>` for a centre   | `route`      | no                  |
| `/find`                         | Search                                                      | `find`       | no                  |
| `/play`, `/play/today`          | Games; today's district                                     | `play`       | only to keep points |
| `/play/dash`, `far`, `quiz`     | 60 seconds, How far, quiz                                   | `play`       | no                  |
| `/play/week`                    | The weekly list                                             | `play`       | to stand in it      |
| `/me`, `/me/:slug`              | My visits; one visit with note and photos                   | `me`         | to keep them        |
| `/stories/:slug?`, `/story/:id` | Stories from colleagues                                     | `stories`    | no                  |
| `/share/:slug?`                 | Send a story or photo                                       | `stories`    | to send             |
| `/contribute/:slug?`            | Report a mistake or add something                           | `contribute` | to send             |
| `/account`                      | Profile, look, privacy, data on this phone, sign-out        | `account`    | yes                 |
| `/signin`, `/signup`, `/forgot` | Sign-in, sign-up, forgotten password                        | `src/app`    | no                  |
| `/auth/callback`                | Return from BRAC's single sign-on                           | `src/app`    | no                  |

"No account" holds where BRAC lets guests look round (`VITE_GUEST`); with the switch off, every page asks for sign-in first.

Demo only, at the end of any address: `?as=staff` signs in the sample person, `?theme=light` or `?theme=dark` forces the look.
