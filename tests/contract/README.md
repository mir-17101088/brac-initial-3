Tests that hold the app, the sample server and the data to the contract in `api/`.

- `contract.test.ts`: the contract is what the app calls, plus parts marked `x-later`; every example
  keeps its schema; errors and rights agree with their tables; every POST takes an Idempotency-Key.
- `mock-api.test.ts`: the sample server's answers keep the contract, and its conventions (errors,
  request id, ETag, unknown parameters, sign-in, Idempotency-Key, failures on demand). More in
  `tests/mock-api/`: over HTTP, sign-in, the games, what colleagues send.
- `content.test.ts`: BRAC's content after an import. `seed.test.ts`: the data for the back end.
- `live.test.ts`: against a real server, only with `CONTRACT_BASE_URL` (`docs/BACKEND-HANDOVER.md`,
  section 9). It only reads.

`spec.ts` loads the contract. Always read an answer to its end in these tests: one left unread makes
Node throw later, outside any test.
