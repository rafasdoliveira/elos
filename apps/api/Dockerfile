# Imagem da api (ADR-010, ADR-032). Construa na raiz do monorepo:
#   docker build -f apps/api/Dockerfile --build-arg VERSAO=<tag> -t prato-cheio-api .

FROM node:24-slim AS base
# O Prisma (generate e migrate deploy) precisa do OpenSSL, que a imagem slim não traz
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

FROM base AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/contratos/package.json packages/contratos/
RUN pnpm install --frozen-lockfile --filter @prato-cheio/api...
COPY packages/contratos packages/contratos
COPY apps/api apps/api
RUN pnpm --filter @prato-cheio/contratos build && pnpm --filter @prato-cheio/api build
# --legacy: o workspace não usa inject-workspace-packages, e o deploy copia os contratos assim mesmo
RUN pnpm --filter @prato-cheio/api deploy --prod --legacy /saida

FROM base
WORKDIR /app
# CHECKPOINT_DISABLE: a CLI do Prisma não consulta o checkpoint.prisma.io a cada migrate deploy
ENV NODE_ENV=production CHECKPOINT_DISABLE=1
COPY --from=build /saida .
ARG VERSAO=desenvolvimento
ENV VERSAO=$VERSAO
USER node
EXPOSE 3000
# As migrations rodam antes de a api subir (ADR-010); se falharem, a api não sobe
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
