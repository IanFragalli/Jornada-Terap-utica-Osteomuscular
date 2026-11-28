-- AlterTable
ALTER TABLE "FollowUp" ADD COLUMN     "circPanturrilhaCm" DOUBLE PRECISION,
ADD COLUMN     "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "novaFratura" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "novaFraturaLocal" TEXT,
ADD COLUMN     "pesoKg" DOUBLE PRECISION,
ADD COLUMN     "preensaoKg" DOUBLE PRECISION,
ADD COLUMN     "quedasNoPeriodo" INTEGER,
ADD COLUMN     "registradoPorId" TEXT,
ADD COLUMN     "sentarLevantar5xSeg" DOUBLE PRECISION,
ADD COLUMN     "tugSeg" DOUBLE PRECISION,
ADD COLUMN     "velocidadeMarchaMs" DOUBLE PRECISION;

-- CreateIndex
CREATE INDEX "FollowUp_carePlanId_data_idx" ON "FollowUp"("carePlanId", "data");

-- AddForeignKey
ALTER TABLE "FollowUp" ADD CONSTRAINT "FollowUp_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
