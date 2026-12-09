-- CreateEnum
CREATE TYPE "FormaDeChegada" AS ENUM ('entrega', 'retirada');

-- AlterTable
ALTER TABLE "Oferta" ADD COLUMN     "telefoneParaColeta" TEXT;

-- AlterTable
ALTER TABLE "Proposta" ADD COLUMN     "chegada" "FormaDeChegada",
ADD COLUMN     "codigoDaEntrega" TEXT,
ADD COLUMN     "entregueEm" TIMESTAMP(3),
ADD COLUMN     "situacaoDaEntrega" TEXT,
ADD COLUMN     "valorDaEntregaEmCentavos" INTEGER;

-- As aceitas antes da SPEC-019 já têm o código de retirada: continuam como retirada
UPDATE "Proposta" SET "chegada" = 'retirada' WHERE "codigoDeRetirada" IS NOT NULL;
