-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SituacaoDaOferta" ADD VALUE 'expirada';
ALTER TYPE "SituacaoDaOferta" ADD VALUE 'cancelada';

-- AlterTable
ALTER TABLE "Oferta" ADD COLUMN     "canceladaEm" TIMESTAMP(3),
ADD COLUMN     "expiradaEm" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Oferta_situacao_validade_idx" ON "Oferta"("situacao", "validade");
