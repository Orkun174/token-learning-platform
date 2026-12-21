# Web image: the Vite build served by Nginx, which also forwards /api/* to the
# API and terminates TLS (ADR-08, deployment.md).
FROM public.ecr.aws/docker/library/node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Set to "stub" by docker-compose.demo.yml to show the demo sign-in buttons.
ARG VITE_AUTH_PROVIDER_MODE
RUN npm run build

FROM public.ecr.aws/docker/library/nginx:1.29-alpine AS runtime
RUN apk add --no-cache openssl
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --chmod=755 docker/10-self-signed-cert.sh /docker-entrypoint.d/10-self-signed-cert.sh
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80 443
