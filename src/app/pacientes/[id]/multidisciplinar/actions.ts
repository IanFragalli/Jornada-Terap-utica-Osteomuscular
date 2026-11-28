"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirSessao } from "@/lib/auth/session";
import { podeAtuarNaFrente } from "@/lib/auth/roles";
import { registrarAuditoria } from "@/lib/audit";
import { alertaProteina, gerarAgenda, type Meta } from "@/lib/clinical/multidisciplinar";
import type { ResultadoTriagem } from "@/lib/triage/engine";
import type { ResultadoAcao } from "../../actions";

const frenteSchema = z.enum(["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO"]);

const metaSchema = z
  .object({
    indicador: z.string().trim().min(1, "Informe o indicador da meta"),
    unidade: z.string().trim().min(1, "Informe a unidade da meta"),
    operador: z.enum(["MAIOR_IGUAL", "MENOR_IGUAL", "ENTRE", "IGUAL"]),
    valorAlvo: z.number({ message: "Toda meta precisa de valor-alvo numérico" }).finite(),
    valorAlvoMax: z.number().finite().nullable().optional(),
  })
  .refine((m) => m.operador !== "ENTRE" || (m.valorAlvoMax != null && m.valorAlvoMax >= m.valorAlvo), {
    message: "Na meta \"entre\", o valor máximo deve ser maior ou igual ao mínimo",
  });

const intervencaoSchema = z.object({
  codigoModelo: z.string().optional(),
  frente: frenteSchema,
  categoria: z.enum(["NUTRICAO", "FISIOTERAPIA", "EXERCICIO", "FARMACOLOGIA", "SUPLEMENTACAO"]),
  responsavelId: z.string().nullable().optional(),
  descricao: z.string().trim().min(3, "Informe a descrição"),
  frequencia: z.string().trim().min(1, "Informe a frequência"),
  duracao: z.string().trim().min(1, "Informe a duração"),
  criterioProgressao: z.string().trim().min(3, "Informe o critério de progressão"),
  metas: z.array(metaSchema).min(1, "Informe ao menos uma meta mensurável"),
});

async function planoDoPaciente(planoId: string) {
  return prisma.carePlan.findUnique({ where: { id: planoId }, include: { assessment: { select: { justificativaMotor: true } } } });
}

export async function adicionarIntervencao(planoId: string, raw: unknown): Promise<ResultadoAcao<{ id: string }>> {
  const user = await exigirSessao();
  const parsed = intervencaoSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const d = parsed.data;
  if (!podeAtuarNaFrente(user.role, d.frente)) return { ok: false, erro: "Você só pode registrar intervenções da sua frente" };

  const plano = await planoDoPaciente(planoId);
  if (!plano) return { ok: false, erro: "Plano não encontrado" };
  if (plano.status !== "ATIVO") return { ok: false, erro: "Só é possível adicionar intervenções a um plano ativo" };

  if (d.responsavelId) {
    const resp = await prisma.user.findUnique({ where: { id: d.responsavelId } });
    if (!resp || !resp.ativo || resp.role !== d.frente) return { ok: false, erro: "O responsável precisa ser um profissional ativo desta frente" };
  }

  const metas: Meta[] = d.metas.map((m) => ({ ...m, valorAlvoMax: m.valorAlvoMax ?? null, medicoes: [] }));
  const criada = await prisma.$transaction(async (tx) => {
    const i = await tx.intervention.create({
      data: {
        carePlanId: planoId,
        frente: d.frente as Role,
        categoria: d.categoria,
        codigoModelo: d.codigoModelo,
        responsavelId: d.responsavelId || null,
        descricao: d.descricao,
        frequencia: d.frequencia,
        duracao: d.duracao,
        criterioProgressao: d.criterioProgressao,
        metasMensuraveis: metas as unknown as object,
      },
    });
    await registrarAuditoria({ userId: user.id, acao: "CREATE", entidade: "Intervention", entidadeId: i.id, dados: { frente: d.frente, descricao: d.descricao } }, tx);
    return i;
  });
  revalidatePath(`/pacientes/${plano.patientId}/multidisciplinar`);
  return { ok: true, data: { id: criada.id } };
}

const medicaoSchema = z.object({
  metaIndice: z.number().int().min(0),
  valor: z.number({ message: "Informe um valor numérico" }).finite(),
  data: z.coerce.date(),
});

