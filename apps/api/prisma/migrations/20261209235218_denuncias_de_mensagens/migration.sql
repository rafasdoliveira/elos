-- CreateEnum
CREATE TYPE "MotivoDaDenuncia" AS ENUM ('identificacao', 'desrespeito', 'outro');

-- CreateEnum
CREATE TYPE "ResultadoDaDenuncia" AS ENUM ('procedente', 'improcedente');

-- CreateTable
CREATE TABLE "Denuncia" (
    "id" UUID NOT NULL,
    "mensagemId" UUID NOT NULL,
    "motivo" "MotivoDaDenuncia" NOT NULL,
    "comentario" TEXT,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resultado" "ResultadoDaDenuncia",
    "observacao" TEXT,
    "encerradaPorId" UUID,
    "encerradaEm" TIMESTAMP(3),

    CONSTRAINT "Denuncia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Denuncia_mensagemId_key" ON "Denuncia"("mensagemId");

-- CreateIndex
CREATE INDEX "Denuncia_resultado_criadaEm_idx" ON "Denuncia"("resultado", "criadaEm");

-- AddForeignKey
ALTER TABLE "Denuncia" ADD CONSTRAINT "Denuncia_mensagemId_fkey" FOREIGN KEY ("mensagemId") REFERENCES "Mensagem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Denuncia" ADD CONSTRAINT "Denuncia_encerradaPorId_fkey" FOREIGN KEY ("encerradaPorId") REFERENCES "Conta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
