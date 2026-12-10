-- AlterTable
ALTER TABLE "Entrega" ADD COLUMN     "ultimoEventoEm" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "EventoRecebido" (
    "id" UUID NOT NULL,
    "recebidoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventoRecebido_pkey" PRIMARY KEY ("id")
);
