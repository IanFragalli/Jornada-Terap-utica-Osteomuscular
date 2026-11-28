/**
 * Motor de evolução (etapa 7 — tela de acompanhamento, seção 10.8).
 *
 * Monta as séries de cada indicador a partir de três fontes — triagem (baseline
 * funcional), retornos registrados e exames laudados — calcula a variação em
 * relação ao baseline e avalia os critérios de evolução da abordagem (seção 8).
 *
 * Limiares: só os da especificação (PARAMETROS e LIMIARES de segurança).
 * DMO: mudança só é considerada quando ultrapassa o LSC (ISCD). Demais
 * indicadores: a tendência é a direção da mudança (a especificação não define limiar).
 * O sistema apenas SUGERE: cada critério traz a justificativa e é revisado pelo médico.
 */
import { PARAMETROS as P } from "@/lib/clinical/parametros";
import { LIMIARES, type Classe } from "@/lib/clinical/seguranca";

export type Grupo = "OSSO" | "MARCADOR" | "MUSCULO" | "FUNCAO" | "ADESAO";
export type Origem = "TRIAGEM" | "RETORNO" | "EXAME";

export interface Indicador {
  chave: string;
  rotulo: string;
  unidade: string;
  grupo: Grupo;
  /** Direção desejada da mudança. */
  melhor: "MAIOR" | "MENOR";
  /** Códigos de exame cujo resultado estruturado traz esta chave. */
  exames?: string[];
  /** Campo correspondente na triagem / no retorno. */
  triagem?: string;
  retorno?: string;
}

export const INDICADORES: Indicador[] = [
  { chave: "tScoreColuna", rotulo: "T-score coluna L1–L4", unidade: "DP", grupo: "OSSO", melhor: "MAIOR", exames: ["DXA_COLUNA_FEMUR"] },
  { chave: "tScoreColo", rotulo: "T-score colo femoral", unidade: "DP", grupo: "OSSO", melhor: "MAIOR", exames: ["DXA_COLUNA_FEMUR"] },
  { chave: "tScoreFemurTotal", rotulo: "T-score fêmur total", unidade: "DP", grupo: "OSSO", melhor: "MAIOR", exames: ["DXA_COLUNA_FEMUR"] },
  { chave: "dmoColuna", rotulo: "DMO coluna", unidade: "g/cm²", grupo: "OSSO", melhor: "MAIOR", exames: ["DXA_COLUNA_FEMUR"] },
  { chave: "dmoFemurTotal", rotulo: "DMO fêmur total", unidade: "g/cm²", grupo: "OSSO", melhor: "MAIOR", exames: ["DXA_COLUNA_FEMUR"] },
  { chave: "ctx", rotulo: "CTX", unidade: "pg/mL", grupo: "MARCADOR", melhor: "MENOR", exames: ["CTX"] },
  { chave: "p1np", rotulo: "P1NP", unidade: "ng/mL", grupo: "MARCADOR", melhor: "MAIOR", exames: ["P1NP"] },
  { chave: "vitD25", rotulo: "25-OH-vitamina D", unidade: "ng/mL", grupo: "MARCADOR", melhor: "MAIOR", exames: ["VIT_D_25"] },
  { chave: "calcioTotal", rotulo: "Cálcio total", unidade: "mg/dL", grupo: "MARCADOR", melhor: "MAIOR", exames: ["CALCIO"] },
  { chave: "massaMuscular", rotulo: "Massa muscular (bioimpedância)", unidade: "kg", grupo: "MUSCULO", melhor: "MAIOR", exames: ["BIOIMPEDANCIA"] },
  { chave: "asm", rotulo: "Massa muscular apendicular (DXA)", unidade: "kg", grupo: "MUSCULO", melhor: "MAIOR", exames: ["DXA_COMPOSICAO"] },
  { chave: "preensaoKg", rotulo: "Força de preensão palmar", unidade: "kg", grupo: "FUNCAO", melhor: "MAIOR", exames: ["FUNCIONAL_BASELINE", "FUNCIONAL_REAVAL", "FUNCIONAL_COMPLETO"], triagem: "preensaoKg", retorno: "preensaoKg" },
  { chave: "sentarLevantar5xSeg", rotulo: "Sentar-levantar 5x", unidade: "s", grupo: "FUNCAO", melhor: "MENOR", exames: ["FUNCIONAL_REAVAL", "FUNCIONAL_COMPLETO"], triagem: "sentarLevantar5xSeg", retorno: "sentarLevantar5xSeg" },
  { chave: "tugSeg", rotulo: "TUG", unidade: "s", grupo: "FUNCAO", melhor: "MENOR", exames: ["FUNCIONAL_BASELINE", "FUNCIONAL_REAVAL", "FUNCIONAL_COMPLETO"], triagem: "tugSeg", retorno: "tugSeg" },
  { chave: "velocidadeMarchaMs", rotulo: "Velocidade de marcha", unidade: "m/s", grupo: "FUNCAO", melhor: "MAIOR", exames: ["FUNCIONAL_BASELINE", "FUNCIONAL_COMPLETO"], triagem: "velocidadeMarchaMs", retorno: "velocidadeMarchaMs" },
  { chave: "circPanturrilhaCm", rotulo: "Circunferência de panturrilha", unidade: "cm", grupo: "FUNCAO", melhor: "MAIOR", triagem: "circPanturrilhaCm", retorno: "circPanturrilhaCm" },
  { chave: "adesaoPercent", rotulo: "Adesão ao plano", unidade: "%", grupo: "ADESAO", melhor: "MAIOR", retorno: "adesaoPercent" },
];

