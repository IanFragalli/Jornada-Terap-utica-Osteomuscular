"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { registrarAuditoria } from "@/lib/audit";
import { contextoSeguranca } from "@/lib/clinical/contexto-paciente";
import {
  CHECKLIST_PRE_INFUSAO,
  alertasPaciente,
  avaliarSegurancaExames,
  contraindicacoesAVerificar,
  exigeConsentimento,
  itensPendentes,
  type Bloqueio,
  type Classe,
  type Via,
} from "@/lib/clinical/seguranca";
import type { ResultadoAcao } from "../../actions";

const viaSchema = z.enum(["INJETAVEL", "ORAL_MANIPULADO", "VENOSA", "OUTRA"]);
const classeSchema = z.enum(["ANTIRREABSORTIVA", "ANABOLICA", "SUPLEMENTO", "HORMONAL", "REGENERATIVA", "ADJUVANTE_FISICO", "OUTRA"]);

export interface PreviaSeguranca {
  bloqueios: Bloqueio[];
  alertas: string[];
  valores: { rotulo: string; valor: number; unidade: string; data: string }[];
  examesObrigatorios: string[];
  contraindicacoes: { codigo: string; texto: string }[];
  exigeConsentimento: boolean;
}

async function avaliar(patientId: string, via: Via, classe: Classe, principioAtivo: string, justificativaTfge?: string | null) {
  const ctx = await contextoSeguranca(patientId);
  if (!ctx) return null;
  const hoje = new Date();
  const exames = avaliarSegurancaExames({ via, classe, exames: ctx.exames, hoje, justificativaTfge });
  const alertas = [
    ...exames.alertas,
    ...alertasPaciente({
      fraturasFragilidade: ctx.fraturasFragilidade,
      risco: ctx.risco,
      prescricoesAtivas: [...ctx.prescricoesAtivas, ...(principioAtivo.trim() ? [{ principioAtivo, classe }] : [])],
      medicamentosEmUso: ctx.paciente.medicamentosEmUso,
      exames: ctx.exames,
      hoje,
    }),
  ];
  return { ctx, exames, alertas };
}

/** Pré-visualização das regras para a tela (o servidor reavalia ao gravar). */
export async function previaSeguranca(patientId: string, via: Via, classe: Classe, principioAtivo: string, justificativaTfge?: string): Promise<PreviaSeguranca | null> {
  await exigirPermissao("prescrever");
  const r = await avaliar(patientId, viaSchema.parse(via), classeSchema.parse(classe), principioAtivo, justificativaTfge);
  if (!r) return null;
  return {
    bloqueios: r.exames.bloqueios,
    alertas: r.alertas,
    valores: r.exames.valoresUsados.map((v) => ({ rotulo: v.rotulo, valor: v.valor, unidade: v.unidade, data: v.data.toISOString() })),
    examesObrigatorios: r.exames.examesObrigatorios,
    contraindicacoes: contraindicacoesAVerificar(via, r.ctx.paciente.sexo),
    exigeConsentimento: exigeConsentimento(via),
  };
}

const detalhesSchema = z.discriminatedUnion("via", [
  z.object({ via: z.literal("INJETAVEL"), aplicacao: z.enum(["SUBCUTANEA", "INTRAMUSCULAR"]) }),
  z.object({
    via: z.literal("ORAL_MANIPULADO"),
    formula: z.string().trim().min(2, "Informe a fórmula"),
    concentracao: z.string().trim().min(1, "Informe a concentração"),
    posologia: z.string().trim().min(2, "Informe a posologia"),
    farmacia: z.string().trim().min(2, "Informe a farmácia responsável"),
  }),
  z.object({
    via: z.literal("VENOSA"),
    tempoInfusaoMin: z.number({ message: "Informe o tempo de infusão" }).int().positive(),
    diluicao: z.string().trim().min(2, "Informe a diluição"),
    monitoramentoSinaisVitais: z.string().trim().min(2, "Informe o monitoramento de sinais vitais"),
  }),
  z.object({ via: z.literal("OUTRA") }),
]);

