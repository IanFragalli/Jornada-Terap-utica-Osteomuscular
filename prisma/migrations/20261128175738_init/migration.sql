-- CreateEnum
CREATE TYPE "Role" AS ENUM ('MEDICO', 'NUTRICIONISTA', 'FISIOTERAPEUTA', 'EDUCADOR_FISICO', 'ADMIN');

-- CreateEnum
CREATE TYPE "Sexo" AS ENUM ('FEMININO', 'MASCULINO');

-- CreateEnum
CREATE TYPE "NivelAtividade" AS ENUM ('SEDENTARIO', 'LEVE', 'MODERADO', 'INTENSO');

-- CreateEnum
CREATE TYPE "StatusJornada" AS ENUM ('TRIAGEM', 'ATIVO', 'EM_RENOVACAO', 'PREVENTIVO', 'ALTA');

-- CreateEnum
CREATE TYPE "MecanismoFratura" AS ENUM ('FRAGILIDADE', 'TRAUMA_ALTA_ENERGIA', 'DESCONHECIDO');

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('BAIXO', 'MODERADO', 'ALTO', 'MUITO_ALTO');

-- CreateEnum
CREATE TYPE "Abordagem" AS ENUM ('A', 'B', 'C');

-- CreateEnum
CREATE TYPE "TipoExame" AS ENUM ('DENSITOMETRIA', 'LABORATORIAL', 'IMAGEM', 'FUNCIONAL');

-- CreateEnum
CREATE TYPE "StatusExame" AS ENUM ('PENDENTE', 'COLETADO', 'LAUDADO');

-- CreateEnum
CREATE TYPE "MomentoJornada" AS ENUM ('BASELINE', 'M3', 'M6', 'M9', 'M12');

-- CreateEnum
CREATE TYPE "StatusPlano" AS ENUM ('ATIVO', 'CONCLUIDO', 'RENOVADO', 'SUSPENSO');

-- CreateEnum
CREATE TYPE "CategoriaIntervencao" AS ENUM ('NUTRICAO', 'FISIOTERAPIA', 'EXERCICIO', 'FARMACOLOGIA', 'SUPLEMENTACAO');

