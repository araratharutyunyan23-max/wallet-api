---
name: docker
description: Docker conventions for this project. Use when writing or changing the Dockerfile, .dockerignore, docker-compose.yml, nginx.conf, healthchecks, or container start-up.
---

# Docker

- Multi-stage Dockerfile: `deps` installs and generates the Prisma
  client, `build` compiles, `migrate` carries the Prisma CLI and the
  migrations, `prod-deps` installs production dependencies without
  optional peers (which keeps the Prisma CLI out), `app` takes them and
  `dist` and runs as `node`.
- Migrations run once in the `migrate` service; the app replicas start
  after it with `service_completed_successfully`. The app never migrates
  on start.
- Start the app with `node dist/main.js`, not through npm or a shell, so
  SIGTERM reaches Nest.
- Healthchecks call `GET /health`, which pings the database. Keep the
  interval short and use `start_period`/`start_interval` for start-up.
- Use versioned tags, never `latest` (`node:24-alpine`,
  `postgres:19-alpine`, `nginx:1.30-alpine`); nginx needs 1.27.3+ for
  `resolve` in `upstream`.
