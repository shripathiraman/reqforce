# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Make pnpm/npm downloads more resilient to transient network failures
ENV npm_config_fetch_retries=5 \
  npm_config_fetch_retry_factor=2 \
  npm_config_fetch_retry_mintimeout=20000 \
  npm_config_fetch_retry_maxtimeout=120000 \
  npm_config_network_timeout=300000

# Copy package files
COPY package.json pnpm-lock.yaml ./

# Enable pnpm via Corepack with retries
RUN for i in 1 2 3; do corepack enable && corepack prepare pnpm@9.0.0 --activate && exit 0; echo "Corepack failed (attempt $i), retrying..."; sleep 2; done; exit 1

# Install dependencies
RUN --mount=type=cache,target=/root/.pnpm-store \
  /bin/sh -c 'for i in 1 2 3; do pnpm install --frozen-lockfile && exit 0; echo "pnpm install failed (attempt $i), retrying..."; sleep 5; done; exit 1'

# Copy source code
COPY . .

# Build the application
RUN npm run build

# Runtime stage
FROM node:20-alpine

WORKDIR /app
RUN apk add --no-cache curl

# Keep runtime dependency install resilient as well
ENV npm_config_fetch_retries=5 \
  npm_config_fetch_retry_factor=2 \
  npm_config_fetch_retry_mintimeout=20000 \
  npm_config_fetch_retry_maxtimeout=120000 \
  npm_config_network_timeout=300000

# Copy package files
COPY package.json pnpm-lock.yaml ./

# Enable pnpm via Corepack with retries
RUN for i in 1 2 3; do corepack enable && corepack prepare pnpm@9.0.0 --activate && exit 0; echo "Corepack failed (attempt $i), retrying..."; sleep 2; done; exit 1

# Install only production dependencies
RUN --mount=type=cache,target=/root/.pnpm-store \
  /bin/sh -c 'for i in 1 2 3; do pnpm install --frozen-lockfile --prod && exit 0; echo "pnpm install --prod failed (attempt $i), retrying..."; sleep 5; done; exit 1'

# Copy built application from builder
COPY --from=builder /app/dist ./dist

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/v1/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Start the application
CMD ["node", "dist/main"]