const prescricaoSchema = z.object({
  classe: classeSchema,
  principioAtivo: z.string().trim().min(2, "Informe o princípio ativo"),
  dose: z.string().trim().min(1, "Informe a dose"),
  periodicidade: z.string().trim().min(1, "Informe a periodicidade"),
  duracao: z.string().trim().min(1, "Informe a duração"),
  indicacao: z.string().trim().min(3, "Informe a indicação"),
  detalhes: detalhesSchema,
  contraindicacoesVerificadas: z.array(z.string()),
  examesControleVinculados: z.array(z.string()),
  justificativaTfge: z.string().optional(),
  riscosInformados: z.string().optional(),
  orientacoesPaciente: z.string().optional(),
  alertasCiente: z.boolean(),
});

export async function criarPrescricao(patientId: string, raw: unknown): Promise<ResultadoAcao<{ id: string }> & { bloqueios?: Bloqueio[] }> {
  const user = await exigirPermissao("prescrever");
  const parsed = prescricaoSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const d = parsed.data;
  const via = d.detalhes.via;

  const r = await avaliar(patientId, via, d.classe, d.principioAtivo, d.justificativaTfge);
  if (!r) return { ok: false, erro: "Paciente não encontrado" };
  const { ctx, exames, alertas } = r;
  if (!ctx.plano) return { ok: false, erro: "Paciente sem plano terapêutico ativo" };

  if (exames.bloqueios.length) return { ok: false, erro: "Prescrição bloqueada pelas regras de segurança", bloqueios: exames.bloqueios };

  const pendentes = itensPendentes(contraindicacoesAVerificar(via, ctx.paciente.sexo), d.contraindicacoesVerificadas);
  if (pendentes.length) return { ok: false, erro: `Contraindicação não verificada: ${pendentes[0].texto}` };

  if (alertas.length && !d.alertasCiente) return { ok: false, erro: "Confirme que leu os alertas clínicos antes de prescrever" };

  const exigeTermo = exigeConsentimento(via);
  if (exigeTermo && !d.riscosInformados?.trim()) return { ok: false, erro: "Descreva os riscos informados ao paciente (vão no termo de consentimento)" };

  // Exames de controle: os obrigatórios usados na verificação entram sempre; ao menos um vínculo é exigido
  const idsPaciente = new Set(ctx.exames.map((e) => e.id));
  const vinculados = Array.from(new Set([...d.examesControleVinculados.filter((id) => idsPaciente.has(id)), ...exames.valoresUsados.map((v) => v.exameId)]));
  if (!vinculados.length) return { ok: false, erro: "Vincule ao menos um exame de controle" };

  const plano = ctx.plano;
  const criada = await prisma.$transaction(async (tx) => {
    const p = await tx.prescription.create({
      data: {
        carePlanId: plano.id,
        prescritorId: user.id,
        via,
        classe: d.classe,
        principioAtivo: d.principioAtivo,
        dose: d.dose,
        periodicidade: d.periodicidade,
        duracao: d.duracao,
        indicacao: d.indicacao,
        status: exigeTermo ? "AGUARDANDO_CONSENTIMENTO" : "ATIVA",
        monitoramentoExigido: { examesObrigatorios: exames.examesObrigatorios, valores: exames.valoresUsados.map((v) => ({ ...v, data: v.data.toISOString() })) },
        contraindicacoesVerificadas: d.contraindicacoesVerificadas,
        examesControleVinculados: vinculados,
        justificativaTfge: d.justificativaTfge?.trim() || null,
        alertasAceitos: alertas,
        riscosInformados: d.riscosInformados?.trim() || null,
        orientacoesPaciente: d.orientacoesPaciente?.trim() || null,
        detalhes: d.detalhes,
      },
    });
    await registrarAuditoria(
      {
        userId: user.id,
        acao: d.justificativaTfge?.trim() ? "OVERRIDE" : "CREATE",
        entidade: "Prescription",
        entidadeId: p.id,
        motivo: d.justificativaTfge?.trim() || undefined,
        dados: { principioAtivo: d.principioAtivo, via, classe: d.classe, alertas },
      },
      tx,
    );
    return p;
  });
  revalidatePath(`/pacientes/${patientId}/prescricoes`);
  return { ok: true, data: { id: criada.id } };
}