export const ROTULO_GRUPO: Record<Grupo, string> = {
  OSSO: "Massa óssea (DXA)",
  MARCADOR: "Marcadores laboratoriais",
  MUSCULO: "Massa muscular",
  FUNCAO: "Desempenho funcional",
  ADESAO: "Adesão",
};

/**
 * VALIDADO_CLINICO: variação mínima significativa (LSC, 95% de confiança) da DMO.
 * A especificação não define. Usados os limites máximos aceitáveis da ISCD
 * (International Society for Clinical Densitometry): LSC = 2,77 × erro de precisão,
 * com precisão mínima aceitável de 1,9% na coluna lombar e 1,8% no fêmur total.
 * Quando o serviço tiver o LSC próprio do densitômetro, ele deve substituir estes valores.
 */
export const LSC_DMO_PERCENT: Record<string, number> = { dmoColuna: 5.3, dmoFemurTotal: 5.0 };

/** Meta de adesão dos critérios de evolução das abordagens B e C (ESPECIFICACAO: ≥ 80%). */
export const ADESAO_MINIMA = 80;

export interface Referencia {
  valor: number;
  /** "abaixo" = alterado quando valor < referência; "acima" = alterado quando valor > referência. */
  alteradoSe: "abaixo" | "acima";
  texto: string;
}

/** Linhas de referência da especificação para cada indicador (quando existem). */
export function referencia(chave: string, sexo: "MASCULINO" | "FEMININO"): Referencia | null {
  switch (chave) {
    case "preensaoKg": {
      const v = sexo === "MASCULINO" ? P.preensaoCorteHomemKg : P.preensaoCorteMulherKg;
      return { valor: v, alteradoSe: "abaixo", texto: `Corte < ${v} kg (${sexo === "MASCULINO" ? "homens" : "mulheres"})` };
    }
    case "sentarLevantar5xSeg":
      return { valor: P.sentarLevantarAlteradoSeg, alteradoSe: "acima", texto: `Alterado > ${P.sentarLevantarAlteradoSeg} s` };
    case "tugSeg":
      return { valor: P.tugAltoRiscoSeg, alteradoSe: "acima", texto: `Alto risco de queda > ${P.tugAltoRiscoSeg} s` };
    case "velocidadeMarchaMs":
      return { valor: P.velocidadeMarchaBaixaMs, alteradoSe: "abaixo", texto: `Desempenho baixo < ${String(P.velocidadeMarchaBaixaMs).replace(".", ",")} m/s` };
    case "circPanturrilhaCm":
      return { valor: P.panturrilhaCorteCm, alteradoSe: "abaixo", texto: `Risco de massa reduzida < ${P.panturrilhaCorteCm} cm` };
    case "tScoreColuna":
    case "tScoreColo":
    case "tScoreFemurTotal":
      return { valor: P.tScoreOsteoporose, alteradoSe: "abaixo", texto: `Osteoporose ≤ ${String(P.tScoreOsteoporose).replace(".", ",")}` };
    case "vitD25":
      return { valor: LIMIARES.vitDMinimaNgMl, alteradoSe: "abaixo", texto: `Bloqueio de antirreabsortivo < ${LIMIARES.vitDMinimaNgMl} ng/mL` };
    case "calcioTotal":
      return { valor: LIMIARES.calcioMinimoMgDl, alteradoSe: "abaixo", texto: `Bloqueio de antirreabsortivo < ${String(LIMIARES.calcioMinimoMgDl).replace(".", ",")} mg/dL` };
    case "adesaoPercent":
      return { valor: ADESAO_MINIMA, alteradoSe: "abaixo", texto: `Meta ≥ ${ADESAO_MINIMA}%` };
    default:
      return null;
  }
}

