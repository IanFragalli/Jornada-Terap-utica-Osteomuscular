-- AlterEnum
ALTER TYPE "MomentoJornada" ADD VALUE 'PREVENTIVO';

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "preventivePlanId" TEXT,
ALTER COLUMN "carePlanId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "ExamOrder" ADD COLUMN     "preventivePlanId" TEXT;

-- CreateTable
CREATE TABLE "PreventivePlan" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "planoOrigemId" TEXT,
    "criadoPorId" TEXT,
    "dataInicio" TIMESTAMP(3) NOT NULL,
    "riscoReferencia" "RiskLevel" NOT NULL,
    "intervaloConsultaMeses" INTEGER NOT NULL,
    "intervaloDxaMeses" INTEGER NOT NULL,
    "intervaloLabMeses" INTEGER NOT NULL,
    "intervaloFuncionalMeses" INTEGER NOT NULL,
    "orientacoes" TEXT NOT NULL,
    "justificativa" JSONB NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "motivoEncerramento" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PreventivePlan_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "ExamOrder" ADD CONSTRAINT "ExamOrder_preventivePlanId_fkey" FOREIGN KEY ("preventivePlanId") REFERENCES "PreventivePlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreventivePlan" ADD CONSTRAINT "PreventivePlan_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreventivePlan" ADD CONSTRAINT "PreventivePlan_planoOrigemId_fkey" FOREIGN KEY ("planoOrigemId") REFERENCES "CarePlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreventivePlan" ADD CONSTRAINT "PreventivePlan_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_preventivePlanId_fkey" FOREIGN KEY ("preventivePlanId") REFERENCES "PreventivePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