async function prescricaoComPaciente(id: string) {
  return prisma.prescription.findUnique({ where: { id }, include: { carePlan: { select: { patientId: true } } } });
}

export async function registrarConsentimento(prescricaoId: string, dataAssinatura: string): Promise<ResultadoAcao> {
  const user = await exigirPermissao("prescrever");
  const data = z.coerce.date().safeParse(dataAssinatura);
  if (!data.success) return { ok: false, erro: "Informe a data de assinatura" };
  if (data.data > new Date()) return { ok: false, erro: "A data de assinatura não pode estar no futuro" };
  const p = await prescricaoComPaciente(prescricaoId);
  if (!p) return { ok: false, erro: "Prescrição não encontrada" };
  if (p.status !== "AGUARDANDO_CONSENTIMENTO") return { ok: false, erro: "Esta prescrição não aguarda consentimento" };
  await prisma.$transaction(async (tx) => {
    await tx.prescription.update({ where: { id: p.id }, data: { status: "ATIVA", termoConsentimentoEm: data.data, termoRegistradoPorId: user.id } });
    await registrarAuditoria({ userId: user.id, acao: "UPDATE", entidade: "Prescription", entidadeId: p.id, dados: { termoConsentimentoEm: data.data.toISOString() } }, tx);
  });
  revalidatePath(`/pacientes/${p.carePlan.patientId}/prescricoes`);
  return { ok: true, data: undefined };
}

const administracaoSchema = z.object({
  data: z.coerce.date(),
  lote: z.string().optional(),
  localAplicacao: z.string().optional(),
  checklist: z.array(z.string()).optional(),
  sinaisVitais: z.object({ pa: z.string().optional(), fc: z.string().optional(), temperatura: z.string().optional(), spo2: z.string().optional() }).optional(),
  observacoes: z.string().optional(),
});

export async function registrarAdministracao(prescricaoId: string, raw: unknown): Promise<ResultadoAcao & { bloqueios?: Bloqueio[] }> {
  const user = await exigirPermissao("prescrever");
  const parsed = administracaoSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const d = parsed.data;
  const p = await prescricaoComPaciente(prescricaoId);
  if (!p) return { ok: false, erro: "Prescrição não encontrada" };
  if (p.status === "AGUARDANDO_CONSENTIMENTO") return { ok: false, erro: "Registre o termo de consentimento assinado antes da primeira aplicação" };
  if (p.status !== "ATIVA") return { ok: false, erro: "Prescrição não está ativa" };

  if (p.via === "INJETAVEL" && (!d.lote?.trim() || !d.localAplicacao?.trim())) return { ok: false, erro: "Informe lote e local de aplicação" };
  if (p.via === "VENOSA") {
    const pend = itensPendentes(CHECKLIST_PRE_INFUSAO, d.checklist ?? []);
    if (pend.length) return { ok: false, erro: `Checklist pré-infusão incompleto: ${pend[0].texto}` };
    if (!d.sinaisVitais?.pa?.trim() || !d.sinaisVitais?.fc?.trim()) return { ok: false, erro: "Registre ao menos PA e FC pré-infusão" };
    if (!d.lote?.trim()) return { ok: false, erro: "Informe o lote" };
  }

  // Monitoramento obrigatório antes de cada ciclo: as regras rodam de novo com os exames atuais
  const ctx = await contextoSeguranca(p.carePlan.patientId);
  if (!ctx) return { ok: false, erro: "Paciente não encontrado" };
  const seg = avaliarSegurancaExames({ via: p.via, classe: p.classe, exames: ctx.exames, hoje: new Date(), justificativaTfge: p.justificativaTfge });
  if (seg.bloqueios.length) return { ok: false, erro: "Aplicação bloqueada pelas regras de segurança", bloqueios: seg.bloqueios };

  await prisma.$transaction(async (tx) => {
    const a = await tx.administration.create({
      data: {
        prescriptionId: p.id,
        data: d.data,
        registradoPorId: user.id,
        lote: d.lote?.trim() || null,
        localAplicacao: d.localAplicacao?.trim() || null,
        checklist: d.checklist ?? undefined,
        sinaisVitais: d.sinaisVitais ?? undefined,
        valoresVerificados: seg.valoresUsados.map((v) => ({ ...v, data: v.data.toISOString() })),
        observacoes: d.observacoes?.trim() || null,
      },
    });
    await registrarAuditoria({ userId: user.id, acao: "CREATE", entidade: "Administration", entidadeId: a.id, dados: { prescricao: p.id } }, tx);
  });
  revalidatePath(`/pacientes/${p.carePlan.patientId}/prescricoes`);
  return { ok: true, data: undefined };
}

