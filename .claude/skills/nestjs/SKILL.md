---
name: nestjs
description: NestJS structure and bootstrap conventions for this project. Use when creating modules, services or providers, editing main.ts or app.module.ts, or adding configuration and environment variables.
---

# NestJS

## Bootstrap

- The HTTP port comes from `PORT` and defaults to `3000`, which is what
  nginx proxies to and the healthcheck calls. Change all three together.
- Enable shutdown hooks with `app.enableShutdownHooks()`.
- Log the URL the app listens on once startup completes.
- Logs are JSON when `NODE_ENV=production`.
- Fail at start-up when required configuration (`DATABASE_URL`) is
  missing.
