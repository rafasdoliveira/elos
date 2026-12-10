-- AlterTable
ALTER TABLE "EventoDoWebhook" ADD COLUMN     "coletaPrevistaEm" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "Pedido" ADD COLUMN     "coletaPrevistaEm" TIMESTAMPTZ(3);
