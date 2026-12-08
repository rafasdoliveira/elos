-- CreateTable
CREATE TABLE "TokenDeRenovacao" (
    "id" UUID NOT NULL,
    "contaId" UUID NOT NULL,
    "hash" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "trocadoEm" TIMESTAMP(3),
    "revogadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TokenDeRenovacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TokenDeNovaSenha" (
    "id" UUID NOT NULL,
    "contaId" UUID NOT NULL,
    "hash" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TokenDeNovaSenha_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TokenDeRenovacao_hash_key" ON "TokenDeRenovacao"("hash");

-- CreateIndex
CREATE INDEX "TokenDeRenovacao_contaId_idx" ON "TokenDeRenovacao"("contaId");

-- CreateIndex
CREATE UNIQUE INDEX "TokenDeNovaSenha_hash_key" ON "TokenDeNovaSenha"("hash");

-- CreateIndex
CREATE INDEX "TokenDeNovaSenha_contaId_idx" ON "TokenDeNovaSenha"("contaId");

-- AddForeignKey
ALTER TABLE "TokenDeRenovacao" ADD CONSTRAINT "TokenDeRenovacao_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "Conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TokenDeNovaSenha" ADD CONSTRAINT "TokenDeNovaSenha_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "Conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