const eventoSchema = z.object({
  data: z.coerce.date(),
  descricao: z.string().trim().min(3, "Descreva o evento"),
  gravidade: z.enum(["LEVE", "MODERADO", "GRAVE"]),
  conduta: z.string().trim().min(3, "Informe a conduta"),
});

export async function registrarEventoAdverso(prescricaoId: string, raw: unknown): Promise<ResultadoAcao> {
  const user = await exigirPermissao("registrarEventoAdverso");
  const parsed = eventoSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const p = await prescricaoComPaciente(prescricaoId);
  if (!p) return { ok: false, erro: "Prescrição não encontrada" };
  await prisma.$transaction(async (tx) => {
    const e = await tx.adverseEvent.create({ data: { prescriptionId: p.id, registradoPorId: user.id, ...parsed.data } });
    await registrarAuditoria({ userId: user.id, acao: "CREATE", entidade: "AdverseEvent", entidadeId: e.id, dados: { gravidade: parsed.data.gravidade } }, tx);
  });
  revalidatePath(`/pacientes/${p.carePlan.patientId}/prescricoes`);
  return { ok: true, data: undefined };
}

export async function alterarStatusPrescricao(prescricaoId: string, status: "SUSPENSA" | "ENCERRADA" | "ATIVA", motivo: string): Promise<ResultadoAcao> {
  const user = await exigirPermissao("prescrever");
  if (motivo.trim().length < 3) return { ok: false, erro: "Informe o motivo" };
  const p = await prescricaoComPaciente(prescricaoId);
  if (!p) return { ok: false, erro: "Prescrição não encontrada" };
  if (p.status === "ENCERRADA") return { ok: false, erro: "Prescrição encerrada não pode ser alterada" };
  if (status === "ATIVA" && p.status !== "SUSPENSA") return { ok: false, erro: "Só é possível reativar uma prescrição suspensa" };
  if (status === "ATIVA" && exigeConsentimento(p.via) && !p.termoConsentimentoEm) return { ok: false, erro: "Registre o termo de consentimento antes" };
  await prisma.$transaction(async (tx) => {
    await tx.prescription.update({ where: { id: p.id }, data: { status, motivoStatus: motivo.trim() } });
    await registrarAuditoria({ userId: user.id, acao: "UPDATE", entidade: "Prescription", entidadeId: p.id, motivo: motivo.trim(), dados: { de: p.status, para: status } }, tx);
  });
  revalidatePath(`/pacientes/${p.carePlan.patientId}/prescricoes`);
  return { ok: true, data: undefined };
}
