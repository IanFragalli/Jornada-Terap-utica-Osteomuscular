"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { registrarAuditoria } from "@/lib/audit";
import { PROTOCOLOS, dataFimPlano, distribuirFases, type CriterioPlano, type FasePlano } from "@/lib/clinical/abordagens";
import { dataPrevistaMomento, momentosParaDuracao, sugerirExamesMomento } from "@/lib/clinical/jornada-exames";
import { gerarAgenda } from "@/lib/clinical/multidisciplinar";
import type { ResultadoTriagem } from "@/lib/triage/engine";
import type { TriagemInput } from "@/lib/triage/schema";
import type { ResultadoAcao } from "../../actions";

const criarSchema = z.object({
  abordagem: z.enum(["A", "B", "C"]),
  dataInicio: z.coerce.date(),
  duracaoMeses: z.number().int().min(3).max(12),
  /** Ações por fase, editadas pelo profissional (uma lista por fase, na ordem) */
  acoesPorFase: z.array(z.array(z.string().trim().min(1))),
  criterios: z.array(z.string().trim().min(1)).min(1, "Informe ao menos um critério de evolução"),
  justificativaAbordagem: z.string().optional(),
});

export async function criarPlano(patientId: string, raw: unknown): Promise<ResultadoAcao<{ id: string; examesGerados: number; momentosVinculados: string[] }>> {
  const user = await exigirPermissao("gerenciarPlano");
  const parsed = criarSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const d = parsed.data;

  const p = PROTOCOLOS[d.abordagem];
  if (d.duracaoMeses < p.duracaoMin || d.duracaoMeses > p.duracaoMax)
    return { ok: false, erro: `Abordagem ${d.abordagem}: duração deve ser de ${p.duracaoMin} a ${p.duracaoMax} meses` };

  const paciente = await prisma.patient.findUnique({
    where: { id: patientId },
    include: {
      assessments: { orderBy: { dataAvaliacao: "desc" }, take: 1 },
      carePlans: { where: { status: "ATIVO" } },
      examOrders: { where: { carePlanId: null }, select: { id: true, momento: true } },
    },
  });
  if (!paciente) return { ok: false, erro: "Paciente não encontrado" };
  const a = paciente.assessments[0];
  if (!a) return { ok: false, erro: "Realize a triagem antes de criar o plano" };
  if (paciente.carePlans.length > 0) return { ok: false, erro: "O paciente já tem um plano ativo. Conclua ou suspenda antes, ou use a renovação." };

  const divergente = d.abordagem !== a.abordagemDefinida;
  if (divergente && !d.justificativaAbordagem?.trim())
    return { ok: false, erro: `Justifique a escolha da abordagem ${d.abordagem} (triagem definiu ${a.abordagemDefinida})` };

  const fasesBase = distribuirFases(d.abordagem, d.duracaoMeses);
  if (d.acoesPorFase.length !== fasesBase.length) return { ok: false, erro: "Fases não correspondem à abordagem" };
  const fases: FasePlano[] = fasesBase.map((f, i) => ({ ...f, acoes: d.acoesPorFase[i] }));
  const criterios: CriterioPlano[] = d.criterios.map((texto) => ({ texto, status: "NAO_AVALIADO" }));

  // Exames de controle: momentos que cabem na duração. Momentos já solicitados
  // (sem plano) são vinculados ao plano em vez de duplicados.
  const ctx = {
    sexo: paciente.sexo,
    imc: paciente.imc,
    doencasOsseas: (a.criteriosTriagem as unknown as TriagemInput).anamnese?.doencasOsseas ?? [],
    resultado: a.justificativaMotor as unknown as ResultadoTriagem,
  };
  const momentos = momentosParaDuracao(d.duracaoMeses);
  const existentes = new Set(paciente.examOrders.map((e) => e.momento));
  const novos = momentos
    .filter((m) => !existentes.has(m))
    .flatMap((m) =>
      sugerirExamesMomento(m, ctx)
        .filter((e) => e.preSelecionado)
        .map((e) => ({
          patientId,
          tipo: e.tipo,
          codigo: e.codigo,
          nome: e.nome,
          justificativaClinica: e.justificativaPadrao,
          momento: m,
          dataPrevista: m === "BASELINE" ? null : dataPrevistaMomento(d.dataInicio, m),
        })),
    );
  const vinculados = momentos.filter((m) => existentes.has(m));

  const plano = await prisma.$transaction(async (tx) => {
    const plano = await tx.carePlan.create({
      data: {
        patientId,
        assessmentId: a.id,
        criadoPorId: user.id,
        tipoAbordagem: d.abordagem,
        dataInicio: d.dataInicio,
        duracaoMeses: d.duracaoMeses,
        dataFimPrevista: dataFimPlano(d.dataInicio, d.duracaoMeses),
        objetivosPorFase: fases as unknown as object,
        criteriosEvolucao: criterios as unknown as object,
        justificativaAbordagem: d.justificativaAbordagem?.trim() || null,
      },
    });
    if (novos.length) await tx.examOrder.createMany({ data: novos.map((n) => ({ ...n, carePlanId: plano.id })) });
    // Vincula exames avulsos dos momentos do plano e recalcula a data prevista pela âncora do plano
    for (const m of vinculados) {
      await tx.examOrder.updateMany({
        where: { patientId, carePlanId: null, momento: m },
        data: { carePlanId: plano.id, ...(m === "BASELINE" ? {} : { dataPrevista: dataPrevistaMomento(d.dataInicio, m) }) },
      });
    }
    await tx.appointment.createMany({
      data: gerarAgenda(d.dataInicio, d.duracaoMeses).map((i) => ({ ...i, carePlanId: plano.id, patientId })),
    });
    await tx.patient.update({ where: { id: patientId }, data: { statusJornada: "ATIVO" } });
    await registrarAuditoria(
      {
        userId: user.id,
        acao: divergente ? "OVERRIDE" : "CREATE",
        entidade: "CarePlan",
        entidadeId: plano.id,
        motivo: d.justificativaAbordagem?.trim() || undefined,
        dados: { abordagem: d.abordagem, abordagemTriagem: a.abordagemDefinida, duracaoMeses: d.duracaoMeses, examesGerados: novos.length },
      },
      tx,
    );
    return plano;
  });

  revalidatePath(`/pacientes/${patientId}`);
  return { ok: true, data: { id: plano.id, examesGerados: novos.length, momentosVinculados: vinculados } };
}

