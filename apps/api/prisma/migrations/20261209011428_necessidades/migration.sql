-- CreateEnum
CREATE TYPE "CategoriaDaNecessidade" AS ENUM ('alimentos', 'higiene', 'limpeza', 'outros');

-- CreateEnum
CREATE TYPE "UnidadeDaNecessidade" AS ENUM ('kg', 'litros', 'unidades', 'pacotes', 'caixas');

-- CreateEnum
CREATE TYPE "PrioridadeDaNecessidade" AS ENUM ('alta', 'media', 'baixa');

-- CreateEnum
CREATE TYPE "SituacaoDaNecessidade" AS ENUM ('aberta', 'em_andamento', 'atendida', 'encerrada');

-- CreateEnum
CREATE TYPE "MotivoDoEncerramento" AS ENUM ('instituicao', 'data_limite');

-- CreateTable
CREATE TABLE "Necessidade" (
    "id" UUID NOT NULL,
    "instituicaoId" UUID NOT NULL,
    "descricao" TEXT NOT NULL,
    "categoria" "CategoriaDaNecessidade" NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "atendido" INTEGER NOT NULL DEFAULT 0,
    "unidade" "UnidadeDaNecessidade" NOT NULL,
    "prioridade" "PrioridadeDaNecessidade" NOT NULL,
    "dataLimite" DATE,
    "situacao" "SituacaoDaNecessidade" NOT NULL DEFAULT 'aberta',
    "encerradaEm" TIMESTAMP(3),
    "motivoDoEncerramento" "MotivoDoEncerramento",
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Necessidade_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Necessidade_instituicaoId_situacao_idx" ON "Necessidade"("instituicaoId", "situacao");

-- CreateIndex
CREATE INDEX "Necessidade_situacao_dataLimite_idx" ON "Necessidade"("situacao", "dataLimite");

-- AddForeignKey
ALTER TABLE "Necessidade" ADD CONSTRAINT "Necessidade_instituicaoId_fkey" FOREIGN KEY ("instituicaoId") REFERENCES "Instituicao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
