# Imagem da api (ADR-010, ADR-032). Construa na raiz do monorepo:
#   docker build -f apps/api/Dockerfile --build-arg VERSAO=<tag> -t elos-api .

FROM node:24-slim AS build
# O prisma generate precisa do OpenSSL, que a imagem slim não traz
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/contratos/package.json packages/contratos/
RUN pnpm install --frozen-lockfile --filter @elos/api...
COPY packages/contratos packages/contratos
COPY apps/api apps/api
RUN pnpm --filter @elos/contratos build && pnpm --filter @elos/api build
# --legacy: o workspace não usa inject-workspace-packages, e o deploy copia os contratos assim mesmo
RUN pnpm --filter @elos/api deploy --prod --legacy /saida

# Distroless (#101): sem shell, sem gerenciador de pacotes e com poucos pacotes do sistema, que eram
# a origem das vulnerabilidades sem correção da node:24-slim. A tag nonroot roda como o usuário 65532
FROM gcr.io/distroless/nodejs24-debian13:nonroot
WORKDIR /app
# /nodejs/bin no PATH: o healthcheck do Terraform chama "node", como nas imagens anteriores
# CHECKPOINT_DISABLE: a CLI do Prisma não consulta o checkpoint.prisma.io a cada migrate deploy
ENV PATH=/nodejs/bin:/usr/local/bin:/usr/bin:/bin NODE_ENV=production CHECKPOINT_DISABLE=1
COPY --from=build /saida .
ARG VERSAO=desenvolvimento
ENV VERSAO=$VERSAO
# Explícito, embora a tag nonroot já rode assim: o Trivy só confere o usuário pelo Dockerfile
# (DS-0002, ADR-023)
USER nonroot
EXPOSE 3000
# O ENTRYPOINT da imagem é o node; o iniciar.mjs aplica as migrations antes de a api subir (ADR-010)
CMD ["iniciar.mjs"]
