-- CreateEnum
CREATE TYPE "CategoriaDaOferta" AS ENUM ('alimentos', 'higiene', 'limpeza', 'outros');

-- CreateEnum
CREATE TYPE "ModoDaOferta" AS ENUM ('moto', 'carro', 'retirada');

-- CreateEnum
CREATE TYPE "SituacaoDaOferta" AS ENUM ('disponivel');

-- CreateTable
CREATE TABLE "Oferta" (
    "id" UUID NOT NULL,
    "doadorId" UUID NOT NULL,
    "produto" TEXT NOT NULL,
    "categoria" "CategoriaDaOferta" NOT NULL,
    "validade" DATE NOT NULL,
    "condicoes" TEXT,
    "modo" "ModoDaOferta" NOT NULL,
    "situacao" "SituacaoDaOferta" NOT NULL DEFAULT 'disponivel',
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Oferta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemDaOferta" (
    "id" UUID NOT NULL,
    "ofertaId" UUID NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "pesoDaUnidade" DOUBLE PRECISION NOT NULL,
    "comprimento" DOUBLE PRECISION NOT NULL,
    "largura" DOUBLE PRECISION NOT NULL,
    "altura" DOUBLE PRECISION NOT NULL,
    "fragil" BOOLEAN NOT NULL,
    "refrigerado" BOOLEAN NOT NULL,

    CONSTRAINT "ItemDaOferta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Oferta_doadorId_idx" ON "Oferta"("doadorId");

-- CreateIndex
CREATE INDEX "ItemDaOferta_ofertaId_idx" ON "ItemDaOferta"("ofertaId");

-- AddForeignKey
ALTER TABLE "Oferta" ADD CONSTRAINT "Oferta_doadorId_fkey" FOREIGN KEY ("doadorId") REFERENCES "Doador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemDaOferta" ADD CONSTRAINT "ItemDaOferta_ofertaId_fkey" FOREIGN KEY ("ofertaId") REFERENCES "Oferta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
