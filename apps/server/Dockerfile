# Build context: repository root (needs contracts/ts and packages/db).
FROM node:24.14.1-bookworm-slim AS deps
WORKDIR /src/apps/server
COPY contracts/ts /src/contracts/ts
COPY packages/db /src/packages/db
COPY apps/server/package.json apps/server/package-lock.json apps/server/.npmrc ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24.14.1-bookworm-slim AS run
# tsx runs the TypeScript sources of @sva/db and @sva/contracts (Node refuses to strip
# types inside node_modules); no cache so a read-only root filesystem works.
ENV NODE_ENV=production TSX_DISABLE_CACHE=1 PORT=4000 HOST=0.0.0.0
WORKDIR /app
COPY --from=deps --chown=node:node /src/apps/server/node_modules ./node_modules
COPY --chown=node:node apps/server/package.json apps/server/tsconfig.json ./
COPY --chown=node:node apps/server/src ./src
USER node
EXPOSE 4000
CMD ["node", "--import", "tsx", "src/index.ts"]
