# API and worker image (deployment.md). One image, two commands:
#   api:    node dist/main.js   (default)
#   worker: node dist/worker.js
FROM public.ecr.aws/docker/library/node:24-alpine AS build
WORKDIR /app
# The schema is copied first: `npm ci` generates the Prisma client from it.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM public.ecr.aws/docker/library/node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
# docker-entrypoint.sh applies these migrations before the API starts.
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/prisma.config.ts ./
COPY --from=build --chown=node:node --chmod=755 docker-entrypoint.sh ./
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "dist/main.js"]