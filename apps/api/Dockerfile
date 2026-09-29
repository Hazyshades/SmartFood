# API image for the monorepo. Built from the repo root:
#   docker build -f apps/api/Dockerfile -t smartfood-api .
#
# The workspace tree carries ~375 MB of scraped retailer exports, so the build
# context is narrowed by .dockerignore and only workspace manifests are copied
# before `npm ci`.

# ---------- build ----------
FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY packages/ingest/package.json packages/ingest/

# Every workspace tsconfig extends this file. Without it in the image, tsc
# silently falls back to ES5/no-esModuleInterop defaults and the build fails
# on unrelated type errors coming from hoisted dependencies.
COPY tsconfig.base.json ./

# All workspace manifests are present but only the API tree is installed:
# Expo, the web toolchain and Vitest never enter this build.
RUN npm ci --workspace @smartfood/api --include-workspace-root

COPY packages/shared packages/shared
COPY packages/ingest packages/ingest
COPY apps/api apps/api

# Workspace packages emit dist/ and api resolves them through package exports,
# so they must be built before the API compiles.
RUN npm --workspace @smartfood/shared run build \
 && npm --workspace @smartfood/ingest run build \
 && npm --workspace @smartfood/api run build

# ---------- runtime ----------
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY packages/ingest/package.json packages/ingest/

# The API's devDependencies (typescript, prisma CLI, tsx) are kept: `prisma
# migrate deploy` has to run inside the container, and the seed/ingest scripts
# are executed with tsx. Everything unrelated to the API is still excluded.
RUN npm ci --workspace @smartfood/api --include-workspace-root

COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/ingest/dist packages/ingest/dist
COPY --from=build /app/apps/api/dist apps/api/dist

# `prisma db seed` runs `prisma/seed.ts` through tsx, and that imports
# `../src/env.js` — so the TypeScript sources must be in the runtime image.
# They are a few KB; the 375 MB of scraped exports are not, and are bind-mounted
# only for the migrate service.
COPY --from=build /app/apps/api/src apps/api/src
COPY --from=build /app/apps/api/prisma apps/api/prisma
COPY --from=build /app/apps/api/prisma.config.ts apps/api/prisma.config.ts
COPY --from=build /app/apps/api/tsconfig.json apps/api/tsconfig.json

# `npm ci` installs @prisma/client but the client is only usable after it is
# generated, and the generated output lives in the build stage's node_modules.
# Without this the API throws at import time.
RUN npx prisma generate --schema apps/api/prisma/schema.prisma

WORKDIR /app/apps/api
EXPOSE 3000

# Bound to 0.0.0.0 so the port is reachable through the Docker network, not
# just from inside the container.
CMD ["sh", "-c", "node dist/main.js"]
