-- CreateTable
CREATE TABLE "ConfiguracaoDaPontuacao" (
    "id" UUID NOT NULL,
    "pesoPrioridade" INTEGER NOT NULL,
    "pesoUrgencia" INTEGER NOT NULL,
    "pesoProximidade" INTEGER NOT NULL,
    "pesoEquidade" INTEGER NOT NULL,
    "prazoPereciveisHoras" INTEGER NOT NULL,
    "prazoDemaisHoras" INTEGER NOT NULL,
    "digitosDoCep" INTEGER NOT NULL,
    "alteradaPorId" UUID NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConfiguracaoDaPontuacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConfiguracaoDaPontuacao_criadaEm_idx" ON "ConfiguracaoDaPontuacao"("criadaEm");

-- AddForeignKey
ALTER TABLE "ConfiguracaoDaPontuacao" ADD CONSTRAINT "ConfiguracaoDaPontuacao_alteradaPorId_fkey" FOREIGN KEY ("alteradaPorId") REFERENCES "Conta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
