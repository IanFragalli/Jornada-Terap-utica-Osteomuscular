"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { registrarAuditoria } from "@/lib/audit";
import { criarCicloTx, encerrarPreventivoTx, fecharCicloTx, validarCiclo } from "@/lib/clinical/ciclo";
import { cronogramaPreventivo, FAIXAS_PREVENTIVO, parametrosPreventivo } from "@/lib/clinical/renovacao";
import type { ResultadoAcao } from "../../actions";

const renovarSchema = z.object({
  abordagem: z.enum(["A", "B", "C"]),
  abordagemSugerida: z.enum(["A", "B", "C"]),
  dataInicio: z.coerce.date(),
  duracaoMeses: z.number().int().min(3).max(12),
  acoesPorFase: z.array(z.array(z.string().trim().min(1))),
  criterios: z.array(z.string().trim().min(1)).min(1, "Informe ao menos um critério de evolução"),
  justificativaAbordagem: z.string().optional(),
  motivo: z.string().trim().min(3, "Informe o motivo da renovação"),
  /** Copiar as intervenções multidisciplinares ativas para o novo ciclo */
  manterIntervencoes: z.boolean().default(true),
});

/** Seção 9: renovação gera novo CarePlan vinculado ao anterior, sem perder o histórico. */
export async function renovarPlano(planoId: string, raw: unknown): Promise<ResultadoAcao<{ id: string }>> {
  const user = await exigirPermissao("gerenciarPlano");
  const parsed = renovarSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const d = parsed.data;
  const invalido = validarCiclo(d);
  if (invalido) return { ok: false, erro: invalido };
  if (d.abordagem !== d.abordagemSugerida && !d.justificativaAbordagem?.trim())
    return { ok: false, erro: `Justifique a escolha da abordagem ${d.abordagem} (sugerida para a renovação: ${d.abordagemSugerida})` };

  const atual = await prisma.carePlan.findUnique({
    where: { id: planoId },
    include: {
      patient: { include: { assessments: { orderBy: { dataAvaliacao: "desc" }, take: 1 } } },
      interventions: { where: { ativa: true } },
      planoSeguinte: { select: { id: true } },
    },
  });
  if (!atual) return { ok: false, erro: "Plano não encontrado" };
  if (atual.status !== "ATIVO") return { ok: false, erro: "Só um ciclo ativo pode ser renovado" };
  if (atual.planoSeguinte) return { ok: false, erro: "Este ciclo já foi renovado" };
  const a = atual.patient.assessments[0];
  if (!a) return { ok: false, erro: "Paciente sem triagem registrada" };
  if (d.dataInicio.getTime() < atual.dataInicio.getTime()) return { ok: false, erro: "O novo ciclo não pode começar antes do ciclo atual" };

  const novo = await prisma.$transaction(async (tx) => {
    await fecharCicloTx(tx, atual.id, "RENOVADO", d.motivo);
    const r = await criarCicloTx(tx, {
      patientId: atual.patientId,
      userId: user.id,
      dados: d,
      paciente: atual.patient,
      assessment: a,
      planoAnterior: { id: atual.id, versao: atual.versao },
    });
    // Prescrições em curso continuam no novo ciclo (aplicações e eventos seguem junto)
    const movidas = await tx.prescription.updateMany({
      where: { carePlanId: atual.id, status: { in: ["ATIVA", "AGUARDANDO_CONSENTIMENTO"] } },
      data: { carePlanId: r.plano.id },
    });
    // Intervenções ativas: copiadas (o registro do ciclo anterior fica intacto)
    if (d.manterIntervencoes && atual.interventions.length)
      await tx.intervention.createMany({
        data: atual.interventions.map(({ id: _id, carePlanId: _c, criadoEm: _cr, metasMensuraveis, ...i }) => ({ ...i, carePlanId: r.plano.id, metasMensuraveis: metasMensuraveis as object })),
      });
    await registrarAuditoria(
      {
        userId: user.id,
        acao: d.abordagem !== d.abordagemSugerida ? "OVERRIDE" : "CREATE",
        entidade: "CarePlan",
        entidadeId: r.plano.id,
        motivo: d.motivo,
        dados: {
          tipo: "RENOVACAO",
          planoAnteriorId: atual.id,
          versao: atual.versao + 1,
          abordagemAnterior: atual.tipoAbordagem,
          abordagem: d.abordagem,
          abordagemSugerida: d.abordagemSugerida,
          justificativaAbordagem: d.justificativaAbordagem ?? null,
          prescricoesMantidas: movidas.count,
          intervencoesCopiadas: d.manterIntervencoes ? atual.interventions.length : 0,
        },
      },
      tx,
    );
    return r.plano;
  });

  revalidatePath(`/pacientes/${atual.patientId}`);
  return { ok: true, data: { id: novo.id } };
}

const preventivoSchema = z.object({
  intervaloConsultaMeses: z.number().int().min(FAIXAS_PREVENTIVO.intervaloConsultaMeses[0], "Consultas: semestrais ou anuais").max(FAIXAS_PREVENTIVO.intervaloConsultaMeses[1], "Consultas: semestrais ou anuais"),
  intervaloDxaMeses: z.number().int().min(FAIXAS_PREVENTIVO.intervaloDxaMeses[0], "DXA: a cada 12 a 36 meses").max(FAIXAS_PREVENTIVO.intervaloDxaMeses[1], "DXA: a cada 12 a 36 meses"),
  dataInicio: z.coerce.date(),
  orientacoes: z.string().trim().min(10, "Descreva as orientações do plano preventivo"),
  motivo: z.string().trim().min(3, "Informe o motivo da decisão"),
});

