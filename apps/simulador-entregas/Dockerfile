# Imagem do simulador de entregas (ADR-022), no molde da api (ADR-010, ADR-032).
# Construa na raiz do monorepo:
#   docker build -f apps/simulador-entregas/Dockerfile --build-arg VERSAO=<tag> -t elos-simulador .

FROM node:24-slim AS build
# O prisma generate precisa do OpenSSL, que a imagem slim não traz
RUN apt-get update   && apt-get install -y --no-install-recommends openssl   && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/simulador-entregas/package.json apps/simulador-entregas/
COPY apps/simulador-entregas/painel/package.json apps/simulador-entregas/painel/
COPY packages/contratos/package.json packages/contratos/
RUN pnpm install --frozen-lockfile --filter @elos/simulador-entregas... --filter @elos/painel-simulador...
COPY packages/contratos packages/contratos
COPY apps/simulador-entregas apps/simulador-entregas
# O painel do operador (SPEC-024) sai em painel/dist, que o servidor entrega em /painel
RUN pnpm --filter @elos/contratos build \
  && pnpm --filter @elos/painel-simulador build \
  && pnpm --filter @elos/simulador-entregas build
# --legacy: o workspace não usa inject-workspace-packages, e o deploy copia os contratos assim mesmo
RUN pnpm --filter @elos/simulador-entregas deploy --prod --legacy /saida
# Só o WebAssembly do PostgreSQL fica, como na api (#82)
RUN cd /saida/node_modules/.pnpm   && find @prisma+client@*/node_modules/@prisma/client/runtime prisma@*/node_modules/prisma/build     -maxdepth 1 -type f     \( -name '*sqlserver*' -o -name '*cockroachdb*' -o -name '*mysql*' -o -name '*sqlite*' \)     -delete

# Distroless, como a api (#101): sem shell e rodando como o usuário 65532
FROM gcr.io/distroless/nodejs24-debian13:nonroot
WORKDIR /app
# /nodejs/bin no PATH: o healthcheck do Terraform chama "node"
# CHECKPOINT_DISABLE: a CLI do Prisma não consulta o checkpoint.prisma.io a cada migrate deploy
ENV PATH=/nodejs/bin:/usr/local/bin:/usr/bin:/bin NODE_ENV=production CHECKPOINT_DISABLE=1
COPY --from=build /saida .
ARG VERSAO=desenvolvimento
ENV VERSAO=$VERSAO
# Explícito: o Trivy só confere o usuário pelo Dockerfile (DS-0002, ADR-023)
USER nonroot
EXPOSE 3002
CMD ["iniciar.mjs"]