export function alterado(valor: number, ref: Referencia | null): boolean {
  if (!ref) return false;
  if (ref.alteradoSe === "abaixo") return ref.valor === P.tScoreOsteoporose ? valor <= ref.valor : valor < ref.valor;
  return valor > ref.valor;
}

// ───────────────────────────── Entradas ─────────────────────────────

export interface TriagemEvolucao {
  data: Date;
  valores: Record<string, number | null | undefined>;
}
export interface RetornoEvolucao {
  id: string;
  data: Date;
  adesaoPercent: number | null;
  quedasNoPeriodo: number | null;
  novaFratura: boolean;
  novaFraturaLocal?: string | null;
  valores: Record<string, number | null | undefined>;
  eventosGraves: number;
  proximoRetorno: Date | null;
}
export interface ExameEvolucao {
  codigo: string;
  status: string;
  dataResultado: Date | null;
  valores: Record<string, number> | null;
}

export interface Ponto {
  data: string; // ISO (serializável para o cliente)
  valor: number;
  origem: Origem;
}

export interface Serie {
  indicador: Indicador;
  pontos: Ponto[];
  referencia: Referencia | null;
  baseline: Ponto | null;
  atual: Ponto | null;
  variacao: number | null;
  variacaoPct: number | null;
  tendencia: "MELHORA" | "PIORA" | "SEM_MUDANCA" | "SEM_DADOS";
  atualAlterado: boolean;
}

const ORDEM_ORIGEM: Record<Origem, number> = { TRIAGEM: 0, EXAME: 1, RETORNO: 2 };

export function montarSeries(e: { sexo: "MASCULINO" | "FEMININO"; triagem: TriagemEvolucao | null; retornos: RetornoEvolucao[]; exames: ExameEvolucao[] }): Serie[] {
  return INDICADORES.map((ind) => {
    const pontos: Ponto[] = [];
    const add = (data: Date, v: unknown, origem: Origem) => {
      if (typeof v === "number" && Number.isFinite(v)) pontos.push({ data: data.toISOString(), valor: v, origem });
    };
    if (ind.triagem && e.triagem) add(e.triagem.data, e.triagem.valores[ind.triagem], "TRIAGEM");
    if (ind.retorno) for (const r of e.retornos) add(r.data, ind.retorno === "adesaoPercent" ? r.adesaoPercent : r.valores[ind.retorno], "RETORNO");
    if (ind.exames)
      for (const x of e.exames)
        if (x.status === "LAUDADO" && x.dataResultado && x.valores && ind.exames.includes(x.codigo)) add(x.dataResultado, x.valores[ind.chave], "EXAME");

    // Ordena por data; no mesmo dia, mantém um ponto só (prioridade: retorno > exame > triagem)
    pontos.sort((a, b) => a.data.localeCompare(b.data) || ORDEM_ORIGEM[a.origem] - ORDEM_ORIGEM[b.origem]);
    const porDia = new Map<string, Ponto>();
    for (const p of pontos) porDia.set(p.data.slice(0, 10), p);
    const unicos = Array.from(porDia.values());

    const ref = referencia(ind.chave, e.sexo);
    const baseline = unicos[0] ?? null;
    const atual = unicos.length ? unicos[unicos.length - 1] : null;
    const { variacao, variacaoPct, tendencia } = unicos.length >= 2 ? compararValores(ind, baseline!.valor, atual!.valor) : { variacao: null, variacaoPct: null, tendencia: "SEM_DADOS" as const };
    return { indicador: ind, pontos: unicos, referencia: ref, baseline, atual, variacao, variacaoPct, tendencia, atualAlterado: !!atual && alterado(atual.valor, ref) };
  });
}

