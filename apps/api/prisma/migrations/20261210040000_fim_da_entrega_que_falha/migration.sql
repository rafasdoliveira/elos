-- CreateEnum
CREATE TYPE "MotivoDaDevolucao" AS ENUM ('prazo', 'validade', 'desistencia');

-- AlterEnum
ALTER TYPE "SituacaoDaProposta" ADD VALUE 'devolvida';

-- AlterTable
ALTER TABLE "Proposta" ADD COLUMN     "avisoDoValorEm" TIMESTAMP(3),
ADD COLUMN     "devolvidaEm" TIMESTAMP(3),
ADD COLUMN     "esperaAte" TIMESTAMP(3),
ADD COLUMN     "falhouEm" TIMESTAMP(3),
ADD COLUMN     "motivoDaDevolucao" "MotivoDaDevolucao",
ADD COLUMN     "quantidadeAceita" INTEGER;

-- CreateTable
CREATE TABLE "ValorConfirmado" (
    "id" UUID NOT NULL,
    "propostaId" UUID NOT NULL,
    "valorEmCentavos" INTEGER NOT NULL,
    "contaId" UUID NOT NULL,
    "confirmadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ValorConfirmado_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ValorConfirmado_propostaId_idx" ON "ValorConfirmado"("propostaId");

-- AddForeignKey
ALTER TABLE "ValorConfirmado" ADD CONSTRAINT "ValorConfirmado_propostaId_fkey" FOREIGN KEY ("propostaId") REFERENCES "Proposta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Nos aceites antigos, só dá para saber a quantidade quando a necessidade tem um aceite só
UPDATE "Proposta" p SET "quantidadeAceita" = n."atendido"
FROM "Necessidade" n
WHERE n."id" = p."necessidadeId" AND p."situacao" = 'aceita' AND n."atendido" > 0
  AND (SELECT count(*) FROM "Proposta" o WHERE o."necessidadeId" = n."id" AND o."situacao" = 'aceita') = 1;
