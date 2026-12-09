-- CreateEnum
CREATE TYPE "SituacaoDaProposta" AS ENUM ('pendente', 'aceita', 'recusada', 'expirada');

-- AlterEnum
ALTER TYPE "SituacaoDaOferta" ADD VALUE 'em_proposta';

-- CreateTable
CREATE TABLE "Proposta" (
    "id" UUID NOT NULL,
    "ofertaId" UUID NOT NULL,
    "necessidadeId" UUID NOT NULL,
    "situacao" "SituacaoDaProposta" NOT NULL DEFAULT 'pendente',
    "pontuacao" INTEGER NOT NULL,
    "prioridade" INTEGER NOT NULL,
    "urgencia" INTEGER NOT NULL,
    "proximidade" INTEGER NOT NULL,
    "equidade" INTEGER NOT NULL,
    "pesos" JSONB NOT NULL,
    "diasSemDoacao" INTEGER,
    "aceitasEm30Dias" INTEGER NOT NULL,
    "prazo" TIMESTAMP(3) NOT NULL,
    "lembreteEnviadoEm" TIMESTAMP(3),
    "respondidaEm" TIMESTAMP(3),
    "expiradaEm" TIMESTAMP(3),
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Proposta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Proposta_situacao_prazo_idx" ON "Proposta"("situacao", "prazo");

-- CreateIndex
CREATE INDEX "Proposta_ofertaId_idx" ON "Proposta"("ofertaId");

-- CreateIndex
CREATE INDEX "Proposta_necessidadeId_idx" ON "Proposta"("necessidadeId");

-- AddForeignKey
ALTER TABLE "Proposta" ADD CONSTRAINT "Proposta_ofertaId_fkey" FOREIGN KEY ("ofertaId") REFERENCES "Oferta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proposta" ADD CONSTRAINT "Proposta_necessidadeId_fkey" FOREIGN KEY ("necessidadeId") REFERENCES "Necessidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;
