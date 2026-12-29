Run by `corepack pnpm build` after `vite build`. `no-mock-code.mjs`: nothing of the sample server may be in
`dist/`, unless the build asks for it with `VITE_API_MODE=mock`, and no sample sign-in without
`VITE_AUTH_ADAPTER=mock`.
