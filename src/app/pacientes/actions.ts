"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { registrarAuditoria } from "@/lib/audit";
import { pacienteSchema, triagemSchema, decisaoSchema } from "@/lib/triage/schema";
import { avaliarTriagem, calcularImc, somarSarcF } from "@/lib/triage/engine";
import { exameBaselinePorCodigo } from "@/lib/clinical/exames";

export type ResultadoAcao<T = undefined> = { ok: true; data: T } | { ok: false; erro: string; campos?: Record<string, string[]> };

export async function criarPaciente(raw: unknown): Promise<ResultadoAcao<{ id: string }>> {
  const user = await exigirPermissao("cadastrarPaciente");
  const parsed = pacienteSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: "Verifique os campos destacados", campos: parsed.error.flatten().fieldErrors };
  const { fraturas, consentimentoLgpd, ...p } = parsed.data;

  const paciente = await prisma.$transaction(async (tx) => {
    const criado = await tx.patient.create({
      data: {
        ...p,
        imc: calcularImc(p.pesoKg, p.alturaCm),
        idadeMenopausa: p.menopausa ? p.idadeMenopausa : null,
        corticoideDoseMgDia: p.corticoideUso ? p.corticoideDoseMgDia : null,
        corticoideMeses: p.corticoideUso ? p.corticoideMeses : null,
        consentimentoLgpd,
        consentimentoLgpdEm: new Date(),
        fraturas: { create: fraturas },
      },
    });
    await registrarAuditoria({ userId: user.id, acao: "CREATE", entidade: "Patient", entidadeId: criado.id }, tx);
    return criado;
  });

  revalidatePath("/pacientes");
  return { ok: true, data: { id: paciente.id } };
}

export async function registrarTriagem(patientId: string, rawTriagem: unknown, rawDecisao: unknown): Promise<ResultadoAcao<{ id: string }>> {
  const user = await exigirPermissao("registrarTriagem");
  const t = triagemSchema.safeParse(rawTriagem);
  if (!t.success) return { ok: false, erro: "Dados da triagem inválidos", campos: t.error.flatten().fieldErrors as Record<string, string[]> };
  const d = decisaoSchema.safeParse(rawDecisao);
  if (!d.success) return { ok: false, erro: d.error.issues[0]?.message ?? "Decisão inválida" };

  const paciente = await prisma.patient.findUnique({ where: { id: patientId }, include: { fraturas: true } });
  if (!paciente) return { ok: false, erro: "Paciente não encontrado" };

  // O motor roda de novo no servidor: a sugestão gravada não depende do navegador.
  const resultado = avaliarTriagem(paciente, t.data);
  const decisao = d.data;

  const divergeRisco = decisao.classificacaoRisco !== resultado.risco.nivel;
  const divergeAbordagem = decisao.abordagemDefinida !== resultado.abordagem.sugerida;
  if ((divergeRisco || divergeAbordagem) && !decisao.justificativaDecisao?.trim())
    return { ok: false, erro: "Justifique a decisão quando ela diverge da sugestão do sistema" };

  const exames = decisao.exames.map((e) => {
    const cat = exameBaselinePorCodigo(e.codigo);
    if (!cat) throw new Error(`Exame desconhecido: ${e.codigo}`);
    return { ...cat, justificativaClinica: e.justificativaClinica.trim() };
  });

  const { funcional: f, fisico: fis } = t.data;
  const assessment = await prisma.$transaction(async (tx) => {
    const a = await tx.assessment.create({
      data: {
        patientId,
        avaliadorId: user.id,
        dataAvaliacao: t.data.dataAvaliacao,
        fraxMaiorSemDmo: f.fraxMaiorSemDmo,
        fraxQuadrilSemDmo: f.fraxQuadrilSemDmo,
        fraxMaiorComDmo: f.fraxMaiorComDmo,
        fraxQuadrilComDmo: f.fraxQuadrilComDmo,
        fraxLimiarMaior: f.fraxLimiarMaior,
        fraxLimiarQuadril: f.fraxLimiarQuadril,
        tScoreMinimo: f.tScoreMinimo,
        criteriosTriagem: t.data as object,
        sarcF: somarSarcF(f.sarcF),
        preensaoKg: fis.preensaoKg,
        sentarLevantar5xSeg: fis.sentarLevantar5xSeg,
        tugSeg: fis.tugSeg,
        velocidadeMarchaMs: fis.velocidadeMarchaMs,
        circPanturrilhaCm: fis.circPanturrilhaCm,
        apoioUnipodalSeg: fis.apoioUnipodalSeg,
        riscoSugerido: resultado.risco.nivel,
        abordagemSugerida: resultado.abordagem.sugerida,
        justificativaMotor: JSON.parse(JSON.stringify(resultado)),
        classificacaoRisco: decisao.classificacaoRisco,
        abordagemDefinida: decisao.abordagemDefinida,
        justificativaDecisao: decisao.justificativaDecisao?.trim() || null,
        examOrders: {
          create: exames.map((e) => ({
            patientId,
            tipo: e.tipo,
            codigo: e.codigo,
            nome: e.nome,
            justificativaClinica: e.justificativaClinica,
            momento: "BASELINE" as const,
          })),
        },
      },
    });
    await tx.patient.update({ where: { id: patientId }, data: { quedasUltimos12m: f.quedasUltimos12m } });
    await registrarAuditoria({ userId: user.id, acao: "CREATE", entidade: "Assessment", entidadeId: a.id }, tx);
    if (divergeRisco || divergeAbordagem)
      await registrarAuditoria(
        {
          userId: user.id,
          acao: "OVERRIDE",
          entidade: "Assessment",
          entidadeId: a.id,
          motivo: decisao.justificativaDecisao,
          dados: {
            sugerido: { risco: resultado.risco.nivel, abordagem: resultado.abordagem.sugerida },
            definido: { risco: decisao.classificacaoRisco, abordagem: decisao.abordagemDefinida },
          },
        },
        tx,
      );
    return a;
  });

  revalidatePath(`/pacientes/${patientId}`);
  return { ok: true, data: { id: assessment.id } };
}
