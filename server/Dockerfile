# Multi-stage build: the final image has no TypeScript, dev tools or source, so it stays small.

# ---- Stage 1: install ALL dependencies and compile TypeScript to dist/ ----
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
# Copy only the package files first, so Docker caches `pnpm install` until they change.
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm build

# ---- Stage 2: runtime image with production dependencies only ----
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod
COPY --from=build /app/dist ./dist
# Do not run as root inside the container. The "node" user ships with the image.
USER node
EXPOSE 4000
CMD ["node", "dist/index.js"]
