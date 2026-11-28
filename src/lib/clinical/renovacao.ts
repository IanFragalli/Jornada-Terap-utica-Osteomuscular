/**
 * Módulo 6 — renovação e acompanhamento contínuo (seção 9).
 * Funções puras. O sistema SUGERE; a decisão de renovar, migrar para o plano
 * preventivo ou dar alta é sempre médica e registrada com motivo.
 */
import { ABORDAGENS_POR_RISCO, type Abordagem, type RiskLevel } from "@/lib/triage/engine";
import type { Criterio, Serie } from "@/lib/clinical/evolucao";

const ORDEM: Abordagem[] = ["A", "B", "C"];
const idx = (a: Abordagem) => ORDEM.indexOf(a);

// ───────────────────────── Indicação de renovação ─────────────────────────

export interface IndicacaoRenovacao {
  indicada: boolean;
  /** Motivos da seção 9 presentes no paciente */
  motivos: string[];
  decisaoSugerida: "RENOVAR" | "PREVENTIVO";
  justificativa: string;
}

/**
 * Seção 9: renovação indicada quando (1) objetivos parcialmente atingidos,
 * (2) necessidade de manutenção farmacológica ou (3) risco persistente alto/muito alto.
 */
export function indicacaoRenovacao(e: { criterios: Criterio[]; terapiasFarmacologicasAtivas: string[]; riscoAtual: RiskLevel | null }): IndicacaoRenovacao {
  const motivos: string[] = [];
  const avaliados = e.criterios.filter((c) => c.status !== "SEM_DADOS");
  const atingidos = avaliados.filter((c) => c.status === "ATINGIDO");
  if (avaliados.length > 0 && atingidos.length < avaliados.length)
    motivos.push(`${atingidos.length === 0 ? "Objetivos não atingidos" : "Objetivos parcialmente atingidos"}: ${atingidos.length} de ${avaliados.length} critérios avaliados (${avaliados.filter((c) => c.status !== "ATINGIDO").map((c) => c.texto.toLowerCase()).join("; ")})`);
  if (e.terapiasFarmacologicasAtivas.length > 0)
    motivos.push(`Manutenção farmacológica: ${e.terapiasFarmacologicasAtivas.join(", ")} em uso`);
  if (e.riscoAtual === "ALTO" || e.riscoAtual === "MUITO_ALTO")
    motivos.push(`Risco persistente ${e.riscoAtual === "ALTO" ? "alto" : "muito alto"} na última triagem`);

  const semDados = e.criterios.filter((c) => c.status === "SEM_DADOS").length;
  if (motivos.length)
    return { indicada: true, motivos, decisaoSugerida: "RENOVAR", justificativa: "Há critério de renovação da seção 9: sugerido novo ciclo vinculado ao atual." };
  return {
    indicada: false,
    motivos,
    decisaoSugerida: "PREVENTIVO",
    justificativa:
      avaliados.length === 0
        ? "Nenhum critério de evolução pôde ser avaliado; sem manutenção farmacológica e sem risco alto. Sugerido plano preventivo contínuo, mas revise os dados antes de decidir."
        : `Critérios avaliados atingidos${semDados ? ` (${semDados} sem dados)` : ""}, sem manutenção farmacológica e sem risco alto: sugerido plano preventivo contínuo.`,
  };
}

// ─────────────────────── Abordagem do novo ciclo ───────────────────────

export interface AbordagemRenovacao {
  sugerida: Abordagem;
  permitidas: Abordagem[];
  justificativa: string[];
  alertas: string[];
}

/**
 * Seção 9: "reavaliar abordagem a cada renovação (A → B → C conforme evolução)".
 * Evolução desfavorável (nova fratura, ou menos da metade dos critérios avaliados
 * atingidos) sobe um nível (regra VALIDADO_CLINICO). A abordagem fica dentro das permitidas pelo risco atual
 * (etapa 5 da triagem). Não há descida automática: a especificação só prevê escalonamento.
 */
