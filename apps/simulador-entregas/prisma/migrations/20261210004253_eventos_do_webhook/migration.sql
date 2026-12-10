-- CreateTable
CREATE TABLE "EventoDoWebhook" (
    "id" UUID NOT NULL,
    "pedidoId" TEXT NOT NULL,
    "situacao" TEXT NOT NULL,
    "motivoDoCancelamento" "MotivoDoCancelamento",
    "em" TIMESTAMPTZ(3) NOT NULL,
    "envio" TEXT NOT NULL DEFAULT 'pendente',
    "proximaEm" TIMESTAMPTZ(3),

    CONSTRAINT "EventoDoWebhook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TentativaDoWebhook" (
    "id" SERIAL NOT NULL,
    "eventoId" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "em" TIMESTAMPTZ(3) NOT NULL,
    "status" INTEGER,

    CONSTRAINT "TentativaDoWebhook_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventoDoWebhook_envio_proximaEm_idx" ON "EventoDoWebhook"("envio", "proximaEm");

-- CreateIndex
CREATE INDEX "EventoDoWebhook_pedidoId_idx" ON "EventoDoWebhook"("pedidoId");

-- CreateIndex
CREATE INDEX "TentativaDoWebhook_eventoId_idx" ON "TentativaDoWebhook"("eventoId");

-- AddForeignKey
ALTER TABLE "EventoDoWebhook" ADD CONSTRAINT "EventoDoWebhook_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "Pedido"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TentativaDoWebhook" ADD CONSTRAINT "TentativaDoWebhook_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "EventoDoWebhook"("id") ON DELETE CASCADE ON UPDATE CASCADE;