/** Seção 9: plano preventivo contínuo, com consultas, DXA, laboratório e reavaliação funcional. */
export async function iniciarPreventivo(patientId: string, raw: unknown): Promise<ResultadoAcao<{ id: string }>> {
  const user = await exigirPermissao("gerenciarPlano");
  const parsed = preventivoSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const d = parsed.data;

  const p = await prisma.patient.findUnique({
    where: { id: patientId },
    include: { assessments: { orderBy: { dataAvaliacao: "desc" }, take: 1 }, carePlans: { where: { status: "ATIVO" }, take: 1 } },
  });
  if (!p) return { ok: false, erro: "Paciente não encontrado" };
  const a = p.assessments[0];
  if (!a) return { ok: false, erro: "Paciente sem triagem registrada" };
  if (d.intervaloDxaMeses < 24 && a.classificacaoRisco === "BAIXO")
    return { ok: false, erro: "Risco baixo: a especificação prevê DXA a cada 2 a 3 anos (24 a 36 meses)" };
  if (d.intervaloDxaMeses > 24 && a.classificacaoRisco !== "BAIXO")
    return { ok: false, erro: "A especificação prevê DXA a cada 1 a 2 anos (12 a 24 meses) fora do baixo risco" };

  const sugestao = parametrosPreventivo(a.classificacaoRisco);
  const params = { intervaloConsultaMeses: d.intervaloConsultaMeses, intervaloDxaMeses: d.intervaloDxaMeses, intervaloLabMeses: 12, intervaloFuncionalMeses: 12 };
  const itens = cronogramaPreventivo(d.dataInicio, params);
  const plano = p.carePlans[0];

  const prev = await prisma.$transaction(async (tx) => {
    if (plano) await fecharCicloTx(tx, plano.id, "CONCLUIDO", `Plano preventivo contínuo: ${d.motivo}`);
    await encerrarPreventivoTx(tx, patientId, "Substituído por novo plano preventivo");
    const prev = await tx.preventivePlan.create({
      data: {
        patientId,
        planoOrigemId: plano?.id ?? null,
        criadoPorId: user.id,
        dataInicio: d.dataInicio,
        riscoReferencia: a.classificacaoRisco,
        ...params,
        orientacoes: d.orientacoes,
        justificativa: { sugestao: sugestao.justificativa, editado: d.intervaloConsultaMeses !== sugestao.intervaloConsultaMeses || d.intervaloDxaMeses !== sugestao.intervaloDxaMeses },
      },
    });
    await tx.appointment.createMany({
      data: itens.map((i) => ({ patientId, preventivePlanId: prev.id, frente: i.frente, descricao: i.descricao, diaDoPlano: i.mes * 30, dataPrevista: i.data })),
    });
    const exames = itens.flatMap((i) =>
      i.exames.map((e) => ({ patientId, preventivePlanId: prev.id, codigo: e.codigo, nome: e.nome, tipo: e.tipo, justificativaClinica: e.justificativa, momento: "PREVENTIVO" as const, dataPrevista: i.data })),
    );
    if (exames.length) await tx.examOrder.createMany({ data: exames });
    await tx.patient.update({ where: { id: patientId }, data: { statusJornada: "PREVENTIVO" } });
    await registrarAuditoria(
      { userId: user.id, acao: "CREATE", entidade: "PreventivePlan", entidadeId: prev.id, motivo: d.motivo, dados: { planoOrigemId: plano?.id ?? null, ...params, agendamentos: itens.length, exames: exames.length } },
      tx,
    );
    return prev;
  });

  revalidatePath(`/pacientes/${patientId}`);
  return { ok: true, data: { id: prev.id } };
}

const altaSchema = z.object({ motivo: z.string().trim().min(10, "Descreva o motivo da alta (mínimo 10 caracteres)") });

export async function darAlta(patientId: string, raw: unknown): Promise<ResultadoAcao> {
  const user = await exigirPermissao("gerenciarPlano");
  const parsed = altaSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const p = await prisma.patient.findUnique({
    where: { id: patientId },
    include: { carePlans: { where: { status: "ATIVO" }, take: 1, include: { prescriptions: { where: { status: { in: ["ATIVA", "AGUARDANDO_CONSENTIMENTO"] } }, select: { principioAtivo: true } } } } },
  });
  if (!p) return { ok: false, erro: "Paciente não encontrado" };
  const plano = p.carePlans[0];
  if (plano?.prescriptions.length)
    return { ok: false, erro: `Encerre ou suspenda as prescrições em curso antes da alta: ${plano.prescriptions.map((x) => x.principioAtivo).join(", ")}` };

  await prisma.$transaction(async (tx) => {
    if (plano) await fecharCicloTx(tx, plano.id, "CONCLUIDO", `Alta: ${parsed.data.motivo}`);
    await encerrarPreventivoTx(tx, patientId, `Alta: ${parsed.data.motivo}`);
    await tx.patient.update({ where: { id: patientId }, data: { statusJornada: "ALTA" } });
    await registrarAuditoria({ userId: user.id, acao: "UPDATE", entidade: "Patient", entidadeId: patientId, motivo: parsed.data.motivo, dados: { statusJornada: "ALTA", planoId: plano?.id ?? null } }, tx);
  });
  revalidatePath(`/pacientes/${patientId}`);
  return { ok: true, data: undefined };
}