/** Variação entre dois valores do mesmo indicador e direção (DMO só conta acima do LSC). */
export function compararValores(ind: Pick<Indicador, "chave" | "melhor">, inicial: number, final: number): { variacao: number; variacaoPct: number | null; tendencia: "MELHORA" | "PIORA" | "SEM_MUDANCA" } {
  const variacao = arred(final - inicial);
  const variacaoPct = inicial !== 0 ? arred(((final - inicial) / Math.abs(inicial)) * 100, 1) : null;
  const lsc = LSC_DMO_PERCENT[ind.chave];
  if (variacao === 0 || (lsc != null && variacaoPct != null && Math.abs(variacaoPct) < lsc)) return { variacao, variacaoPct, tendencia: "SEM_MUDANCA" };
  return { variacao, variacaoPct, tendencia: (variacao > 0) === (ind.melhor === "MAIOR") ? "MELHORA" : "PIORA" };
}

function arred(v: number, casas = 2) {
  const f = 10 ** casas;
  return Math.round(v * f) / f;
}

// ───────────────────────── Critérios de evolução ─────────────────────────

export type StatusCriterio = "ATINGIDO" | "NAO_ATINGIDO" | "SEM_DADOS";
export interface Criterio {
  codigo: string;
  texto: string;
  status: StatusCriterio;
  justificativa: string;
}

type CodigoCriterio =
  | "MASSA_MUSCULAR_MANTIDA"
  | "MASSA_MUSCULAR_GANHO"
  | "MELHORA_FUNCIONAL"
  | "DMO_ESTAVEL"
  | "DMO_MANTIDA_GANHO"
  | "SEM_QUEDAS"
  | "MARCADORES_CONFORME_TERAPIA"
  | "SEM_NOVA_FRATURA"
  | "ADESAO"
  | "CONTROLE_MARCADORES"
  | "SEM_EA_GRAVE";

/** Critérios de evolução de cada abordagem (seção 8, literal). */
export const CRITERIOS_ABORDAGEM: Record<"A" | "B" | "C", CodigoCriterio[]> = {
  A: ["MASSA_MUSCULAR_MANTIDA", "MELHORA_FUNCIONAL", "DMO_ESTAVEL", "SEM_QUEDAS"],
  B: ["MARCADORES_CONFORME_TERAPIA", "MASSA_MUSCULAR_GANHO", "MELHORA_FUNCIONAL", "SEM_NOVA_FRATURA", "ADESAO"],
  C: ["SEM_NOVA_FRATURA", "DMO_MANTIDA_GANHO", "MASSA_MUSCULAR_GANHO", "MELHORA_FUNCIONAL", "CONTROLE_MARCADORES", "ADESAO", "SEM_EA_GRAVE"],
};

const fmt = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const sinal = (v: number) => (v > 0 ? `+${fmt(v)}` : fmt(v));

export interface EntradaCriterios {
  abordagem: "A" | "B" | "C";
  series: Serie[];
  retornos: RetornoEvolucao[];
  /** Classes de terapia prescritas no plano (para o critério de marcadores). */
  classesTerapia: Classe[];
  /** Eventos adversos graves registrados nas prescrições do plano. */
  eventosGravesPrescricoes: number;
}