export function abordagemRenovacao(e: { atual: Abordagem; riscoAtual: RiskLevel | null; criterios: Criterio[]; novaFratura: boolean }): AbordagemRenovacao {
  const permitidas = e.riscoAtual ? ABORDAGENS_POR_RISCO[e.riscoAtual] : ORDEM;
  const justificativa: string[] = [];
  const alertas: string[] = [];
  const avaliados = e.criterios.filter((c) => c.status !== "SEM_DADOS");
  const atingidos = avaliados.filter((c) => c.status === "ATINGIDO").length;
  const poucosAtingidos = avaliados.length > 0 && atingidos * 2 < avaliados.length;
  const desfavoravel = e.novaFratura || poucosAtingidos;

  let alvo = idx(e.atual);
  if (desfavoravel && alvo < 2) {
    alvo += 1;
    justificativa.push(
      `Evolução desfavorável (${[e.novaFratura && "nova fratura no ciclo", poucosAtingidos && `${atingidos} de ${avaliados.length} critérios atingidos`].filter(Boolean).join("; ")}): escalonar de ${e.atual} para ${ORDEM[alvo]}`,
    );
  } else if (desfavoravel) {
    justificativa.push("Evolução desfavorável já na Abordagem C: manter C e revisar o plano terapêutico");
  } else {
    justificativa.push(`Evolução sem critério de escalonamento: manter a Abordagem ${e.atual}`);
  }

  const min = idx(permitidas[0]);
  const max = idx(permitidas[permitidas.length - 1]);
  if (alvo > max) {
    alertas.push(`A evolução indicaria a Abordagem ${ORDEM[alvo]}, mas o risco atual permite até ${ORDEM[max]}. Considere refazer a triagem antes de renovar.`);
    alvo = max;
  }
  if (alvo < min) {
    justificativa.push(`Risco atual ${e.riscoAtual === "MUITO_ALTO" ? "muito alto" : (e.riscoAtual ?? "").toLowerCase()} exige ao menos a Abordagem ${ORDEM[min]}`);
    alvo = min;
  }
  if (!e.riscoAtual) alertas.push("Sem triagem registrada: abordagem sugerida apenas pela evolução.");
  return { sugerida: ORDEM[alvo], permitidas, justificativa, alertas };
}

// ─────────────────────── Plano preventivo contínuo ───────────────────────

export interface ParametrosPreventivo {
  intervaloConsultaMeses: number;
  intervaloDxaMeses: number;
  intervaloLabMeses: number;
  intervaloFuncionalMeses: number;
  justificativa: string[];
}

/**
 * Seção 9 — plano preventivo contínuo:
 * - consultas semestrais ou anuais conforme risco
 * - DXA a cada 1–2 anos (2–3 anos em baixo risco)
 * - laboratório anual; reavaliação funcional anual; exercício permanente
 * VALIDADO_CLINICO (Dr. Ian, 28/11/2026), dentro das faixas da especificação:
 * baixo e moderado → consulta anual e DXA a cada 24 meses;
 * alto e muito alto → consulta semestral e DXA a cada 12 meses. Editáveis pelo médico.
 */
export function parametrosPreventivo(risco: RiskLevel): ParametrosPreventivo {
  const baixo = risco === "BAIXO";
  const alto = risco === "ALTO" || risco === "MUITO_ALTO";
  return {
    intervaloConsultaMeses: alto ? 6 : 12,
    intervaloDxaMeses: alto ? 12 : 24,
    intervaloLabMeses: 12,
    intervaloFuncionalMeses: 12,
    justificativa: [
      alto ? "Risco alto ou muito alto: consultas semestrais" : "Risco baixo ou moderado: consultas anuais",
      baixo ? "Risco baixo: DXA a cada 2–3 anos (sugerido 24 meses)" : alto ? "Risco alto: DXA a cada 1–2 anos (sugerido 12 meses)" : "Risco moderado: DXA a cada 1–2 anos (sugerido 24 meses)",
      "Laboratório de controle anual",
      "Reavaliação funcional anual",
    ],
  };
}

export const FAIXAS_PREVENTIVO = {
  intervaloConsultaMeses: [6, 12],
  intervaloDxaMeses: [12, 36],
  intervaloLabMeses: [12, 12],
  intervaloFuncionalMeses: [12, 12],
} as const;

export const ORIENTACOES_PREVENTIVO =
  "Programa de exercício permanente (resistido e equilíbrio). Manter ingestão de cálcio, proteína e vitamina D. Prevenção de quedas em casa. Registrar quedas e fraturas e procurar a equipe se ocorrerem.";

export type TipoItemPreventivo = "CONSULTA" | "DXA" | "LABORATORIO" | "FUNCIONAL";
export interface ItemPreventivo {
  tipo: TipoItemPreventivo;
  mes: number;
  data: Date;
  frente: "MEDICO" | "FISIOTERAPEUTA";
  descricao: string;
  /** Exames gerados para este item (código e nome do catálogo) */
  exames: { codigo: string; nome: string; tipo: "DENSITOMETRIA" | "LABORATORIAL" | "FUNCIONAL"; justificativa: string }[];
}

const LAB_ANUAL = [
  { codigo: "CALCIO", nome: "Cálcio" },
  { codigo: "VIT_D_25", nome: "25-OH-vitamina D" },
  { codigo: "PTH", nome: "PTH" },
  { codigo: "CREATININA_TFG", nome: "Creatinina + TFGe" },
];

