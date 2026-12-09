-- CreateTable
CREATE TABLE "Entrega" (
    "referencia" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "veiculo" TEXT NOT NULL,
    "valorEmCentavos" INTEGER NOT NULL,
    "situacao" TEXT NOT NULL,
    "situacaoEm" TIMESTAMP(3) NOT NULL,
    "avisada" TEXT,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Entrega_pkey" PRIMARY KEY ("referencia")
);

-- CreateIndex
CREATE UNIQUE INDEX "Entrega_codigo_key" ON "Entrega"("codigo");

-- CreateIndex
CREATE INDEX "Entrega_situacao_idx" ON "Entrega"("situacao");
