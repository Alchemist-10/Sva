# Build context: repository root (needs contracts/ts).
FROM node:22.20.0-bookworm-slim AS deps
WORKDIR /src/apps/web
COPY contracts/ts /src/contracts/ts
COPY apps/web/package.json apps/web/package-lock.json apps/web/.npmrc ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
ENV NEXT_TELEMETRY_DISABLED=1
COPY apps/web ./
RUN npm run build

FROM node:22.20.0-bookworm-slim AS run
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /src/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /src/apps/web/.next/static ./.next/static
COPY --from=build --chown=node:node /src/apps/web/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