const statusSchema = z.object({
  status: z.enum(["ATIVO", "CONCLUIDO", "SUSPENSO"]),
  motivo: z.string().trim().min(3, "Informe o motivo"),
});

export async function alterarStatusPlano(planoId: string, raw: unknown): Promise<ResultadoAcao> {
  const user = await exigirPermissao("gerenciarPlano");
  const parsed = statusSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const plano = await prisma.carePlan.findUnique({ where: { id: planoId } });
  if (!plano) return { ok: false, erro: "Plano não encontrado" };
  if (plano.status === "RENOVADO") return { ok: false, erro: "Plano renovado não pode ser alterado" };
  if (parsed.data.status === "ATIVO") {
    const outro = await prisma.carePlan.findFirst({ where: { patientId: plano.patientId, status: "ATIVO", id: { not: planoId } } });
    if (outro) return { ok: false, erro: "Já existe outro plano ativo para este paciente" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.carePlan.update({ where: { id: planoId }, data: { status: parsed.data.status, motivoStatus: parsed.data.motivo } });
    await registrarAuditoria(
      { userId: user.id, acao: "UPDATE", entidade: "CarePlan", entidadeId: planoId, motivo: parsed.data.motivo, dados: { de: plano.status, para: parsed.data.status } },
      tx,
    );
  });
  revalidatePath(`/pacientes/${plano.patientId}/plano`);
  return { ok: true, data: undefined };
}

const criterioSchema = z.object({
  indice: z.number().int().min(0),
  status: z.enum(["NAO_AVALIADO", "ATINGIDO", "PARCIAL", "NAO_ATINGIDO"]),
});

export async function avaliarCriterio(planoId: string, raw: unknown): Promise<ResultadoAcao> {
  const user = await exigirPermissao("gerenciarPlano");
  const parsed = criterioSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: "Dados inválidos" };
  const plano = await prisma.carePlan.findUnique({ where: { id: planoId } });
  if (!plano) return { ok: false, erro: "Plano não encontrado" };
  const criterios = plano.criteriosEvolucao as unknown as CriterioPlano[];
  const alvo = criterios[parsed.data.indice];
  if (!alvo) return { ok: false, erro: "Critério não encontrado" };
  const antes = alvo.status;
  criterios[parsed.data.indice] = { ...alvo, status: parsed.data.status };

  await prisma.$transaction(async (tx) => {
    await tx.carePlan.update({ where: { id: planoId }, data: { criteriosEvolucao: criterios as unknown as object } });
    await registrarAuditoria(
      { userId: user.id, acao: "UPDATE", entidade: "CarePlan", entidadeId: planoId, dados: { criterio: alvo.texto, de: antes, para: parsed.data.status } },
      tx,
    );
  });
  revalidatePath(`/pacientes/${plano.patientId}/plano`);
  return { ok: true, data: undefined };
}
