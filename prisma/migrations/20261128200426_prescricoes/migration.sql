/*
  Warnings:

  - You are about to drop the column `antirreabsortiva` on the `Prescription` table. All the data in the column will be lost.
  - Added the required column `classe` to the `Prescription` table without a default value. This is not possible if the table is not empty.
  - Added the required column `prescritorId` to the `Prescription` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ClasseTerapia" AS ENUM ('ANTIRREABSORTIVA', 'ANABOLICA', 'SUPLEMENTO', 'HORMONAL', 'REGENERATIVA', 'ADJUVANTE_FISICO', 'OUTRA');

-- CreateEnum
CREATE TYPE "StatusPrescricao" AS ENUM ('AGUARDANDO_CONSENTIMENTO', 'ATIVA', 'SUSPENSA', 'ENCERRADA');

-- CreateEnum
CREATE TYPE "GravidadeEvento" AS ENUM ('LEVE', 'MODERADO', 'GRAVE');

-- AlterTable
ALTER TABLE "Prescription" DROP COLUMN "antirreabsortiva",
ADD COLUMN     "alertasAceitos" JSONB,
ADD COLUMN     "classe" "ClasseTerapia" NOT NULL,
ADD COLUMN     "justificativaTfge" TEXT,
ADD COLUMN     "motivoStatus" TEXT,
ADD COLUMN     "orientacoesPaciente" TEXT,
ADD COLUMN     "prescritorId" TEXT NOT NULL,
ADD COLUMN     "riscosInformados" TEXT,
ADD COLUMN     "status" "StatusPrescricao" NOT NULL DEFAULT 'ATIVA',
ADD COLUMN     "termoRegistradoPorId" TEXT;

-- CreateTable
CREATE TABLE "Administration" (
    "id" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "registradoPorId" TEXT NOT NULL,
    "lote" TEXT,
    "localAplicacao" TEXT,
    "checklist" JSONB,
    "sinaisVitais" JSONB,
    "valoresVerificados" JSONB NOT NULL,
    "observacoes" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Administration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdverseEvent" (
    "id" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "descricao" TEXT NOT NULL,
    "gravidade" "GravidadeEvento" NOT NULL,
    "conduta" TEXT NOT NULL,
    "registradoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdverseEvent_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_prescritorId_fkey" FOREIGN KEY ("prescritorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Administration" ADD CONSTRAINT "Administration_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Administration" ADD CONSTRAINT "Administration_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdverseEvent" ADD CONSTRAINT "AdverseEvent_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdverseEvent" ADD CONSTRAINT "AdverseEvent_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
