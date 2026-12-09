-- AlterEnum
ALTER TYPE "SituacaoDaConta" ADD VALUE 'desativada';

-- AlterTable
ALTER TABLE "Conta" ADD COLUMN     "desativadaEm" TIMESTAMP(3),
ADD COLUMN     "desativadaPor" UUID;

-- CreateTable
CREATE TABLE "ConviteDeAdmin" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "convidadoPor" UUID NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usadoEm" TIMESTAMP(3),
    "substituidoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConviteDeAdmin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConviteDeAdmin_hash_key" ON "ConviteDeAdmin"("hash");

-- CreateIndex
CREATE INDEX "ConviteDeAdmin_email_idx" ON "ConviteDeAdmin"("email");