export function avaliarCriterios(e: EntradaCriterios): Criterio[] {
  const s = (chave: string) => e.series.find((x) => x.indicador.chave === chave)!;
  const comDados = (grupo: Grupo) => e.series.filter((x) => x.indicador.grupo === grupo && x.tendencia !== "SEM_DADOS");

  const massa = (exigeGanho: boolean): Criterio => {
    const codigo = exigeGanho ? "MASSA_MUSCULAR_GANHO" : "MASSA_MUSCULAR_MANTIDA";
    const texto = exigeGanho ? "Ganho de massa muscular" : "Manutenção ou ganho de massa muscular";
    const ms = comDados("MUSCULO");
    if (!ms.length) return { codigo, texto, status: "SEM_DADOS", justificativa: "Precisa de duas medidas de bioimpedância ou de composição corporal por DXA" };
    const det = ms.map((x) => `${x.indicador.rotulo} ${sinal(x.variacao!)} ${x.indicador.unidade}`).join("; ");
    const ok = exigeGanho ? ms.every((x) => x.variacao! > 0) : ms.every((x) => x.variacao! >= 0);
    return { codigo, texto, status: ok ? "ATINGIDO" : "NAO_ATINGIDO", justificativa: det };
  };

  const dmo = (codigo: "DMO_ESTAVEL" | "DMO_MANTIDA_GANHO", texto: string): Criterio => {
    const ds = ["dmoColuna", "dmoFemurTotal"].map(s).filter((x) => x.tendencia !== "SEM_DADOS");
    if (!ds.length) return { codigo, texto, status: "SEM_DADOS", justificativa: "Precisa de duas densitometrias com DMO registrada" };
    const det = ds
      .map((x) => {
        const lsc = LSC_DMO_PERCENT[x.indicador.chave];
        const pct = x.variacaoPct != null ? ` (${sinal(x.variacaoPct)}%)` : "";
        const leitura = x.tendencia === "PIORA" ? "perda significativa" : x.tendencia === "MELHORA" ? "ganho significativo" : "estável";
        return `${x.indicador.rotulo} ${sinal(x.variacao!)} g/cm²${pct}: ${leitura} (LSC ${fmt(lsc)}%)`;
      })
      .join("; ");
    const perda = ds.some((x) => x.tendencia === "PIORA");
    return { codigo, texto, status: perda ? "NAO_ATINGIDO" : "ATINGIDO", justificativa: det };
  };

  const funcional = (): Criterio => {
    const fs = comDados("FUNCAO");
    const texto = "Melhora funcional";
    if (!fs.length) return { codigo: "MELHORA_FUNCIONAL", texto, status: "SEM_DADOS", justificativa: "Precisa de uma reavaliação funcional após a triagem" };
    const melhora = fs.filter((x) => x.tendencia === "MELHORA");
    const piora = fs.filter((x) => x.tendencia === "PIORA");
    const det = fs.map((x) => `${x.indicador.rotulo} ${sinal(x.variacao!)} ${x.indicador.unidade}`).join("; ");
    const ok = melhora.length > 0 && piora.length === 0;
    return { codigo: "MELHORA_FUNCIONAL", texto, status: ok ? "ATINGIDO" : "NAO_ATINGIDO", justificativa: piora.length ? `Piora em ${piora.map((x) => x.indicador.rotulo).join(", ")}. ${det}` : det };
  };

  const quedas = (): Criterio => {
    const reg = e.retornos.filter((r) => r.quedasNoPeriodo != null);
    if (!reg.length) return { codigo: "SEM_QUEDAS", texto: "Ausência de quedas", status: "SEM_DADOS", justificativa: "Nenhum retorno com quedas registradas" };
    const total = reg.reduce((a, r) => a + (r.quedasNoPeriodo ?? 0), 0);
    return { codigo: "SEM_QUEDAS", texto: "Ausência de quedas", status: total === 0 ? "ATINGIDO" : "NAO_ATINGIDO", justificativa: total === 0 ? `Sem quedas em ${reg.length} retorno(s)` : `${total} queda(s) registrada(s) no plano` };
  };

  const fratura = (): Criterio => {
    const texto = "Ausência de nova fratura";
    if (!e.retornos.length) return { codigo: "SEM_NOVA_FRATURA", texto, status: "SEM_DADOS", justificativa: "Nenhum retorno registrado" };
    const fr = e.retornos.filter((r) => r.novaFratura);
    return {
      codigo: "SEM_NOVA_FRATURA",
      texto,
      status: fr.length ? "NAO_ATINGIDO" : "ATINGIDO",
      justificativa: fr.length ? `Nova fratura registrada: ${fr.map((r) => `${r.novaFraturaLocal ?? "local não informado"} (${r.data.toLocaleDateString("pt-BR", { timeZone: "UTC" })})`).join("; ")}` : `Sem nova fratura em ${e.retornos.length} retorno(s)`,
    };
  };

  const adesao = (): Criterio => {
    const v = [...e.retornos].sort((a, b) => a.data.getTime() - b.data.getTime()).map((r) => r.adesaoPercent).filter((x): x is number => x != null);
    const texto = `Adesão ≥ ${ADESAO_MINIMA}%`;
    if (!v.length) return { codigo: "ADESAO", texto, status: "SEM_DADOS", justificativa: "Nenhum retorno com adesão registrada" };
    const ultima = v[v.length - 1];
    return { codigo: "ADESAO", texto, status: ultima >= ADESAO_MINIMA ? "ATINGIDO" : "NAO_ATINGIDO", justificativa: `Último retorno: ${ultima}%${v.length > 1 ? ` (anteriores: ${v.slice(0, -1).join("%, ")}%)` : ""}` };
  };

  const conformeTerapia = (): Criterio => {
    const texto = "Redução de CTX ou aumento de P1NP conforme terapia";
    const anti = e.classesTerapia.includes("ANTIRREABSORTIVA");
    const anab = e.classesTerapia.includes("ANABOLICA");
    if (!anti && !anab) return { codigo: "MARCADORES_CONFORME_TERAPIA", texto, status: "SEM_DADOS", justificativa: "Sem terapia antirreabsortiva ou anabólica prescrita no plano" };
    const partes: string[] = [];
    const resultados: boolean[] = [];
    if (anti) {
      const c = s("ctx");
      if (c.tendencia === "SEM_DADOS") partes.push("CTX: precisa de baseline e controle");
      else { resultados.push(c.variacao! < 0); partes.push(`CTX ${sinal(c.variacao!)} pg/mL (antirreabsortiva: esperada redução)`); }
    }
    if (anab) {
      const p = s("p1np");
      if (p.tendencia === "SEM_DADOS") partes.push("P1NP: precisa de baseline e controle");
      else { resultados.push(p.variacao! > 0); partes.push(`P1NP ${sinal(p.variacao!)} ng/mL (anabólica: esperado aumento)`); }
    }
    if (!resultados.length) return { codigo: "MARCADORES_CONFORME_TERAPIA", texto, status: "SEM_DADOS", justificativa: partes.join("; ") };
    return { codigo: "MARCADORES_CONFORME_TERAPIA", texto, status: resultados.every(Boolean) ? "ATINGIDO" : "NAO_ATINGIDO", justificativa: partes.join("; ") };
  };

  const controle = (): Criterio => {
    const texto = "Controle de marcadores";
    const itens = [
      { serie: s("calcioTotal"), ok: (v: number) => v >= LIMIARES.calcioMinimoMgDl, alvo: `≥ ${fmt(LIMIARES.calcioMinimoMgDl)}` },
      { serie: s("vitD25"), ok: (v: number) => v >= LIMIARES.vitDMinimaNgMl, alvo: `≥ ${LIMIARES.vitDMinimaNgMl}` },
    ].filter((i) => i.serie.atual);
    if (!itens.length) return { codigo: "CONTROLE_MARCADORES", texto, status: "SEM_DADOS", justificativa: "Sem cálcio ou vitamina D laudados" };
    const det = itens.map((i) => `${i.serie.indicador.rotulo} ${fmt(i.serie.atual!.valor)} ${i.serie.indicador.unidade} (alvo ${i.alvo})`).join("; ");
    return { codigo: "CONTROLE_MARCADORES", texto, status: itens.every((i) => i.ok(i.serie.atual!.valor)) ? "ATINGIDO" : "NAO_ATINGIDO", justificativa: det };
  };

  const semEaGrave = (): Criterio => {
    const total = e.eventosGravesPrescricoes + e.retornos.reduce((a, r) => a + r.eventosGraves, 0);
    return {
      codigo: "SEM_EA_GRAVE",
      texto: "Ausência de eventos adversos graves",
      status: total === 0 ? "ATINGIDO" : "NAO_ATINGIDO",
      justificativa: total === 0 ? "Nenhum evento adverso grave registrado" : `${total} evento(s) adverso(s) grave(s) registrado(s)`,
    };
  };

  const mapa: Record<CodigoCriterio, () => Criterio> = {
    MASSA_MUSCULAR_MANTIDA: () => massa(false),
    MASSA_MUSCULAR_GANHO: () => massa(true),
    MELHORA_FUNCIONAL: funcional,
    DMO_ESTAVEL: () => dmo("DMO_ESTAVEL", "Estabilidade de DMO"),
    DMO_MANTIDA_GANHO: () => dmo("DMO_MANTIDA_GANHO", "Ganho ou manutenção de DMO"),
    SEM_QUEDAS: quedas,
    MARCADORES_CONFORME_TERAPIA: conformeTerapia,
    SEM_NOVA_FRATURA: fratura,
    ADESAO: adesao,
    CONTROLE_MARCADORES: controle,
    SEM_EA_GRAVE: semEaGrave,
  };
  return CRITERIOS_ABORDAGEM[e.abordagem].map((c) => mapa[c]());
}

