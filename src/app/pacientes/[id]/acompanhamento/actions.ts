"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { registrarAuditoria } from "@/lib/audit";
import { ADESAO_MINIMA } from "@/lib/clinical/evolucao";
import type { ResultadoAcao } from "../../actions";

const num = (min: number, max: number, rotulo: string) =>
  z.number({ message: `${rotulo}: informe um número` }).finite().min(min, `${rotulo}: valor mínimo ${min}`).max(max, `${rotulo}: valor máximo ${max}`).nullable().optional();

const eventoSchema = z.object({
  descricao: z.string().trim().min(3, "Descreva o evento adverso"),
  gravidade: z.enum(["LEVE", "MODERADO", "GRAVE"]),
  conduta: z.string().trim().min(3, "Informe a conduta do evento adverso"),
});

const retornoSchema = z
  .object({
    data: z.string().min(10, "Informe a data do retorno"),
    adesaoPercent: z.number({ message: "Informe a adesão (%)" }).int("Adesão em número inteiro").min(0).max(100, "Adesão de 0 a 100%"),
    quedasNoPeriodo: z.number({ message: "Informe o número de quedas (0 se nenhuma)" }).int().min(0),
    novaFratura: z.boolean(),
    novaFraturaLocal: z.string().trim().optional(),
    novaFraturaMecanismo: z.enum(["FRAGILIDADE", "TRAUMA_ALTA_ENERGIA"]).optional(),
    pesoKg: num(20, 300, "Peso"),
    preensaoKg: num(0, 100, "Preensão"),
    sentarLevantar5xSeg: num(0, 120, "Sentar-levantar"),
    tugSeg: num(0, 120, "TUG"),
    velocidadeMarchaMs: num(0, 3, "Velocidade de marcha"),
    circPanturrilhaCm: num(10, 80, "Panturrilha"),
    eventos: z.array(eventoSchema),
    examesMomento: z.array(z.string()),
    evolucaoClinica: z.string().trim().min(3, "Descreva a evolução clínica"),
    ajusteConduta: z.string().trim().optional(),
    proximoRetorno: z.string().optional(),
  })
  .refine((r) => !r.novaFratura || !!r.novaFraturaLocal, { message: "Informe o local da nova fratura", path: ["novaFraturaLocal"] })
  .refine((r) => !r.proximoRetorno || r.proximoRetorno > r.data, { message: "O próximo retorno deve ser depois da data deste retorno", path: ["proximoRetorno"] });

export type RetornoInput = z.input<typeof retornoSchema>;

export async function registrarRetorno(patientId: string, raw: unknown): Promise<ResultadoAcao<{ alertas: string[]; id: string }>> {
  const user = await exigirPermissao("registrarAcompanhamento");
  const parsed = retornoSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0].message };
  const d = parsed.data;

  const plano = await prisma.carePlan.findFirst({ where: { patientId, status: "ATIVO" }, select: { id: true, dataInicio: true } });
  if (!plano) return { ok: false, erro: "O paciente não tem plano terapêutico ativo" };

  const data = new Date(`${d.data}T12:00:00Z`);
  if (data.getTime() > Date.now() + 864e5) return { ok: false, erro: "A data do retorno não pode estar no futuro" };
  if (data.getTime() < plano.dataInicio.getTime() - 864e5) return { ok: false, erro: "A data do retorno é anterior ao início do plano" };

  const exames = d.examesMomento.length ? await prisma.examOrder.findMany({ where: { id: { in: d.examesMomento }, patientId }, select: { id: true } }) : [];

  const alertas: string[] = [];
  if (d.adesaoPercent < ADESAO_MINIMA) alertas.push(`Adesão abaixo de ${ADESAO_MINIMA}%`);
  if (d.novaFratura) alertas.push("Nova fratura: reavaliar classificação de risco e abordagem");
  if (d.eventos.some((e) => e.gravidade === "GRAVE")) alertas.push("Evento adverso grave registrado");

  const criado = await prisma.$transaction(async (tx) => {
    const f = await tx.followUp.create({
      data: {
        carePlanId: plano.id,
        data,
        registradoPorId: user.id,
        adesaoPercent: d.adesaoPercent,
        quedasNoPeriodo: d.quedasNoPeriodo,
        novaFratura: d.novaFratura,
        novaFraturaLocal: d.novaFratura ? d.novaFraturaLocal : null,
        pesoKg: d.pesoKg ?? null,
        preensaoKg: d.preensaoKg ?? null,
        sentarLevantar5xSeg: d.sentarLevantar5xSeg ?? null,
        tugSeg: d.tugSeg ?? null,
        velocidadeMarchaMs: d.velocidadeMarchaMs ?? null,
        circPanturrilhaCm: d.circPanturrilhaCm ?? null,
        eventosAdversos: d.eventos.length ? d.eventos : undefined,
        examesMomento: exames.map((e) => e.id),
        evolucaoClinica: d.evolucaoClinica,
        ajusteConduta: d.ajusteConduta || null,
        proximoRetorno: d.proximoRetorno ? new Date(`${d.proximoRetorno}T12:00:00Z`) : null,
      },
    });
    // Nova fratura entra no histórico do paciente (alimenta triagem e alertas da seção 11)
    if (d.novaFratura)
      await tx.previousFracture.create({ data: { patientId, local: d.novaFraturaLocal!, data, mecanismo: d.novaFraturaMecanismo ?? "FRAGILIDADE" } });
    await registrarAuditoria({ userId: user.id, acao: "CREATE", entidade: "FollowUp", entidadeId: f.id, dados: { patientId, adesao: d.adesaoPercent, novaFratura: d.novaFratura, alertas } }, tx);
    return f;
  });

  revalidatePath(`/pacientes/${patientId}/acompanhamento`);
  revalidatePath(`/pacientes/${patientId}`);
  return { ok: true, data: { alertas, id: criado.id } };
}
