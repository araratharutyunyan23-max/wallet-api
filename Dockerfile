# syntax=docker/dockerfile:1

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
# postinstall runs prisma generate, which needs only the schema; with the
# migrations here every new one would reinstall all packages
COPY prisma/schema.prisma ./prisma/
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# One-off job that applies migrations before the app starts,
# see the migrate service in docker-compose.yml.
FROM deps AS migrate
COPY prisma/migrations ./prisma/migrations
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

# The Prisma CLI is an optional peer of @prisma/client, so a plain
# --omit=dev keeps it (and Studio with it) in the image.
FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional --omit=peer --ignore-scripts --no-audit --no-fund

FROM node:24-alpine AS app
ENV NODE_ENV=production
WORKDIR /app
COPY package.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
