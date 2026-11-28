/*
  Warnings:

  - Added the required column `dataFimPrevista` to the `CarePlan` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "CarePlan" ADD COLUMN     "assessmentId" TEXT,
ADD COLUMN     "criadoPorId" TEXT,
ADD COLUMN     "dataFimPrevista" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "justificativaAbordagem" TEXT,
ADD COLUMN     "motivoStatus" TEXT;

-- AddForeignKey
ALTER TABLE "CarePlan" ADD CONSTRAINT "CarePlan_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarePlan" ADD CONSTRAINT "CarePlan_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
