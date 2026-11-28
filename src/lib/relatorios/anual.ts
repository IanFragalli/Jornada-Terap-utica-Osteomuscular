/**
 * Relatório anual consolidado por paciente (seção 9).
 * Consolida tudo o que aconteceu no ano civil: ciclos, triagens, indicadores
 * (primeiro e último valor do ano), adesão, quedas, fraturas, eventos adversos,
 * prescrições, exames, consultas e plano preventivo. Função pura.
 */
import { valoresResultado } from "@/lib/clinical/jornada-exames";
import { ROTULO_ABORDAGEM, ROTULO_RISCO, calcularIdade } from "@/lib/triage/engine";
import { compararValores, montarSeries, ADESAO_MINIMA, type Serie } from "@/lib/clinical/evolucao";
import { evolucaoDoCiclo, retornoEvolucao } from "@/lib/clinical/ciclo-evolucao";
import { ROTULO_CLASSE, ROTULO_VIA, type Classe, type Via } from "@/lib/clinical/seguranca";
import { ROTULO_STATUS_JORNADA, statusEfetivo } from "@/lib/clinical/renovacao";
import { RODAPE_CONFIDENCIAL, aviso, campos, lista, paragrafo, secao, tabela, type Bloco, type Documento } from "./documento";
import type { PacienteCompleto } from "./carregar";
import { ROTULO_STATUS_PLANO } from "./plano";
import { dataBr, num } from "./texto";

export interface PeriodoAnual {
  ano: number;
  inicio: Date;
  /** Último instante considerado: 31/12 ou hoje, se o ano estiver em curso. */
  fim: Date;
  parcial: boolean;
}

export function periodoAnual(ano: number, hoje: Date): PeriodoAnual {
  const inicio = new Date(Date.UTC(ano, 0, 1));
  const fimAno = new Date(Date.UTC(ano, 11, 31, 23, 59, 59));
  const parcial = hoje < fimAno;
  return { ano, inicio, fim: parcial ? hoje : fimAno, parcial };
}

const dentro = (d: Date | null | undefined, per: PeriodoAnual) => !!d && d >= per.inicio && d <= per.fim;
const sobrepoe = (ini: Date, fim: Date, per: PeriodoAnual) => ini <= per.fim && fim >= per.inicio;

/** Anos com algum registro clínico do paciente (para o seletor). */
export function anosDisponiveis(p: PacienteCompleto, hoje: Date): number[] {
  const datas = [
    ...p.assessments.map((a) => a.dataAvaliacao),
    ...p.carePlans.flatMap((c) => [c.dataInicio, new Date(Math.min(c.dataFimPrevista.getTime(), hoje.getTime())), ...c.followUps.map((f) => f.data)]),
    ...p.examOrders.flatMap((e) => (e.dataResultado ? [e.dataResultado] : [])),
    ...p.planosPreventivos.map((x) => x.dataInicio),
  ].filter((d) => d <= hoje);
  const anos = new Set(datas.map((d) => d.getUTCFullYear()));
  anos.add(hoje.getUTCFullYear());
  return Array.from(anos).sort((a, b) => b - a);
}

