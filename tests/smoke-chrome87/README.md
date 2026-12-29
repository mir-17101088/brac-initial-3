Opens the real build in Chromium 87, the oldest browser on BRAC's phones that we know of, and fails on any
console error, exception, failed request or missing element.

- `corepack pnpm smoke87:install` downloads Chromium 87.0.4272.0 (r809590, about 160 MB) from Google's
  snapshots. Where that is blocked: unpack `chrome-win.zip` from the folder `809590` of
  `chromium-browser-snapshots` anywhere and set `CHROME87_PATH` to its `chrome.exe`.
- `corepack pnpm build`, then `corepack pnpm smoke87`; `--dist <folder>` takes another build.
- The addresses are in `routes.json`: `path`, and in `expect` a selector that must be there.
