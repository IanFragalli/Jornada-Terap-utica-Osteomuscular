/**
 * Módulo 5 — três abordagens terapêuticas (seção 8 da especificação).
 * Fases, ações e critérios de evolução copiados da especificação.
 * O plano gerado é uma SUGESTÃO editável pelo profissional.
 */
import type { Abordagem } from "@/lib/triage/engine";

export interface FaseProtocolo {
  nome: string;
  /** Duração nominal em meses (na duração máxima da abordagem) */
  meses: number;
  acoes: string[];
}

export interface Protocolo {
  abordagem: Abordagem;
  nome: string;
  duracaoMin: number;
  duracaoMax: number;
  indicacao: string;
  fases: FaseProtocolo[];
  criteriosEvolucao: string[];
}

export const PROTOCOLOS: Record<Abordagem, Protocolo> = {
  A: {
    abordagem: "A",
    nome: "Preventiva-estrutural",
    duracaoMin: 3,
    duracaoMax: 6,
    indicacao: "Risco baixo a moderado, osteopenia sem fratura, sarcopenia leve.",
    fases: [
      {
        nome: "Estruturação",
        meses: 1,
        acoes: [
          "Avaliação completa e exames baseline",
          "Correção de deficiências de vitamina D, cálcio e proteína",
          "Início de exercício resistido e treino de equilíbrio",
          "Educação em saúde óssea e prevenção de quedas",
        ],
      },
      {
        nome: "Consolidação",
        meses: 2,
        acoes: [
          "Progressão de carga no exercício",
          "Ajuste nutricional com base em bioimpedância",
          "Reavaliação funcional em 90 dias",
          "Decisão sobre necessidade de farmacoterapia",
        ],
      },
      {
        nome: "Manutenção",
        meses: 3,
        acoes: ["Manutenção de exercício e nutrição", "Repetição de marcadores laboratoriais", "Definição de plano preventivo contínuo"],
      },
    ],
    criteriosEvolucao: [
      "Manutenção ou ganho de massa muscular",
      "Melhora funcional",
      "Estabilidade de DMO",
      "Ausência de quedas",
    ],
  },
  B: {
    abordagem: "B",
    nome: "Terapêutica combinada",
    duracaoMin: 6,
    duracaoMax: 9,
    indicacao: "Risco moderado a alto, osteoporose estabelecida sem fratura recente, sarcopenia moderada.",
    fases: [
      {
        nome: "Estruturação e início farmacológico",
        meses: 1,
        acoes: [
          "Exames baseline completos",
          "Início de terapia antirreabsortiva ou anabólica conforme perfil",
          "Correção de deficiências nutricionais",
          "Início de programa multiprofissional estruturado",
        ],
      },
      {
        nome: "Intensificação",
        meses: 3,
        acoes: [
          "Progressão de exercício resistido",
          "Ajuste de dose conforme marcadores de turnover ósseo",
          "Reavaliação em 3 meses com CTX e P1NP",
          "Manejo de eventos adversos",
        ],
      },
      {
        nome: "Consolidação",
        meses: 3,
        acoes: ["Manutenção da terapia", "Reavaliação funcional e de composição corporal", "Ajuste nutricional e de suplementação"],
      },
      {
        nome: "Transição",
        meses: 2,
        acoes: ["Reavaliação com DXA se indicado", "Definição de manutenção ou renovação", "Planejamento do ciclo seguinte"],
      },
    ],
    criteriosEvolucao: [
      "Redução de CTX ou aumento de P1NP conforme terapia",
      "Ganho de massa muscular",
      "Melhora funcional",
      "Ausência de nova fratura",
      "Adesão ≥ 80%",
    ],
  },
  C: {
    abordagem: "C",
    nome: "Intensiva e monitorada",
    duracaoMin: 9,
    duracaoMax: 12,
    indicacao:
      "Risco alto a muito alto, fratura por fragilidade recente, múltiplas fraturas, T-score ≤ -3,0, sarcopenia grave, uso prolongado de corticosteroide.",
    fases: [
      {
        nome: "Estabilização",
        meses: 1,
        acoes: [
          "Avaliação completa e exames baseline",
          "Correção aguda de hipocalcemia, hipovitaminose D e desnutrição",
          "Início de terapia anabólica ou antirreabsortiva de alta potência conforme perfil",
          "Programa intensivo de fisioterapia e prevenção de quedas",
          "Avaliação de risco cirúrgico se fratura instável",
        ],
      },
      {
        nome: "Intensificação terapêutica",
        meses: 3,
        acoes: [
          "Terapia farmacológica plena com monitoramento mensal de cálcio e função renal",
          "Exercício resistido supervisionado com progressão documentada",
          "Suporte nutricional intensivo com meta proteica elevada",
          "Reavaliação em 3 meses com marcadores de turnover",
        ],
      },
      {
        nome: "Consolidação e ganho",
        meses: 4,
        acoes: [
          "Manutenção da terapia com ajustes",
          "Reavaliação em 6 meses com bioimpedância e funcional completo",
          "Manejo de comorbidades e polifarmácia",
          "Educação continuada e adesão",
        ],
      },
      {
        nome: "Consolidação final e transição",
        meses: 4,
        acoes: [
          "DXA de controle em 12 meses",
          "Laboratório completo",
          "Avaliação de resposta terapêutica e definição de manutenção",
          "Planejamento de plano preventivo contínuo ou novo ciclo",
        ],
      },
    ],
    criteriosEvolucao: [
      "Ausência de nova fratura",
      "Ganho ou manutenção de DMO",
      "Ganho de massa muscular",
      "Melhora funcional",
      "Controle de marcadores",
      "Adesão ≥ 80%",
      "Ausência de eventos adversos graves",
    ],
  },
};