-- CreateEnum
CREATE TYPE "ViaTerapeutica" AS ENUM ('INJETAVEL', 'ORAL_MANIPULADO', 'VENOSA', 'OUTRA');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "registro" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "acao" TEXT NOT NULL,
    "entidade" TEXT NOT NULL,
    "entidadeId" TEXT,
    "motivo" TEXT,
    "dados" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Patient" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "dataNascimento" TIMESTAMP(3) NOT NULL,
    "sexo" "Sexo" NOT NULL,
    "pesoKg" DOUBLE PRECISION NOT NULL,
    "alturaCm" DOUBLE PRECISION NOT NULL,
    "imc" DOUBLE PRECISION NOT NULL,
    "historicoFamiliarFratura" BOOLEAN NOT NULL DEFAULT false,
    "comorbidades" TEXT[],
    "medicamentosEmUso" TEXT[],
    "tabagismo" BOOLEAN NOT NULL DEFAULT false,
    "etilismo" BOOLEAN NOT NULL DEFAULT false,
    "nivelAtividade" "NivelAtividade" NOT NULL DEFAULT 'SEDENTARIO',
    "corticoideUso" BOOLEAN NOT NULL DEFAULT false,
    "corticoideDoseMgDia" DOUBLE PRECISION,
    "corticoideMeses" INTEGER,
    "menopausa" BOOLEAN NOT NULL DEFAULT false,
    "idadeMenopausa" INTEGER,
    "quedasUltimos12m" INTEGER NOT NULL DEFAULT 0,
    "ultimaQueda" TIMESTAMP(3),
    "consentimentoLgpd" BOOLEAN NOT NULL DEFAULT false,
    "consentimentoLgpdEm" TIMESTAMP(3),
    "statusJornada" "StatusJornada" NOT NULL DEFAULT 'TRIAGEM',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PreviousFracture" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "local" TEXT NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "mecanismo" "MecanismoFratura" NOT NULL,

    CONSTRAINT "PreviousFracture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assessment" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "avaliadorId" TEXT NOT NULL,
    "dataAvaliacao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fraxMaiorSemDmo" DOUBLE PRECISION,
    "fraxQuadrilSemDmo" DOUBLE PRECISION,
    "fraxMaiorComDmo" DOUBLE PRECISION,
    "fraxQuadrilComDmo" DOUBLE PRECISION,
    "fraxLimiarMaior" DOUBLE PRECISION,
    "fraxLimiarQuadril" DOUBLE PRECISION,
    "tScoreMinimo" DOUBLE PRECISION,
    "criteriosTriagem" JSONB NOT NULL,
    "sarcF" INTEGER,
    "preensaoKg" DOUBLE PRECISION,
    "sentarLevantar5xSeg" DOUBLE PRECISION,
    "tugSeg" DOUBLE PRECISION,
    "velocidadeMarchaMs" DOUBLE PRECISION,
    "circPanturrilhaCm" DOUBLE PRECISION,
    "apoioUnipodalSeg" DOUBLE PRECISION,
    "riscoSugerido" "RiskLevel" NOT NULL,
    "abordagemSugerida" "Abordagem" NOT NULL,
    "justificativaMotor" JSONB NOT NULL,
    "classificacaoRisco" "RiskLevel" NOT NULL,
    "abordagemDefinida" "Abordagem" NOT NULL,
    "justificativaDecisao" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamOrder" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "assessmentId" TEXT,
    "carePlanId" TEXT,
    "tipo" "TipoExame" NOT NULL,
    "codigo" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "justificativaClinica" TEXT NOT NULL,
    "dataSolicitacao" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dataPrevista" TIMESTAMP(3),
    "dataResultado" TIMESTAMP(3),
    "resultado" JSONB,
    "status" "StatusExame" NOT NULL DEFAULT 'PENDENTE',
    "momento" "MomentoJornada" NOT NULL,

    CONSTRAINT "ExamOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarePlan" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "tipoAbordagem" "Abordagem" NOT NULL,
    "dataInicio" TIMESTAMP(3) NOT NULL,
    "duracaoMeses" INTEGER NOT NULL,
    "status" "StatusPlano" NOT NULL DEFAULT 'ATIVO',
    "objetivosPorFase" JSONB NOT NULL,
    "criteriosEvolucao" JSONB NOT NULL,
    "versao" INTEGER NOT NULL DEFAULT 1,
    "planoAnteriorId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CarePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Intervention" (
    "id" TEXT NOT NULL,
    "carePlanId" TEXT NOT NULL,
    "categoria" "CategoriaIntervencao" NOT NULL,
    "responsavelId" TEXT,
    "descricao" TEXT NOT NULL,
    "frequencia" TEXT NOT NULL,
    "duracao" TEXT NOT NULL,
    "metasMensuraveis" JSONB NOT NULL,
    "criterioProgressao" TEXT NOT NULL,

    CONSTRAINT "Intervention_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Prescription" (
    "id" TEXT NOT NULL,
    "carePlanId" TEXT NOT NULL,
    "via" "ViaTerapeutica" NOT NULL,
    "principioAtivo" TEXT NOT NULL,
    "antirreabsortiva" BOOLEAN NOT NULL DEFAULT false,
    "dose" TEXT NOT NULL,
    "periodicidade" TEXT NOT NULL,
    "duracao" TEXT NOT NULL,
    "indicacao" TEXT NOT NULL,
    "monitoramentoExigido" JSONB NOT NULL,
    "contraindicacoesVerificadas" JSONB NOT NULL,
    "examesControleVinculados" TEXT[],
    "termoConsentimentoEm" TIMESTAMP(3),
    "detalhes" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Prescription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FollowUp" (
    "id" TEXT NOT NULL,
    "carePlanId" TEXT NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "adesaoPercent" INTEGER,
    "eventosAdversos" JSONB,
    "examesMomento" TEXT[],
    "evolucaoClinica" TEXT,
    "ajusteConduta" TEXT,
    "proximoRetorno" TIMESTAMP(3),

    CONSTRAINT "FollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "AuditLog_entidade_entidadeId_idx" ON "AuditLog"("entidade", "entidadeId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "ExamOrder_patientId_momento_idx" ON "ExamOrder"("patientId", "momento");

-- CreateIndex
CREATE UNIQUE INDEX "CarePlan_planoAnteriorId_key" ON "CarePlan"("planoAnteriorId");

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreviousFracture" ADD CONSTRAINT "PreviousFracture_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_avaliadorId_fkey" FOREIGN KEY ("avaliadorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamOrder" ADD CONSTRAINT "ExamOrder_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamOrder" ADD CONSTRAINT "ExamOrder_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamOrder" ADD CONSTRAINT "ExamOrder_carePlanId_fkey" FOREIGN KEY ("carePlanId") REFERENCES "CarePlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarePlan" ADD CONSTRAINT "CarePlan_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarePlan" ADD CONSTRAINT "CarePlan_planoAnteriorId_fkey" FOREIGN KEY ("planoAnteriorId") REFERENCES "CarePlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intervention" ADD CONSTRAINT "Intervention_carePlanId_fkey" FOREIGN KEY ("carePlanId") REFERENCES "CarePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intervention" ADD CONSTRAINT "Intervention_responsavelId_fkey" FOREIGN KEY ("responsavelId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_carePlanId_fkey" FOREIGN KEY ("carePlanId") REFERENCES "CarePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUp" ADD CONSTRAINT "FollowUp_carePlanId_fkey" FOREIGN KEY ("carePlanId") REFERENCES "CarePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
