# Multi-stage build. Next.js "standalone" output copies only the files needed to run.

# ---- Stage 1: install dependencies and build ----
FROM node:22-alpine AS build
WORKDIR /app
# Some Next.js native binaries need this on Alpine Linux.
RUN apk add --no-cache libc6-compat && corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# NEXT_PUBLIC_* values are inlined into the browser JS at build time, so they must exist now.
ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN pnpm build

# ---- Stage 2: tiny runtime image ----
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
# 0.0.0.0 so the app is reachable from outside the container.
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
# standalone/ contains server.js plus only the node_modules it needs.
COPY --from=build /app/.next/standalone ./
# Static files (JS/CSS chunks) are not part of standalone, so copy them separately.
COPY --from=build /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
