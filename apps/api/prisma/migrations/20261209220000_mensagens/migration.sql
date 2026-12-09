-- CreateEnum
CREATE TYPE "AutorDaMensagem" AS ENUM ('doador', 'instituicao');

-- CreateTable
CREATE TABLE "Mensagem" (
    "id" UUID NOT NULL,
    "propostaId" UUID NOT NULL,
    "autor" "AutorDaMensagem" NOT NULL,
    "texto" TEXT NOT NULL,
    "enviadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Mensagem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Mensagem_propostaId_enviadaEm_idx" ON "Mensagem"("propostaId", "enviadaEm");

-- AddForeignKey
ALTER TABLE "Mensagem" ADD CONSTRAINT "Mensagem_propostaId_fkey" FOREIGN KEY ("propostaId") REFERENCES "Proposta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
