---
name: prisma
description: Prisma conventions for this project. Use when editing schema.prisma, creating migrations, writing seed data, or touching PrismaService.
---

# Prisma

## Generated client

- Generated into `src/generated/prisma`, which is git-ignored.
  `prisma generate` runs on `npm ci` (postinstall), locally and in the
  Docker build; the lock file pins the Prisma version.
- Keep `moduleFormat` and `importFileExtension` in the generator block:
  without them the output depends on whether tsconfig.json is present.

## Migrations

- Schema and data changes are both Prisma migrations under
  `prisma/migrations/`; there is no separate seed script.
- Never edit a migration that has already been applied; add a new one.
- After inserting rows with explicit ids, move the sequence past them.
- Constraints Prisma can't express (CHECK) go into the migration SQL.
