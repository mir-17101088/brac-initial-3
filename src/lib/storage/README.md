What a person leaves on this phone, each account's apart.

- `mine.ts`: notes, recent pages, best scores and drafts (localStorage). `src/auth/session.ts` opens the drawer of whoever signs in and closes it at sign-out. A new kind of thing needs a line in `KEPT`: how a guest's joins what the account already has.
- `photos.ts`, `use-photos.ts`: photos of visits and drafts (IndexedDB), made smaller first by `shrink.ts`.
