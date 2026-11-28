/**
 * Evolução de um ciclo terapêutico a partir dos registros do banco (formato Prisma).
 * Função pura: usada pela tela de renovação e pelos relatórios em PDF.
 */
import { valoresResultado } from "@/lib/clinical/jornada-exames";
import { avaliarCriterios, montarSeries, type Criterio, type ExameEvolucao, type RetornoEvolucao, type Serie } from "@/lib/clinical/evolucao";
import type { Classe } from "@/lib/clinical/seguranca";

export interface AssessmentFuncional {
  dataAvaliacao: Date;
  preensaoKg: number | null;
  sentarLevantar5xSeg: number | null;
  tugSeg: number | null;
  velocidadeMarchaMs: number | null;
  circPanturrilhaCm: number | null;
}

export interface FollowUpRow {
  id: string;
  data: Date;
  adesaoPercent: number | null;
  quedasNoPeriodo: number | null;
  novaFratura: boolean;
  novaFraturaLocal: string | null;
  preensaoKg: number | null;
  sentarLevantar5xSeg: number | null;
  tugSeg: number | null;
  velocidadeMarchaMs: number | null;
  circPanturrilhaCm: number | null;
  eventosAdversos: unknown;
  proximoRetorno: Date | null;
}

export interface CicloRow {
  id: string;
  status: string;
  tipoAbordagem: "A" | "B" | "C";
  dataInicio: Date;
  dataFimPrevista: Date;
  planoAnteriorId: string | null;
  assessment: AssessmentFuncional | null;
  followUps: FollowUpRow[];
  prescriptions: { classe: string; eventosAdversos: { gravidade: string }[] }[];
}

export interface ExameRow {
  codigo: string;
  status: string;
  dataResultado: Date | null;
  resultado: unknown;
  carePlanId: string | null;
}

export function retornoEvolucao(f: FollowUpRow): RetornoEvolucao {
  return {
    id: f.id,
    data: f.data,
    adesaoPercent: f.adesaoPercent,
    quedasNoPeriodo: f.quedasNoPeriodo,
    novaFratura: f.novaFratura,
    novaFraturaLocal: f.novaFraturaLocal,
    valores: { preensaoKg: f.preensaoKg, sentarLevantar5xSeg: f.sentarLevantar5xSeg, tugSeg: f.tugSeg, velocidadeMarchaMs: f.velocidadeMarchaMs, circPanturrilhaCm: f.circPanturrilhaCm },
    eventosGraves: ((f.eventosAdversos as { gravidade: string }[] | null) ?? []).filter((e) => e.gravidade === "GRAVE").length,
    proximoRetorno: f.proximoRetorno,
  };
}

/**
 * Séries e critérios de um ciclo: exames do ciclo (ou laudados dentro do período)
 * + o último resultado anterior ao início de cada exame, que serve de baseline.
 * A triagem entra como baseline funcional no primeiro ciclo ou se for do próprio ciclo.
 */
export function evolucaoDoCiclo(e: { sexo: "MASCULINO" | "FEMININO"; ciclo: CicloRow; exames: ExameRow[]; hoje: Date }): { series: Serie[]; criterios: Criterio[]; retornos: RetornoEvolucao[]; fim: Date } {
  const c = e.ciclo;
  const fim = c.status === "ATIVO" ? e.hoje : new Date(Math.min(c.dataFimPrevista.getTime(), e.hoje.getTime()));
  const exames = e.exames.map((x) => ({ codigo: x.codigo, status: x.status, dataResultado: x.dataResultado, valores: valoresResultado(x.resultado), carePlanId: x.carePlanId }));
  const anteriores = new Map<string, ExameEvolucao>();
  for (const x of exames.filter((x) => x.status === "LAUDADO" && x.dataResultado && x.dataResultado < c.dataInicio && x.carePlanId !== c.id).sort((a, b) => a.dataResultado!.getTime() - b.dataResultado!.getTime()))
    anteriores.set(x.codigo, x);
  const doCiclo = exames.filter((x) => x.carePlanId === c.id || (x.dataResultado && x.dataResultado >= c.dataInicio && x.dataResultado <= fim));
  const a = c.assessment;
  const triagem =
    a && (!c.planoAnteriorId || a.dataAvaliacao >= c.dataInicio)
      ? { data: a.dataAvaliacao, valores: { preensaoKg: a.preensaoKg, sentarLevantar5xSeg: a.sentarLevantar5xSeg, tugSeg: a.tugSeg, velocidadeMarchaMs: a.velocidadeMarchaMs, circPanturrilhaCm: a.circPanturrilhaCm } }
      : null;
  const retornos = c.followUps.map(retornoEvolucao);
  const series = montarSeries({ sexo: e.sexo, triagem, retornos, exames: [...Array.from(anteriores.values()), ...doCiclo] });
  const criterios = avaliarCriterios({
    abordagem: c.tipoAbordagem,
    series,
    retornos,
    classesTerapia: Array.from(new Set(c.prescriptions.map((x) => x.classe as Classe))),
    eventosGravesPrescricoes: c.prescriptions.flatMap((x) => x.eventosAdversos).filter((x) => x.gravidade === "GRAVE").length,
  });
  return { series, criterios, retornos, fim };
}