export interface FasePlano {
  numero: number;
  nome: string;
  mesInicio: number;
  mesFim: number;
  acoes: string[];
}

export type StatusCriterio = "NAO_AVALIADO" | "ATINGIDO" | "PARCIAL" | "NAO_ATINGIDO";

export interface CriterioPlano {
  texto: string;
  status: StatusCriterio;
}

/**
 * Distribui as fases na duração escolhida.
 * Na duração máxima, as fases seguem exatamente a especificação.
 * Em durações menores, cada fase mantém ao menos 1 mês e o encurtamento sai
 * da fase mais longa (empate: a mais tardia), preservando estruturação e transição.
 */
export function distribuirFases(abordagem: Abordagem, duracaoMeses: number): FasePlano[] {
  const p = PROTOCOLOS[abordagem];
  if (!Number.isInteger(duracaoMeses) || duracaoMeses < p.duracaoMin || duracaoMeses > p.duracaoMax)
    throw new Error(`Abordagem ${abordagem}: duração deve ser de ${p.duracaoMin} a ${p.duracaoMax} meses`);

  const meses = p.fases.map((f) => f.meses);
  let excesso = meses.reduce((a, b) => a + b, 0) - duracaoMeses;
  while (excesso > 0) {
    let alvo = -1;
    for (let i = meses.length - 1; i >= 0; i--) if (meses[i] > 1 && (alvo === -1 || meses[i] > meses[alvo])) alvo = i;
    if (alvo === -1) throw new Error("Duração menor que o número de fases");
    meses[alvo]--;
    excesso--;
  }

  let inicio = 1;
  return p.fases.map((f, i) => {
    const fase = { numero: i + 1, nome: f.nome, mesInicio: inicio, mesFim: inicio + meses[i] - 1, acoes: [...f.acoes] };
    inicio += meses[i];
    return fase;
  });
}

export function criteriosIniciais(abordagem: Abordagem): CriterioPlano[] {
  return PROTOCOLOS[abordagem].criteriosEvolucao.map((texto) => ({ texto, status: "NAO_AVALIADO" }));
}

/** Mês corrente do plano (1 = primeiro mês). Antes do início: 0; após o fim: > duração. */
export function mesDoPlano(dataInicio: Date, hoje: Date): number {
  if (hoje < dataInicio) return 0;
  let meses = (hoje.getFullYear() - dataInicio.getFullYear()) * 12 + (hoje.getMonth() - dataInicio.getMonth());
  if (hoje.getDate() < dataInicio.getDate()) meses--;
  return meses + 1;
}

export function faseAtual(fases: FasePlano[], mes: number): FasePlano | null {
  return fases.find((f) => mes >= f.mesInicio && mes <= f.mesFim) ?? null;
}

export function dataFimPlano(dataInicio: Date, duracaoMeses: number): Date {
  const d = new Date(dataInicio);
  const dia = d.getDate();
  d.setMonth(d.getMonth() + duracaoMeses);
  if (d.getDate() !== dia) d.setDate(0);
  return d;
}
