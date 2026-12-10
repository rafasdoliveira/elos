-- AlterTable
ALTER TABLE "EventoDoWebhook" ADD COLUMN     "tentativasDesde" TIMESTAMPTZ(3);

-- AlterTable: os pedidos que já existem ficam com o momento da primeira situação do histórico
ALTER TABLE "Pedido" ADD COLUMN     "recebidoEm" TIMESTAMPTZ(3);
UPDATE "Pedido" p SET "recebidoEm" = COALESCE(
  (SELECT MIN(m."em") FROM "MudancaDeSituacao" m WHERE m."pedidoId" = p."id"),
  p."situacaoDesde"
);
ALTER TABLE "Pedido" ALTER COLUMN "recebidoEm" SET NOT NULL;

-- CreateTable
CREATE TABLE "SessaoDoOperador" (
    "id" TEXT NOT NULL,
    "expiraEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SessaoDoOperador_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SessaoDoOperador_expiraEm_idx" ON "SessaoDoOperador"("expiraEm");

-- CreateIndex
CREATE INDEX "Pedido_recebidoEm_idx" ON "Pedido"("recebidoEm");