function somarMeses(base: Date, meses: number): Date {
  const d = new Date(base);
  const dia = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + meses);
  if (d.getUTCDate() < dia) d.setUTCDate(0);
  return d;
}

/** Cronograma do plano preventivo nos próximos N meses (padrão 24). */
export function cronogramaPreventivo(inicio: Date, p: Omit<ParametrosPreventivo, "justificativa">, horizonteMeses = 24): ItemPreventivo[] {
  const itens: ItemPreventivo[] = [];
  const add = (intervalo: number, f: (mes: number) => Omit<ItemPreventivo, "mes" | "data">) => {
    for (let m = intervalo; m <= horizonteMeses; m += intervalo) itens.push({ ...f(m), mes: m, data: somarMeses(inicio, m) });
  };
  add(p.intervaloConsultaMeses, () => ({ tipo: "CONSULTA", frente: "MEDICO", descricao: "Consulta do plano preventivo: quedas, fraturas, adesão ao exercício", exames: [] }));
  add(p.intervaloDxaMeses, () => ({
    tipo: "DXA",
    frente: "MEDICO",
    descricao: "DXA de controle do plano preventivo",
    exames: [{ codigo: "DXA_COLUNA_FEMUR", nome: "DXA coluna lombar e fêmur proximal", tipo: "DENSITOMETRIA", justificativa: "Controle densitométrico do plano preventivo contínuo" }],
  }));
  add(p.intervaloLabMeses, () => ({
    tipo: "LABORATORIO",
    frente: "MEDICO",
    descricao: "Laboratório anual de controle",
    exames: LAB_ANUAL.map((e) => ({ ...e, tipo: "LABORATORIAL" as const, justificativa: "Laboratório anual de controle do plano preventivo" })),
  }));
  add(p.intervaloFuncionalMeses, () => ({
    tipo: "FUNCIONAL",
    frente: "FISIOTERAPEUTA",
    descricao: "Reavaliação funcional anual (preensão, TUG, sentar-levantar, marcha)",
    exames: [{ codigo: "FUNCIONAL_COMPLETO", nome: "Reavaliação funcional completa", tipo: "FUNCIONAL", justificativa: "Reavaliação funcional anual do plano preventivo" }],
  }));
  return itens.sort((a, b) => a.data.getTime() - b.data.getTime() || a.tipo.localeCompare(b.tipo));
}

// ─────────────────────── Comparativo de ciclos ───────────────────────

export const INDICADORES_COMPARATIVO = ["dmoColuna", "dmoFemurTotal", "tScoreColuna", "ctx", "p1np", "massaMuscular", "preensaoKg", "tugSeg", "adesaoPercent"];

export interface ValorCiclo {
  chave: string;
  inicio: number | null;
  fim: number | null;
}

/** Primeiro e último valor de cada indicador dentro da janela do ciclo. */
export function valoresDoCiclo(series: Serie[], inicio: Date, fim: Date): ValorCiclo[] {
  const ini = inicio.toISOString().slice(0, 10);
  const lim = fim.toISOString().slice(0, 10);
  return INDICADORES_COMPARATIVO.map((chave) => {
    const s = series.find((x) => x.indicador.chave === chave);
    const pts = (s?.pontos ?? []).filter((p) => p.data.slice(0, 10) >= ini && p.data.slice(0, 10) <= lim);
    return { chave, inicio: pts[0]?.valor ?? null, fim: pts.length > 1 ? pts[pts.length - 1].valor : null };
  });
}

// ───────────────────────── Status da jornada ─────────────────────────

/** Janela antes do fim previsto em que o ciclo entra em "em renovação" (VALIDADO_CLINICO: 30 dias). */
export const DIAS_JANELA_RENOVACAO = 30;

export type StatusJornada = "TRIAGEM" | "ATIVO" | "EM_RENOVACAO" | "PREVENTIVO" | "ALTA";

/** Status exibido: um ciclo ativo a ≤ 30 dias do fim (ou já vencido) está "em renovação". */
export function statusEfetivo(e: { statusJornada: StatusJornada; fimPlanoAtivo: Date | null; hoje: Date }): StatusJornada {
  if (e.fimPlanoAtivo && (e.statusJornada === "ATIVO" || e.statusJornada === "EM_RENOVACAO")) {
    const dias = (e.fimPlanoAtivo.getTime() - e.hoje.getTime()) / 864e5;
    return dias <= DIAS_JANELA_RENOVACAO ? "EM_RENOVACAO" : "ATIVO";
  }
  return e.statusJornada;
}

export const ROTULO_STATUS_JORNADA: Record<StatusJornada, string> = {
  TRIAGEM: "Em triagem",
  ATIVO: "Ciclo ativo",
  EM_RENOVACAO: "Em renovação",
  PREVENTIVO: "Plano preventivo",
  ALTA: "Alta",
};
