# Imagem do web (ADR-010, ADR-032): o build do Vite servido pelo nginx sem root, na porta 8080.
# Construa na raiz do monorepo: docker build -f apps/web/Dockerfile -t prato-cheio-web .

FROM node:24-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/contratos/package.json packages/contratos/
RUN pnpm install --frozen-lockfile --filter @prato-cheio/web...
COPY packages/contratos packages/contratos
COPY apps/web apps/web
RUN pnpm --filter @prato-cheio/contratos build && pnpm --filter @prato-cheio/web build

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
