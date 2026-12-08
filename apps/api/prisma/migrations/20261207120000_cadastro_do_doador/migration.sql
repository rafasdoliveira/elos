-- CreateEnum
CREATE TYPE "Perfil" AS ENUM ('admin', 'instituicao', 'empresa');

-- CreateEnum
CREATE TYPE "SituacaoDaConta" AS ENUM ('pendente', 'aprovada', 'recusada');

-- CreateEnum
CREATE TYPE "SituacaoDaConsulta" AS ENUM ('feita', 'pendente');

-- CreateTable
CREATE TABLE "Conta" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "perfil" "Perfil" NOT NULL,
    "situacao" "SituacaoDaConta" NOT NULL DEFAULT 'pendente',
    "motivoDaRecusa" TEXT,
    "emailConfirmadoEm" TIMESTAMP(3),
    "termosAceitosEm" TIMESTAMP(3) NOT NULL,
    "versaoDosTermos" TEXT NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Conta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Doador" (
    "id" UUID NOT NULL,
    "contaId" UUID NOT NULL,
    "cnpj" TEXT NOT NULL,
    "razaoSocial" TEXT NOT NULL,
    "responsavel" TEXT NOT NULL,
    "endereco" TEXT NOT NULL,
    "cep" TEXT,
    "consulta" "SituacaoDaConsulta" NOT NULL,
    "situacaoCadastral" TEXT,
    "codigoNaturezaJuridica" TEXT,
    "consultadoEm" TIMESTAMP(3),
    "proximaTentativa" TIMESTAMP(3),

    CONSTRAINT "Doador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TokenDeConfirmacao" (
    "id" UUID NOT NULL,
    "contaId" UUID NOT NULL,
    "hash" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TokenDeConfirmacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Conta_email_key" ON "Conta"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Doador_contaId_key" ON "Doador"("contaId");

-- CreateIndex
CREATE UNIQUE INDEX "Doador_cnpj_key" ON "Doador"("cnpj");

-- CreateIndex
CREATE UNIQUE INDEX "TokenDeConfirmacao_hash_key" ON "TokenDeConfirmacao"("hash");

-- AddForeignKey
ALTER TABLE "Doador" ADD CONSTRAINT "Doador_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "Conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TokenDeConfirmacao" ADD CONSTRAINT "TokenDeConfirmacao_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "Conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