/** Primeiro e último valor de cada indicador dentro do período. */
export function indicadoresDoPeriodo(series: Serie[], per: PeriodoAnual) {
  const ini = per.inicio.toISOString().slice(0, 10);
  const fim = per.fim.toISOString().slice(0, 10);
  return series
    .map((s) => {
      const pts = s.pontos.filter((x) => x.data.slice(0, 10) >= ini && x.data.slice(0, 10) <= fim);
      if (!pts.length) return null;
      const primeiro = pts[0];
      const ultimo = pts.length > 1 ? pts[pts.length - 1] : null;
      return { serie: s, primeiro, ultimo, medidas: pts.length, ...(ultimo ? compararValores(s.indicador, primeiro.valor, ultimo.valor) : { variacao: null, variacaoPct: null, tendencia: "SEM_DADOS" as const }) };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
}

export interface ResumoAnual {
  periodo: PeriodoAnual;
  ciclos: PacienteCompleto["carePlans"];
  triagens: PacienteCompleto["assessments"];
  retornos: number;
  adesaoMedia: number | null;
  adesaoUltima: number | null;
  quedas: number;
  fraturas: { data: Date; local: string; origem: string }[];
  eventos: { data: Date; tratamento: string; gravidade: string; descricao: string; conduta: string }[];
  administracoes: number;
  examesLaudados: number;
  examesPendentesVencidos: number;
  consultas: { realizadas: number; faltas: number; canceladas: number; agendadas: number };
  indicadores: ReturnType<typeof indicadoresDoPeriodo>;
}

export function resumoAnual(p: PacienteCompleto, ano: number, hoje: Date): ResumoAnual {
  const per = periodoAnual(ano, hoje);
  const ciclos = p.carePlans.filter((c) => sobrepoe(c.dataInicio, c.status === "ATIVO" ? hoje : c.dataFimPrevista, per));
  const triagens = p.assessments.filter((a) => dentro(a.dataAvaliacao, per));
  const followUps = p.carePlans.flatMap((c) => c.followUps).filter((f) => dentro(f.data, per)).sort((a, b) => a.data.getTime() - b.data.getTime());
  const adesoes = followUps.map((f) => f.adesaoPercent).filter((x): x is number => x != null);

  // Fraturas: registro de fraturas do paciente (inclui as lançadas a partir dos retornos)
  const fraturas = p.fraturas.filter((f) => dentro(f.data, per)).map((f) => ({ data: f.data, local: f.local, origem: f.mecanismo === "FRAGILIDADE" ? "Fragilidade" : f.mecanismo === "TRAUMA_ALTA_ENERGIA" ? "Alta energia" : "Mecanismo desconhecido" }));
  for (const f of followUps.filter((x) => x.novaFratura))
    if (!fraturas.some((x) => Math.abs(x.data.getTime() - f.data.getTime()) < 864e5 * 31 && (!f.novaFraturaLocal || x.local === f.novaFraturaLocal)))
      fraturas.push({ data: f.data, local: f.novaFraturaLocal ?? "Local não informado", origem: "Informada no retorno" });

  const prescricoes = p.carePlans.flatMap((c) => c.prescriptions);
  const eventos = [
    ...prescricoes.flatMap((x) => x.eventosAdversos.filter((e) => dentro(e.data, per)).map((e) => ({ data: e.data, tratamento: x.principioAtivo, gravidade: e.gravidade, descricao: e.descricao, conduta: e.conduta }))),
    ...followUps.flatMap((f) => ((f.eventosAdversos as { descricao?: string; gravidade?: string }[] | null) ?? []).map((e) => ({ data: f.data, tratamento: "Registrado no retorno", gravidade: e.gravidade ?? "—", descricao: e.descricao ?? "", conduta: "" }))),
  ].sort((a, b) => a.data.getTime() - b.data.getTime());

  const agenda = [...p.carePlans.flatMap((c) => c.appointments), ...p.planosPreventivos.flatMap((x) => x.appointments)].filter((a) => dentro(a.dataPrevista, per));

  // Séries de todo o histórico; o recorte do ano é feito em indicadoresDoPeriodo
  const primeira = p.assessments[0];
  const series = montarSeries({
    sexo: p.sexo,
    triagem: primeira ? { data: primeira.dataAvaliacao, valores: { preensaoKg: primeira.preensaoKg, sentarLevantar5xSeg: primeira.sentarLevantar5xSeg, tugSeg: primeira.tugSeg, velocidadeMarchaMs: primeira.velocidadeMarchaMs, circPanturrilhaCm: primeira.circPanturrilhaCm } } : null,
    retornos: p.carePlans.flatMap((c) => c.followUps).map(retornoEvolucao),
    exames: p.examOrders.map((x) => ({ codigo: x.codigo, status: x.status, dataResultado: x.dataResultado, valores: valoresResultado(x.resultado), carePlanId: x.carePlanId })),
  });

  return {
    periodo: per,
    ciclos,
    triagens,
    retornos: followUps.length,
    adesaoMedia: adesoes.length ? Math.round(adesoes.reduce((a, x) => a + x, 0) / adesoes.length) : null,
    adesaoUltima: adesoes.at(-1) ?? null,
    quedas: followUps.reduce((a, f) => a + (f.quedasNoPeriodo ?? 0), 0),
    fraturas: fraturas.sort((a, b) => a.data.getTime() - b.data.getTime()),
    eventos,
    administracoes: prescricoes.flatMap((x) => x.administracoes).filter((x) => dentro(x.data, per)).length,
    examesLaudados: p.examOrders.filter((e) => e.status === "LAUDADO" && dentro(e.dataResultado, per)).length,
    examesPendentesVencidos: p.examOrders.filter((e) => e.status !== "LAUDADO" && e.dataPrevista && dentro(e.dataPrevista, per) && e.dataPrevista < hoje).length,
    consultas: {
      realizadas: agenda.filter((a) => a.status === "REALIZADO").length,
      faltas: agenda.filter((a) => a.status === "FALTOU").length,
      canceladas: agenda.filter((a) => a.status === "CANCELADO").length,
      agendadas: agenda.filter((a) => a.status === "AGENDADO").length,
    },
    indicadores: indicadoresDoPeriodo(series, per),
  };
}

const ROTULO_TEND = { MELHORA: "Melhora", PIORA: "Piora", SEM_MUDANCA: "Sem mudança", SEM_DADOS: "—" } as const;
const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export function relatorioAnual(p: PacienteCompleto, ano: number, hoje: Date): Documento {
  const r = resumoAnual(p, ano, hoje);
  const per = r.periodo;
  const b: Bloco[] = [];

  b.push(secao("Resumo do período"));
  b.push(campos([
    ["Período", `${dataBr(per.inicio)} a ${dataBr(per.fim)}${per.parcial ? " (ano em curso)" : ""}`],
    ["Ciclos no período", String(r.ciclos.length)],
    ["Triagens", String(r.triagens.length)],
    ["Retornos registrados", String(r.retornos)],
    ["Adesão", r.adesaoMedia != null ? `média ${r.adesaoMedia}% · último retorno ${r.adesaoUltima}% (meta >= ${ADESAO_MINIMA}%)` : "sem registro"],
    ["Quedas informadas", String(r.quedas)],
    ["Novas fraturas", String(r.fraturas.length)],
    ["Eventos adversos", `${r.eventos.length}${r.eventos.some((e) => e.gravidade === "GRAVE") ? " (inclui grave)" : ""}`],
    ["Aplicações registradas", String(r.administracoes)],
    ["Exames laudados", `${r.examesLaudados}${r.examesPendentesVencidos ? ` · ${r.examesPendentesVencidos} pendente(s) vencido(s)` : ""}`],
    ["Consultas da agenda", `${r.consultas.realizadas} realizada(s), ${r.consultas.faltas} falta(s), ${r.consultas.canceladas} cancelada(s), ${r.consultas.agendadas} ainda agendada(s)`],
  ]));
  if (r.fraturas.length) b.push(aviso("alerta", `Nova fratura no período: ${r.fraturas.map((f) => `${f.local} (${dataBr(f.data)})`).join("; ")}.`));
  if (r.adesaoUltima != null && r.adesaoUltima < ADESAO_MINIMA) b.push(aviso("alerta", `Adesão de ${r.adesaoUltima}% no último retorno do período, abaixo da meta de ${ADESAO_MINIMA}%.`));

  b.push(secao("Classificação de risco"));
  b.push(tabela(["Data", "Risco definido", "Abordagem", "Avaliador"], r.triagens.map((a) => [dataBr(a.dataAvaliacao), ROTULO_RISCO[a.classificacaoRisco], ROTULO_ABORDAGEM[a.abordagemDefinida], a.avaliador.nome]), "Nenhuma triagem no período.", [0.8, 1, 3, 1.4]));
  if (!r.triagens.length && p.assessments.length) {
    const ult = p.assessments.filter((a) => a.dataAvaliacao <= per.fim).at(-1);
    if (ult) b.push(paragrafo(`Classificação vigente (triagem de ${dataBr(ult.dataAvaliacao)}): risco ${ROTULO_RISCO[ult.classificacaoRisco].toLowerCase()}, abordagem ${ult.abordagemDefinida}.`));
  }

  b.push(secao("Ciclos terapêuticos", "Critérios: sugestão do sistema calculada com os dados registrados até o fim do ciclo ou do período."));
  b.push(tabela(["Ciclo", "Período", "Status", "Critérios atingidos", "Pendentes"],
    r.ciclos.map((c) => {
      const ev = evolucaoDoCiclo({ sexo: p.sexo, ciclo: c, exames: p.examOrders, hoje: per.fim < hoje ? per.fim : hoje });
      const aval = ev.criterios.filter((x) => x.status !== "SEM_DADOS");
      const nao = ev.criterios.filter((x) => x.status === "NAO_ATINGIDO").map((x) => x.texto);
      return [`v${c.versao} · Abordagem ${c.tipoAbordagem}`, `${dataBr(c.dataInicio)} a ${dataBr(c.dataFimPrevista)}`, `${ROTULO_STATUS_PLANO[c.status]}${c.motivoStatus ? `: ${c.motivoStatus}` : ""}`, `${aval.filter((x) => x.status === "ATINGIDO").length} de ${aval.length} avaliados`, nao.join("; ") || "—"];
    }), "Nenhum ciclo terapêutico no período.", [1.2, 1.5, 1.6, 1, 2]));

  b.push(secao("Indicadores no período", "Primeira e última medida do ano. DMO: mudança só conta acima da menor variação significativa (LSC)."));
  b.push(tabela(["Indicador", "Primeira", "Última", "Variação", "Tendência", "Nº"],
    r.indicadores.map((x) => [
      `${x.serie.indicador.rotulo} (${x.serie.indicador.unidade})`,
      `${num(x.primeiro.valor)} · ${dataBr(new Date(x.primeiro.data))}`,
      x.ultimo ? `${num(x.ultimo.valor)} · ${dataBr(new Date(x.ultimo.data))}` : "—",
      x.variacao != null ? `${x.variacao > 0 ? "+" : ""}${num(x.variacao)}${x.variacaoPct != null ? ` (${x.variacaoPct > 0 ? "+" : ""}${num(x.variacaoPct, 1)}%)` : ""}` : "—",
      ROTULO_TEND[x.tendencia],
      String(x.medidas),
    ]), "Nenhuma medida registrada no período.", [2.2, 1.4, 1.4, 1.2, 0.9, 0.6]));

  const prescricoes = r.ciclos.flatMap((c) => c.prescriptions).filter((x) => x.criadoEm <= per.fim);
  b.push(secao("Tratamentos"));
  b.push(tabela(["Tratamento", "Via / classe", "Status atual", "Aplicações no ano"],
    prescricoes.map((x) => [`${x.principioAtivo} · ${x.dose}, ${x.periodicidade}`, `${ROTULO_VIA[x.via as Via]} · ${ROTULO_CLASSE[x.classe as Classe]}`, cap(x.status).replace(/_/g, " "), String(x.administracoes.filter((a) => dentro(a.data, per)).length)]),
    "Nenhuma prescrição no período.", [2.6, 1.6, 1.2, 0.8]));

  b.push(secao("Eventos adversos"));
  b.push(tabela(["Data", "Tratamento", "Gravidade", "Descrição", "Conduta"], r.eventos.map((e) => [dataBr(e.data), e.tratamento, cap(e.gravidade), e.descricao, e.conduta || "—"]), "Nenhum evento adverso no período.", [0.9, 1.4, 0.9, 2.2, 1.6]));

  const preventivos = p.planosPreventivos.filter((x) => sobrepoe(x.dataInicio, x.ativo ? hoje : per.fim, per));
  if (preventivos.length) {
    b.push(secao("Plano preventivo contínuo"));
    b.push(lista(preventivos.map((x) => `Desde ${dataBr(x.dataInicio)} · risco de referência ${ROTULO_RISCO[x.riscoReferencia].toLowerCase()} · consultas a cada ${x.intervaloConsultaMeses} meses, DXA a cada ${x.intervaloDxaMeses}, laboratório a cada ${x.intervaloLabMeses}, funcional a cada ${x.intervaloFuncionalMeses}${x.ativo ? "" : ` · encerrado: ${x.motivoEncerramento ?? "—"}`}`)));
  }

  b.push(aviso("sugestao", "Relatório consolidado automaticamente a partir dos registros do sistema. As interpretações (tendências e critérios) são sugestões do sistema e devem ser revisadas pelo médico responsável."));

  const status = statusEfetivo({ statusJornada: p.statusJornada, fimPlanoAtivo: p.carePlans.find((c) => c.status === "ATIVO")?.dataFimPrevista ?? null, hoje });
  return {
    titulo: `Relatório anual consolidado ${ano}`,
    subtitulo: `Jornada terapêutica em saúde óssea e muscular · emitido em ${hoje.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`,
    identificacao: [
      ["Paciente", p.nome],
      ["Nascimento", `${dataBr(p.dataNascimento)} (${calcularIdade(p.dataNascimento, hoje)} anos)`],
      ["Sexo", p.sexo === "FEMININO" ? "Feminino" : "Masculino"],
      ["Jornada", ROTULO_STATUS_JORNADA[status]],
    ],
    blocos: b,
    rodape: RODAPE_CONFIDENCIAL,
    arquivo: `relatorio-anual-${ano}`,
  };
}
