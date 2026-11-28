# BARNEYSPLAT! — multi-stage build
# Build:  docker build -t barneysplat .
# Run:    docker run -d -p 3001:3001 --env-file .env -v barneysplat-data:/app/data barneysplat

# ---- Stage 1: build the frontend ----
FROM node:24-alpine AS build
WORKDIR /app

# Install all deps (vite + typescript live in devDependencies)
COPY package.json package-lock.json ./
RUN npm ci

COPY vite.config.ts tsconfig.json ./
COPY web ./web
RUN npm run build

# ---- Stage 2: runtime ----
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3001

# Runtime deps only (express, dotenv, tsx)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server ./server
COPY --from=build /app/web/dist ./web/dist

# Persisted state (high scores + custom events) lives here — mount a volume.
RUN mkdir -p /app/data && chown -R node:node /app
USER node
VOLUME ["/app/data"]

EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/scores" >/dev/null 2>&1 || exit 1

# Single node process with tsx as the TS loader — clean signal handling.
CMD ["node", "--import", "tsx", "server/index.ts"]
