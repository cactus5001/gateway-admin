# syntax=docker/dockerfile:1.7

# =============================================================================
# LogicPay — Production Next.js standalone image (single-container)
# Bundles: Next.js app (port 3000) + realtime socket.io service (port 3003)
# Multi-stage build: deps -> builder -> runner
# =============================================================================

# ---- Stage 1: deps ----
# bun 1.3 matches the local lockfile format (lockfileVersion: 1).
# bun 1.1 only understands lockfileVersion 0 and rejects the lockfile with
# "Unknown lockfile version".
FROM oven/bun:1.3 AS deps
WORKDIR /app
# Install OS deps for Prisma + sharp
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json bun.lock ./
COPY prisma ./prisma
# Drop --frozen-lockfile: tolerate lockfile drift across bun patch versions.
RUN bun install

# ---- Stage 2: builder ----
FROM oven/bun:1.3 AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Generate Prisma client (needed at build time for type-checking + standalone tracing)
RUN bun run db:generate
# Build Next.js standalone
RUN bun run build
# Copy Prisma engine binaries + client into the standalone bundle
RUN cp -r node_modules/.prisma .next/standalone/node_modules/.prisma 2>/dev/null || true
RUN cp -r node_modules/@prisma .next/standalone/node_modules/@prisma 2>/dev/null || true
# Copy the prisma schema so `prisma db push` can run at startup
RUN cp -r prisma .next/standalone/prisma

# ---- Stage 3: runner ----
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
# Realtime service runs on 3003 inside the same container
ENV REALTIME_PORT=3003
ENV REALTIME_SERVICE_URL=http://localhost:3003/broadcast

RUN apk add --no-cache openssl bash

# Create a non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001 -G nodejs

# Copy standalone server + static + public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# Prisma schema + generated client (for db push at startup)
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma ./node_modules/@prisma

# Copy realtime mini-service (plain JS, runs with node) + install its deps
COPY --chown=nextjs:nodejs mini-services/realtime/package.json ./realtime/package.json
COPY --chown=nextjs:nodejs mini-services/realtime/index.js ./realtime/index.js
RUN cd /app/realtime && npm install --omit=dev && chown -R nextjs:nodejs /app/realtime/node_modules

# Seed + startup scripts
COPY --chown=nextjs:nodejs scripts ./scripts
COPY --chown=nextjs:nodejs docker/entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh

# Persistent volumes mount points
RUN mkdir -p /app/db /app/storage/apk && chown -R nextjs:nodejs /app/db /app/storage

USER nextjs
EXPOSE 3000 3003

# Healthcheck — hit the homepage
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["./entrypoint.sh"]
CMD ["node", "server.js"]
