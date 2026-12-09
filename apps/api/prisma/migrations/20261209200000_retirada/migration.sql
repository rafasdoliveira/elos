-- AlterEnum
ALTER TYPE "SituacaoDaOferta" ADD VALUE 'concluida';

-- AlterTable
ALTER TABLE "Proposta" ADD COLUMN     "codigoDeRetirada" TEXT,
ADD COLUMN     "errosDeRetirada" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "errosDeRetiradaDesde" TIMESTAMP(3),
ADD COLUMN     "retiradaEm" TIMESTAMP(3);
