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

# Interim edge: serves the static export and proxies /api/* to the API (see Caddyfile).
FROM caddy:2.11.9-alpine AS run
COPY --from=build /src/apps/web/out /srv
COPY apps/web/Caddyfile /etc/caddy/Caddyfile
EXPOSE 80
