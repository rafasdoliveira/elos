-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Veiculo" AS ENUM ('moto', 'carro');

-- CreateEnum
CREATE TYPE "MotivoDoCancelamento" AS ENUM ('cliente', 'entregador');

-- CreateTable
CREATE TABLE "Configuracao" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "modoManual" BOOLEAN NOT NULL DEFAULT false,
    "minutosAteDesignar" INTEGER NOT NULL DEFAULT 2,
    "minutosAteColeta" INTEGER NOT NULL DEFAULT 10,
    "minutosAteEntrega" INTEGER NOT NULL DEFAULT 30,
    "falhaSemEntregador" INTEGER NOT NULL DEFAULT 10,
    "falhaCancelamento" INTEGER NOT NULL DEFAULT 5,

    CONSTRAINT "Configuracao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tarifa" (
    "veiculo" "Veiculo" NOT NULL,
    "baseEmCentavos" INTEGER NOT NULL,
    "porKmEmCentavos" INTEGER NOT NULL,
    "prazoEmMinutos" INTEGER NOT NULL,

    CONSTRAINT "Tarifa_pkey" PRIMARY KEY ("veiculo")
);

-- CreateTable
CREATE TABLE "Cotacao" (
    "id" TEXT NOT NULL,
    "veiculo" "Veiculo" NOT NULL,
    "cepDeColeta" TEXT,
    "cepDeEntrega" TEXT,
    "distanciaEmDecimos" INTEGER NOT NULL,
    "valorEmCentavos" INTEGER NOT NULL,
    "prazoEmMinutos" INTEGER NOT NULL,
    "validaAte" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Cotacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pedido" (
    "id" TEXT NOT NULL,
    "referencia" TEXT NOT NULL,
    "cotacaoId" TEXT NOT NULL,
    "enderecoDeColeta" TEXT,
    "contatoDeColeta" TEXT,
    "enderecoDeEntrega" TEXT,
    "contatoDeEntrega" TEXT,
    "volumes" INTEGER NOT NULL,
    "pesoEmKg" DOUBLE PRECISION NOT NULL,
    "volumeEmM3" DOUBLE PRECISION NOT NULL,
    "situacao" TEXT NOT NULL,
    "situacaoDesde" TIMESTAMPTZ(3) NOT NULL,
    "coletadoEm" TIMESTAMPTZ(3),
    "finalizadoEm" TIMESTAMPTZ(3),
    "motivoDoCancelamento" "MotivoDoCancelamento",

    CONSTRAINT "Pedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MudancaDeSituacao" (
    "id" SERIAL NOT NULL,
    "pedidoId" TEXT NOT NULL,
    "situacao" TEXT NOT NULL,
    "em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MudancaDeSituacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Pedido_referencia_key" ON "Pedido"("referencia");

-- CreateIndex
CREATE INDEX "Pedido_cotacaoId_idx" ON "Pedido"("cotacaoId");

-- CreateIndex
CREATE INDEX "Pedido_finalizadoEm_idx" ON "Pedido"("finalizadoEm");

-- CreateIndex
CREATE INDEX "MudancaDeSituacao_pedidoId_idx" ON "MudancaDeSituacao"("pedidoId");

-- AddForeignKey
ALTER TABLE "Pedido" ADD CONSTRAINT "Pedido_cotacaoId_fkey" FOREIGN KEY ("cotacaoId") REFERENCES "Cotacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MudancaDeSituacao" ADD CONSTRAINT "MudancaDeSituacao_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "Pedido"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Valores iniciais da SPEC-017 (tela 6.4 do protótipo)
INSERT INTO "Configuracao" DEFAULT VALUES;
INSERT INTO "Tarifa" ("veiculo", "baseEmCentavos", "porKmEmCentavos", "prazoEmMinutos") VALUES
  ('moto', 600, 122, 40),
  ('carro', 1200, 307, 70);
