# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Make npm more resilient to transient network issues during Docker builds
ENV NPM_CONFIG_FETCH_RETRIES=5 \
	NPM_CONFIG_FETCH_RETRY_FACTOR=2 \
	NPM_CONFIG_FETCH_RETRY_MINTIMEOUT=20000 \
	NPM_CONFIG_FETCH_RETRY_MAXTIMEOUT=120000 \
	NPM_CONFIG_NETWORK_TIMEOUT=300000 \
	NPM_CONFIG_AUDIT=false \
	NPM_CONFIG_FUND=false

# Copy package files
COPY package.json package-lock.json* ./

# Install dependencies
RUN --mount=type=cache,target=/root/.npm \
	/bin/sh -c 'rm -f package-lock.json && for i in 1 2 3; do npm install --no-audit --prefer-online && exit 0; echo "npm install failed (attempt $i), retrying..."; done; exit 1'

# Copy source code
COPY . .

# Build the application
RUN npm run build

# Runtime stage
FROM node:20-alpine

WORKDIR /app

# Install serve to run the built application with retries
RUN for i in 1 2 3; do npm install -g serve && exit 0; echo "npm install -g serve failed (attempt $i), retrying..."; sleep 2; done; exit 1

# Copy built application from builder
COPY --from=builder /app/dist ./dist

# Expose port
EXPOSE 5173

# Start the application
CMD ["serve", "-s", "dist", "-l", "5173"]
