FROM node:24-bookworm-slim AS build
RUN corepack enable
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @streamvault/shared build && pnpm --filter @streamvault/api build
RUN pnpm --filter @streamvault/api deploy --legacy --prod /out/api

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
RUN groupadd --system streamvault && useradd --system --gid streamvault --home-dir /app streamvault \
    && mkdir -p /data/hls /data/uploads /data/cache \
    && chown -R streamvault:streamvault /data
COPY --from=build --chown=streamvault:streamvault /out/api ./
USER streamvault
EXPOSE 3000
CMD ["node", "dist/main.js"]
