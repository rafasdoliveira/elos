-- AlterTable
ALTER TABLE "Proposta" ADD COLUMN     "novaCotacaoEmCentavos" INTEGER,
ADD COLUMN     "proximaTentativaEm" TIMESTAMP(3),
ADD COLUMN     "referenciaDaEntrega" UUID,
ADD COLUMN     "referenciaEmEnvio" UUID,
ADD COLUMN     "telefoneDaEntrega" TEXT,
ADD COLUMN     "valorConfirmadoEmCentavos" INTEGER;

-- CreateTable
CREATE TABLE "SituacaoDaEntrega" (
    "id" UUID NOT NULL,
    "propostaId" UUID NOT NULL,
    "referencia" UUID NOT NULL,
    "situacao" TEXT NOT NULL,
    "em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SituacaoDaEntrega_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SituacaoDaEntrega_propostaId_idx" ON "SituacaoDaEntrega"("propostaId");

-- CreateIndex
CREATE UNIQUE INDEX "SituacaoDaEntrega_referencia_situacao_key" ON "SituacaoDaEntrega"("referencia", "situacao");

-- AddForeignKey
ALTER TABLE "SituacaoDaEntrega" ADD CONSTRAINT "SituacaoDaEntrega_propostaId_fkey" FOREIGN KEY ("propostaId") REFERENCES "Proposta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
