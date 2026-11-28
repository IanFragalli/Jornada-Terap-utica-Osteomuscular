"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { registrarAuditoria } from "@/lib/audit";
import { CAMPOS_RESULTADO, MOMENTOS, dataPrevistaMomento, exameDoMomento } from "@/lib/clinical/jornada-exames";
import type { ResultadoAcao } from "../../actions";

const momentoSchema = z.enum(MOMENTOS as [string, ...string[]]);

const gerarSchema = z.object({
  momento: momentoSchema,
  inicioJornada: z.coerce.date(),
  exames: z
    .array(z.object({ codigo: z.string(), justificativaClinica: z.string().trim().min(3, "Justificativa clínica obrigatória em cada exame") }))
    .min(1, "Selecione ao menos um exame"),
});

export async function gerarExamesMomento(patientId: string, raw: unknown): Promise<ResultadoAcao<{ criados: number }>> {
  const user = await exigirPermissao("solicitarExames");
  const parsed = gerarSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const { momento, inicioJornada, exames } = parsed.data;
  const m = momento as (typeof MOMENTOS)[number];

  const paciente = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { id: true, carePlans: { where: { status: "ATIVO" }, select: { id: true }, take: 1 } },
  });
  if (!paciente) return { ok: false, erro: "Paciente não encontrado" };
  const carePlanId = paciente.carePlans[0]?.id ?? null;

  const dataPrevista = m === "BASELINE" ? null : dataPrevistaMomento(inicioJornada, m);
  const dados = exames.map((e) => {
    const cat = exameDoMomento(m, e.codigo);
    if (!cat) throw new Error(`Exame ${e.codigo} não pertence ao momento ${m}`);
    return { patientId, tipo: cat.tipo, codigo: cat.codigo, nome: cat.nome, justificativaClinica: e.justificativaClinica, momento: m, dataPrevista, carePlanId };
  });

  await prisma.$transaction(async (tx) => {
    await tx.examOrder.createMany({ data: dados });
    await registrarAuditoria(
      { userId: user.id, acao: "CREATE", entidade: "ExamOrder", entidadeId: patientId, dados: { momento: m, codigos: dados.map((d) => d.codigo) } },
      tx,
    );
  });
  revalidatePath(`/pacientes/${patientId}/exames`);
  return { ok: true, data: { criados: dados.length } };
}

const atualizarSchema = z.object({
  status: z.enum(["PENDENTE", "COLETADO", "LAUDADO"]),
  dataPrevista: z.coerce.date().nullable(),
  dataResultado: z.coerce.date().nullable(),
  justificativaClinica: z.string().trim().min(3, "Justificativa clínica obrigatória"),
  valores: z.record(z.string(), z.number().finite()),
  laudo: z.string().optional(),
  motivo: z.string().optional(),
});

export async function atualizarExame(examId: string, raw: unknown): Promise<ResultadoAcao> {
  const user = await exigirPermissao("registrarResultadoExame");
  const parsed = atualizarSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const d = parsed.data;

  const exame = await prisma.examOrder.findUnique({ where: { id: examId } });
  if (!exame) return { ok: false, erro: "Exame não encontrado" };

  const permitidos = new Set((CAMPOS_RESULTADO[exame.codigo] ?? []).map((c) => c.chave));
  const invalidos = Object.keys(d.valores).filter((k) => !permitidos.has(k));
  if (invalidos.length) return { ok: false, erro: `Campos não previstos para este exame: ${invalidos.join(", ")}` };

  const temResultado = Object.keys(d.valores).length > 0 || !!d.laudo?.trim();
  if (d.status === "LAUDADO" && !temResultado) return { ok: false, erro: "Exame laudado precisa de resultado (valores ou laudo)" };
  if (d.status === "LAUDADO" && !d.dataResultado) return { ok: false, erro: "Informe a data do resultado" };
  if (exame.status === "LAUDADO" && !d.motivo?.trim()) return { ok: false, erro: "Informe o motivo para alterar um exame já laudado" };

  await prisma.$transaction(async (tx) => {
    await tx.examOrder.update({
      where: { id: examId },
      data: {
        status: d.status,
        dataPrevista: d.dataPrevista,
        dataResultado: d.dataResultado,
        justificativaClinica: d.justificativaClinica,
        resultado: temResultado ? { valores: d.valores, laudo: d.laudo?.trim() || undefined } : undefined,
      },
    });
    await registrarAuditoria(
      {
        userId: user.id,
        acao: "UPDATE",
        entidade: "ExamOrder",
        entidadeId: examId,
        motivo: d.motivo?.trim() || undefined,
        dados: { antes: { status: exame.status, resultado: exame.resultado ?? null }, depois: { status: d.status, valores: d.valores } },
      },
      tx,
    );
  });
  revalidatePath(`/pacientes/${exame.patientId}/exames`);
  return { ok: true, data: undefined };
}
