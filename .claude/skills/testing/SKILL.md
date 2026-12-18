---
name: testing
description: Testing conventions for this project (Jest). Use when writing or changing unit or e2e tests, spec files, mocks, or test configuration.
---

# Testing

- Specs live only in the `tests/` directory, mirroring the source tree
  (`tests/common/money.scalar.spec.ts`), never next to the code.
- Jest runs in ESM mode; its config is the `jest` section of
  `package.json` with `"rootDir": "."` and `"roots": ["<rootDir>/tests"]`.
- `*.spec.ts` are unit tests (`npm test`). `*.e2e-spec.ts` need Docker:
  they start Postgres with Testcontainers, apply the migrations and run
  two app instances (`npm run test:e2e`).
- Anything about money or concurrency gets an e2e test against the real
  database, not a mock.