export async function registrarMedicao(intervencaoId: string, raw: unknown): Promise<ResultadoAcao<{ alerta: string | null }>> {
  const user = await exigirSessao();
  const parsed = medicaoSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const i = await prisma.intervention.findUnique({ where: { id: intervencaoId }, include: { carePlan: { include: { assessment: { select: { justificativaMotor: true } } } } } });
  if (!i) return { ok: false, erro: "Intervenção não encontrada" };
  if (!podeAtuarNaFrente(user.role, i.frente)) return { ok: false, erro: "Você só pode registrar medições da sua frente" };
  if (!i.ativa) return { ok: false, erro: "Intervenção encerrada" };

  const metas = i.metasMensuraveis as unknown as Meta[];
  const meta = metas[parsed.data.metaIndice];
  if (!meta) return { ok: false, erro: "Meta não encontrada" };
  meta.medicoes = [...meta.medicoes, { data: parsed.data.data.toISOString(), valor: parsed.data.valor, porId: user.id }];

  const motor = i.carePlan.assessment?.justificativaMotor as unknown as ResultadoTriagem | undefined;
  const sarcopenia = !!motor && ["PROVAVEL", "CONFIRMADA", "GRAVE"].includes(motor.sarcopenia.status);
  const alerta = alertaProteina(meta, parsed.data.valor, sarcopenia);

  await prisma.$transaction(async (tx) => {
    await tx.intervention.update({ where: { id: i.id }, data: { metasMensuraveis: metas as unknown as object } });
    await registrarAuditoria(
      { userId: user.id, acao: "UPDATE", entidade: "Intervention", entidadeId: i.id, dados: { meta: meta.indicador, valor: parsed.data.valor, alerta } },
      tx,
    );
  });
  revalidatePath(`/pacientes/${i.carePlan.patientId}/multidisciplinar`);
  return { ok: true, data: { alerta } };
}

export async function encerrarIntervencao(intervencaoId: string, motivo: string): Promise<ResultadoAcao> {
  const user = await exigirSessao();
  if (motivo.trim().length < 3) return { ok: false, erro: "Informe o motivo" };
  const i = await prisma.intervention.findUnique({ where: { id: intervencaoId }, include: { carePlan: true } });
  if (!i) return { ok: false, erro: "Intervenção não encontrada" };
  if (!podeAtuarNaFrente(user.role, i.frente)) return { ok: false, erro: "Sem permissão" };
  await prisma.$transaction(async (tx) => {
    await tx.intervention.update({ where: { id: i.id }, data: { ativa: false, motivoEncerramento: motivo.trim() } });
    await registrarAuditoria({ userId: user.id, acao: "UPDATE", entidade: "Intervention", entidadeId: i.id, motivo: motivo.trim(), dados: { encerrada: true } }, tx);
  });
  revalidatePath(`/pacientes/${i.carePlan.patientId}/multidisciplinar`);
  return { ok: true, data: undefined };
}

/** Para planos criados antes da agenda existir. */
export async function gerarAgendaDoPlano(planoId: string): Promise<ResultadoAcao<{ criados: number }>> {
  const user = await exigirSessao();
  if (user.role !== "MEDICO") return { ok: false, erro: "Somente o médico gera a agenda" };
  const plano = await prisma.carePlan.findUnique({ where: { id: planoId }, include: { _count: { select: { appointments: true } } } });
  if (!plano) return { ok: false, erro: "Plano não encontrado" };
  if (plano._count.appointments > 0) return { ok: false, erro: "A agenda deste plano já existe" };
  const itens = gerarAgenda(plano.dataInicio, plano.duracaoMeses);
  await prisma.$transaction(async (tx) => {
    await tx.appointment.createMany({ data: itens.map((i) => ({ ...i, carePlanId: plano.id, patientId: plano.patientId })) });
    await registrarAuditoria({ userId: user.id, acao: "CREATE", entidade: "Appointment", entidadeId: plano.id, dados: { itens: itens.length } }, tx);
  });
  revalidatePath(`/pacientes/${plano.patientId}/multidisciplinar`);
  return { ok: true, data: { criados: itens.length } };
}

const agendaSchema = z.object({
  status: z.enum(["AGENDADO", "REALIZADO", "FALTOU", "CANCELADO"]),
  dataPrevista: z.coerce.date(),
  responsavelId: z.string().nullable().optional(),
  observacoes: z.string().optional(),
});

export async function atualizarAgenda(appointmentId: string, raw: unknown): Promise<ResultadoAcao> {
  const user = await exigirSessao();
  const parsed = agendaSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const a = await prisma.appointment.findUnique({ where: { id: appointmentId } });
  if (!a) return { ok: false, erro: "Agendamento não encontrado" };
  if (!podeAtuarNaFrente(user.role, a.frente)) return { ok: false, erro: "Você só pode alterar a agenda da sua frente" };
  if (parsed.data.responsavelId) {
    const resp = await prisma.user.findUnique({ where: { id: parsed.data.responsavelId } });
    if (!resp || resp.role !== a.frente) return { ok: false, erro: "O responsável precisa ser desta frente" };
  }
  await prisma.$transaction(async (tx) => {
    await tx.appointment.update({
      where: { id: a.id },
      data: {
        status: parsed.data.status,
        dataPrevista: parsed.data.dataPrevista,
        responsavelId: parsed.data.responsavelId ?? a.responsavelId,
        observacoes: parsed.data.observacoes?.trim() || null,
        realizadoEm: parsed.data.status === "REALIZADO" ? (a.realizadoEm ?? new Date()) : null,
      },
    });
    await registrarAuditoria({ userId: user.id, acao: "UPDATE", entidade: "Appointment", entidadeId: a.id, dados: { de: a.status, para: parsed.data.status } }, tx);
  });
  revalidatePath(`/pacientes/${a.patientId}/multidisciplinar`);
  revalidatePath("/agenda");
  return { ok: true, data: undefined };
}
