/**
 * Criação de um ciclo terapêutico (CarePlan) dentro de uma transação.
 * Usado pela criação do primeiro plano e pela renovação (seção 9).
 * Módulo só de servidor (não é server action: não fica exposto ao cliente).
 */
import type { Abordagem as AbordagemDb, Prisma } from "@prisma/client";
import { PROTOCOLOS, dataFimPlano, distribuirFases, type CriterioPlano, type FasePlano } from "@/lib/clinical/abordagens";
import { dataPrevistaMomento, momentosParaDuracao, sugerirExamesMomento } from "@/lib/clinical/jornada-exames";
import { gerarAgenda } from "@/lib/clinical/multidisciplinar";
import type { ResultadoTriagem } from "@/lib/triage/engine";
import type { TriagemInput } from "@/lib/triage/schema";

type Tx = Prisma.TransactionClient;

export interface DadosCiclo {
  abordagem: AbordagemDb;
  dataInicio: Date;
  duracaoMeses: number;
  acoesPorFase: string[][];
  criterios: string[];
  justificativaAbordagem?: string;
}

export function validarCiclo(d: DadosCiclo): string | null {
  const p = PROTOCOLOS[d.abordagem];
  if (d.duracaoMeses < p.duracaoMin || d.duracaoMeses > p.duracaoMax) return `Abordagem ${d.abordagem}: duração deve ser de ${p.duracaoMin} a ${p.duracaoMax} meses`;
  if (d.acoesPorFase.length !== distribuirFases(d.abordagem, d.duracaoMeses).length) return "Fases não correspondem à abordagem";
  return null;
}

export async function criarCicloTx(
  tx: Tx,
  e: {
    patientId: string;
    userId: string;
    dados: DadosCiclo;
    paciente: { sexo: "MASCULINO" | "FEMININO"; imc: number | null };
    assessment: { id: string; criteriosTriagem: unknown; justificativaMotor: unknown };
    /** Renovação: plano anterior e versão */
    planoAnterior?: { id: string; versao: number };
  },
) {
  const d = e.dados;
  const fases: FasePlano[] = distribuirFases(d.abordagem, d.duracaoMeses).map((f, i) => ({ ...f, acoes: d.acoesPorFase[i] }));
  const criterios: CriterioPlano[] = d.criterios.map((texto) => ({ texto, status: "NAO_AVALIADO" }));
  const ctx = {
    sexo: e.paciente.sexo,
    imc: e.paciente.imc ?? 0,
    doencasOsseas: (e.assessment.criteriosTriagem as TriagemInput)?.anamnese?.doencasOsseas ?? [],
    resultado: e.assessment.justificativaMotor as ResultadoTriagem,
  };

  // Na renovação, o controle final do ciclo anterior é o novo baseline: não gera BASELINE.
  const momentos = momentosParaDuracao(d.duracaoMeses).filter((m) => !(e.planoAnterior && m === "BASELINE"));
  const avulsos = await tx.examOrder.findMany({ where: { patientId: e.patientId, carePlanId: null, preventivePlanId: null }, select: { momento: true } });
  const existentes = new Set(avulsos.map((x) => x.momento));
  const novos = momentos
    .filter((m) => !existentes.has(m))
    .flatMap((m) =>
      sugerirExamesMomento(m, ctx)
        .filter((x) => x.preSelecionado)
        .map((x) => ({
          patientId: e.patientId,
          tipo: x.tipo,
          codigo: x.codigo,
          nome: x.nome,
          justificativaClinica: x.justificativaPadrao,
          momento: m,
          dataPrevista: m === "BASELINE" ? null : dataPrevistaMomento(d.dataInicio, m),
        })),
    );
  const vinculados = momentos.filter((m) => existentes.has(m));

  const plano = await tx.carePlan.create({
    data: {
      patientId: e.patientId,
      assessmentId: e.assessment.id,
      criadoPorId: e.userId,
      tipoAbordagem: d.abordagem,
      dataInicio: d.dataInicio,
      duracaoMeses: d.duracaoMeses,
      dataFimPrevista: dataFimPlano(d.dataInicio, d.duracaoMeses),
      objetivosPorFase: fases as unknown as object,
      criteriosEvolucao: criterios as unknown as object,
      justificativaAbordagem: d.justificativaAbordagem?.trim() || null,
      versao: e.planoAnterior ? e.planoAnterior.versao + 1 : 1,
      planoAnteriorId: e.planoAnterior?.id ?? null,
    },
  });
  if (novos.length) await tx.examOrder.createMany({ data: novos.map((n) => ({ ...n, carePlanId: plano.id })) });
  for (const m of vinculados) {
    await tx.examOrder.updateMany({
      where: { patientId: e.patientId, carePlanId: null, preventivePlanId: null, momento: m },
      data: { carePlanId: plano.id, ...(m === "BASELINE" ? {} : { dataPrevista: dataPrevistaMomento(d.dataInicio, m) }) },
    });
  }
  await tx.appointment.createMany({ data: gerarAgenda(d.dataInicio, d.duracaoMeses).map((i) => ({ ...i, carePlanId: plano.id, patientId: e.patientId })) });
  await tx.patient.update({ where: { id: e.patientId }, data: { statusJornada: "ATIVO" } });
  // Um novo ciclo encerra o plano preventivo em curso
  await encerrarPreventivoTx(tx, e.patientId, "Novo ciclo terapêutico iniciado");
  return { plano, examesGerados: novos.length, momentosVinculados: vinculados };
}

/** Encerra o plano preventivo ativo e cancela a agenda futura dele. */
export async function encerrarPreventivoTx(tx: Tx, patientId: string, motivo: string) {
  const ativos = await tx.preventivePlan.findMany({ where: { patientId, ativo: true }, select: { id: true } });
  for (const p of ativos) {
    await tx.preventivePlan.update({ where: { id: p.id }, data: { ativo: false, motivoEncerramento: motivo } });
    await tx.appointment.updateMany({ where: { preventivePlanId: p.id, status: "AGENDADO" }, data: { status: "CANCELADO", observacoes: motivo } });
  }
  return ativos.length;
}

/** Fecha um ciclo: status final, motivo e cancelamento da agenda ainda não realizada. */
export async function fecharCicloTx(tx: Tx, planoId: string, status: "RENOVADO" | "CONCLUIDO", motivo: string) {
  await tx.carePlan.update({ where: { id: planoId }, data: { status, motivoStatus: motivo } });
  await tx.appointment.updateMany({
    where: { carePlanId: planoId, status: "AGENDADO" },
    data: { status: "CANCELADO", observacoes: status === "RENOVADO" ? "Ciclo renovado" : `Ciclo concluído: ${motivo}` },
  });
}
