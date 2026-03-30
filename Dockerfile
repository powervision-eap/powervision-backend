# PowerVision Backend - Production Dockerfile
# Optimized for Azure Container Apps

# ============================================
# Stage 1: Builder
# ============================================
FROM node:24.11.1-alpine AS builder

WORKDIR /app

# Install dependencies for native modules
RUN apk add --no-cache libc6-compat

# Copy package files
COPY package.json package-lock.json* ./

# Install all dependencies (including devDependencies for build)
RUN npm ci

# Copy source
COPY . .

# Build the application
RUN npm run build

# ============================================
# Stage 2: Production Runner
# ============================================
FROM node:24.11.1-alpine AS runner

WORKDIR /app

# Patch OS packages to fix known CVEs (CVE-2025-15467 in libcrypto3/libssl3)
RUN apk upgrade --no-cache libcrypto3 libssl3

# Security: Run as non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nestjs && \
    mkdir -p /app/uploads && chown nestjs:nodejs /app/uploads

# Port (NODE_ENV set via K8s deployment env vars)
ENV PORT=3000

# Upgrade npm to latest so bundled deps (tar, glob, minimatch) are patched
RUN npm install -g npm@latest

# Copy package files and install production-only dependencies
COPY package.json package-lock.json* ./
# Remove lock file after install — prevents Trivy from scanning dev-only deps
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force && rm -f package-lock.json

# Copy built application from builder
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist

# Switch to non-root user
USER nestjs

# Expose port
EXPOSE 3000

# Health check for Azure Container Apps
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

# Start the application
CMD ["node", "dist/main.js"]
