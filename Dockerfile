# syntax=docker/dockerfile:1

FROM oven/bun:1 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM oven/bun:1 AS builder
WORKDIR /app
COPY package.json bun.lock tsconfig.json ./
RUN bun install --frozen-lockfile
COPY server.ts firebase-applet-config.json ./
COPY src ./src
RUN bun run build:server

FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV SERVE_STATIC=false
ENV PORT=8080
ENV TRIVY_PATH=/usr/local/bin/trivy
ENV OSV_SCANNER_PATH=/usr/local/bin/osv-scanner

ARG TRIVY_VERSION=0.77.0
ARG OSV_SCANNER_VERSION=1.9.2

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl git tar \
  && rm -rf /var/lib/apt/lists/* \
  && ARCH="$(dpkg --print-architecture)" \
  && if [ "$ARCH" = "amd64" ]; then TRIVY_ARCH="64bit"; OSV_ARCH="amd64"; \
     elif [ "$ARCH" = "arm64" ]; then TRIVY_ARCH="ARM64"; OSV_ARCH="arm64"; \
     else echo "Unsupported architecture: $ARCH" && exit 1; fi \
  && curl -fsSL "https://github.com/aquasecurity/trivy/releases/download/v${TRIVY_VERSION}/trivy_${TRIVY_VERSION}_Linux-${TRIVY_ARCH}.tar.gz" \
     | tar -xz -C /usr/local/bin trivy \
  && curl -fsSL "https://github.com/google/osv-scanner/releases/download/v${OSV_SCANNER_VERSION}/osv-scanner_linux_${OSV_ARCH}" \
     -o /usr/local/bin/osv-scanner \
  && chmod +x /usr/local/bin/trivy /usr/local/bin/osv-scanner

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist-server ./dist-server
COPY package.json ./

RUN chown -R node:node /app
USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist-server/index.mjs"]
