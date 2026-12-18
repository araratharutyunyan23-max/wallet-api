---
name: architecture
description: Target architecture of this project. Use when planning or scaffolding the application, choosing the project structure, splitting code into modules, or implementing a feature end to end.
---

# Architecture

- One NestJS application. Wallet code lives in `src/wallet`: resolvers,
  `WalletRepository` for reads, `WalletService` for writes, request-scoped
  DataLoaders in `wallet.loaders.ts`. Add another module only for a
  separate area, not per operation.
- Resolvers stay thin: `Query.user` asks the repository, nested fields go
  through the loaders, mutations call the service.
- Money rules (amounts, balances, locking) are in the `wallet` skill.
