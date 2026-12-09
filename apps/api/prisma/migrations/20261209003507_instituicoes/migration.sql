-- CreateEnum
CREATE TYPE "FrenteDeAtuacao" AS ENUM ('alimentacao', 'saude', 'assistencia_social');

-- CreateTable
CREATE TABLE "Instituicao" (
    "id" UUID NOT NULL,
    "contaId" UUID NOT NULL,
    "cnpj" TEXT NOT NULL,
    "razaoSocial" TEXT NOT NULL,
    "responsavel" TEXT NOT NULL,
    "endereco" TEXT NOT NULL,
    "cep" TEXT,
    "frente" "FrenteDeAtuacao" NOT NULL,
    "responsavelTecnico" TEXT,
    "registroNoConselho" TEXT,
    "consulta" "SituacaoDaConsulta" NOT NULL,
    "situacaoCadastral" TEXT,
    "codigoNaturezaJuridica" TEXT,
    "consultadoEm" TIMESTAMP(3),
    "proximaTentativa" TIMESTAMP(3),

    CONSTRAINT "Instituicao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Instituicao_contaId_key" ON "Instituicao"("contaId");

-- CreateIndex
CREATE UNIQUE INDEX "Instituicao_cnpj_key" ON "Instituicao"("cnpj");

-- AddForeignKey
ALTER TABLE "Instituicao" ADD CONSTRAINT "Instituicao_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "Conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