// ───────────────────────────── Alertas ─────────────────────────────

export interface AlertaEvolucao {
  codigo: "ADESAO_BAIXA" | "NOVA_FRATURA" | "QUEDA" | "RETORNO_VENCIDO" | "FUNCAO_ALTERADA" | "SEM_RETORNO";
  gravidade: "ALTA" | "MEDIA";
  mensagem: string;
}

export function alertasEvolucao(e: { retornos: RetornoEvolucao[]; series: Serie[]; hoje: Date; inicioPlano: Date }): AlertaEvolucao[] {
  const out: AlertaEvolucao[] = [];
  const ord = [...e.retornos].sort((a, b) => a.data.getTime() - b.data.getTime());
  const ultimo = ord[ord.length - 1];
  const dataBr = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });

  if (ultimo?.adesaoPercent != null && ultimo.adesaoPercent < ADESAO_MINIMA)
    out.push({ codigo: "ADESAO_BAIXA", gravidade: "MEDIA", mensagem: `Adesão de ${ultimo.adesaoPercent}% no último retorno (meta ≥ ${ADESAO_MINIMA}%): investigar barreiras e reforçar orientação` });
  for (const r of ord.filter((x) => x.novaFratura))
    out.push({ codigo: "NOVA_FRATURA", gravidade: "ALTA", mensagem: `Nova fratura registrada em ${dataBr(r.data)}${r.novaFraturaLocal ? ` (${r.novaFraturaLocal})` : ""}: reavaliar classificação de risco e abordagem` });
  if (ultimo?.quedasNoPeriodo)
    out.push({ codigo: "QUEDA", gravidade: "MEDIA", mensagem: `${ultimo.quedasNoPeriodo} queda(s) no período do último retorno: revisar prevenção de quedas com a fisioterapia` });
  if (ultimo?.proximoRetorno && ultimo.proximoRetorno.getTime() < e.hoje.getTime())
    out.push({ codigo: "RETORNO_VENCIDO", gravidade: "MEDIA", mensagem: `Retorno previsto para ${dataBr(ultimo.proximoRetorno)} ainda não registrado` });
  // Primeira reavaliação médica prevista em 30 dias (seção 6)
  if (!ultimo && e.hoje.getTime() - e.inicioPlano.getTime() > 30 * 864e5)
    out.push({ codigo: "SEM_RETORNO", gravidade: "MEDIA", mensagem: "Plano iniciado há mais de 30 dias sem nenhum retorno registrado (reavaliação médica prevista em 30 dias)" });
  for (const s of e.series.filter((x) => x.indicador.grupo === "FUNCAO" && x.atualAlterado && x.atual!.origem !== "TRIAGEM"))
    out.push({ codigo: "FUNCAO_ALTERADA", gravidade: "MEDIA", mensagem: `${s.indicador.rotulo} ${fmt(s.atual!.valor)} ${s.indicador.unidade} na última medida: ${s.referencia!.texto.toLowerCase()}` });
  return out;
}
