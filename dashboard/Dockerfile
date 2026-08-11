# Optional one-command run for the triage dashboard.
# Build:  docker build -t triage-dashboard .
# Run:    docker run --rm -p 3000:3000 \
#           -v "$(pwd)/..":/data \
#           -e TRIAGE_JSON_PATH=/data/triage.json \
#           -e TRIAGE_DB_PATH=/data/dashboard/triage.db \
#           triage-dashboard

FROM node:22-bookworm-slim AS deps
WORKDIR /app
# Toolchain for building the better-sqlite3 native addon.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
RUN npm install

FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
# Defaults assume the host repo is mounted at /data (see run command above).
ENV TRIAGE_JSON_PATH=/data/triage.json
ENV TRIAGE_DB_PATH=/data/dashboard/triage.db

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.ts ./next.config.ts

EXPOSE 3000
CMD ["npm", "start"]
