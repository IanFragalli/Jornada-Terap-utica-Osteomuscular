/**
 * Módulo 3 — plano multidisciplinar (seção 6 da especificação).
 * Modelos de intervenção por profissional, metas mensuráveis e agenda de reavaliações.
 * Metas sem número na especificação ficam com valorAlvo = null e o profissional
 * precisa definir antes de salvar (meta mensurável é obrigatória).
 */
import { PARAMETROS as P } from "./parametros";

export type Frente = "NUTRICIONISTA" | "FISIOTERAPEUTA" | "EDUCADOR_FISICO" | "MEDICO";
export type Categoria = "NUTRICAO" | "FISIOTERAPIA" | "EXERCICIO" | "FARMACOLOGIA" | "SUPLEMENTACAO";
export type Operador = "MAIOR_IGUAL" | "MENOR_IGUAL" | "ENTRE" | "IGUAL";

export const ROTULO_FRENTE: Record<Frente, string> = {
  MEDICO: "Médico ortopedista",
  NUTRICIONISTA: "Nutricionista",
  FISIOTERAPEUTA: "Fisioterapia",
  EDUCADOR_FISICO: "Educador físico",
};

export const ROTULO_OPERADOR: Record<Operador, string> = { MAIOR_IGUAL: "≥", MENOR_IGUAL: "≤", ENTRE: "entre", IGUAL: "=" };

/** Dias de reavaliação por frente (especificação) */
export const DIAS_REAVALIACAO: Record<Frente, number[]> = {
  NUTRICIONISTA: [30, 90, 180],
  FISIOTERAPEUTA: [30, 90, 180],
  EDUCADOR_FISICO: [90, 180],
  MEDICO: [30, 90, 180, 270, 360],
};

export const DESCRICAO_REAVALIACAO: Record<Frente, string> = {
  NUTRICIONISTA: "Reavaliação nutricional",
  FISIOTERAPEUTA: "Reavaliação funcional (fisioterapia)",
  EDUCADOR_FISICO: "Reavaliação de força e desempenho",
  MEDICO: "Reavaliação médica",
};

export interface Medicao {
  data: string; // ISO
  valor: number;
  porId?: string;
}

export interface Meta {
  indicador: string;
  unidade: string;
  operador: Operador;
  valorAlvo: number | null;
  valorAlvoMax?: number | null;
  medicoes: Medicao[];
}

export interface ModeloIntervencao {
  codigo: string;
  frente: Frente;
  categoria: Categoria;
  descricao: string;
  frequencia: string;
  duracao: string;
  criterioProgressao: string;
  metas: Omit<Meta, "medicoes">[];
  /** Exibido quando o modelo só se aplica em situações específicas */
  condicao?: string;
}

export interface ContextoMulti {
  sexo: "FEMININO" | "MASCULINO";
  /** Sarcopenia presente na triagem (provável, confirmada ou grave) */
  sarcopenia: boolean;
  duracaoMeses: number;
}

const DURACAO_PLANO = "Durante todo o plano";

export function modelosIntervencao(ctx: ContextoMulti): ModeloIntervencao[] {
  const preensao = ctx.sexo === "MASCULINO" ? P.preensaoCorteHomemKg : P.preensaoCorteMulherKg;
  return [
    // ── Nutricionista ──
    {
      codigo: "NUT_CALCIO",
      frente: "NUTRICIONISTA",
      categoria: "NUTRICAO",
      descricao: "Adequação da ingestão de cálcio, preferencialmente dietética",
      frequencia: "Diária",
      duracao: DURACAO_PLANO,
      criterioProgressao: "Ajustar fontes dietéticas a cada reavaliação; suplementar apenas se a meta dietética não for atingida",
      metas: [{ indicador: "Ingestão de cálcio", unidade: "mg/dia", operador: "ENTRE", valorAlvo: 1000, valorAlvoMax: 1200 }],
    },
    {
      codigo: "NUT_PROTEINA",
      frente: "NUTRICIONISTA",
      categoria: "NUTRICAO",
      descricao: ctx.sarcopenia
        ? "Ingestão proteica elevada para sarcopenia (confirmar função renal preservada), distribuída nas refeições"
        : "Adequação da ingestão proteica, distribuída nas refeições",
      frequencia: "Diária",
      duracao: DURACAO_PLANO,
      criterioProgressao: "Ajuste de calorias e distribuição proteica conforme bioimpedância e reavaliação",
      metas: [
        ctx.sarcopenia
          ? { indicador: "Ingestão proteica", unidade: "g/kg/dia", operador: "ENTRE", valorAlvo: 1.2, valorAlvoMax: 1.5 }
          : { indicador: "Ingestão proteica", unidade: "g/kg/dia", operador: "ENTRE", valorAlvo: 1.0, valorAlvoMax: 1.2 },
        { indicador: "Proteína por refeição", unidade: "g", operador: "ENTRE", valorAlvo: 25, valorAlvoMax: 30 },
      ],
    },
    {
      codigo: "NUT_VITD",
      frente: "NUTRICIONISTA",
      categoria: "SUPLEMENTACAO",
      descricao: "Suplementação de vitamina D conforme 25-OH-vitamina D",
      frequencia: "Conforme prescrição",
      duracao: DURACAO_PLANO,
      criterioProgressao: "Ajustar dose conforme 25-OH-vitamina D dos momentos de controle",
      metas: [{ indicador: "25-OH-vitamina D", unidade: "ng/mL", operador: "MAIOR_IGUAL", valorAlvo: null }],
    },
    {
      codigo: "NUT_PADRAO",
      frente: "NUTRICIONISTA",
      categoria: "NUTRICAO",
      descricao: "Orientação sobre sódio, cafeína, álcool e padrão alimentar anti-inflamatório",
      frequencia: "A cada consulta",
      duracao: DURACAO_PLANO,
      criterioProgressao: "Reforço das orientações nas reavaliações",
      metas: [{ indicador: "Adesão às orientações", unidade: "%", operador: "MAIOR_IGUAL", valorAlvo: null }],
    },
    // ── Fisioterapia ──
    {
      codigo: "FISIO_RESISTENCIA",
      frente: "FISIOTERAPEUTA",
      categoria: "FISIOTERAPIA",
      descricao: "Programa de exercícios de resistência progressiva",
      frequencia: "2–3x/semana",
      duracao: DURACAO_PLANO,
      criterioProgressao: "Progressão de carga quando o paciente completa as séries com boa técnica",
      metas: [
        { indicador: "Sentar-levantar 5x", unidade: "s", operador: "MENOR_IGUAL", valorAlvo: P.sentarLevantarAlteradoSeg },
        { indicador: "Força de preensão palmar", unidade: "kg", operador: "MAIOR_IGUAL", valorAlvo: preensao },
      ],
    },
    {
      codigo: "FISIO_EQUILIBRIO",
      frente: "FISIOTERAPEUTA",
      categoria: "FISIOTERAPIA",
      descricao: "Treino de equilíbrio e propriocepção",
      frequencia: "3x/semana",
      duracao: DURACAO_PLANO,
      criterioProgressao: "Progredir base de apoio e complexidade das tarefas",
      metas: [
        { indicador: "TUG", unidade: "s", operador: "MENOR_IGUAL", valorAlvo: P.tugAltoRiscoSeg },
        { indicador: "Apoio unipodal", unidade: "s", operador: "MAIOR_IGUAL", valorAlvo: null },
      ],
    },
    {
      codigo: "FISIO_QUEDAS",
      frente: "FISIOTERAPEUTA",
      categoria: "FISIOTERAPIA",
      descricao: "Treino de transferências e prevenção de quedas",
      frequencia: "Semanal",
      duracao: DURACAO_PLANO,
      criterioProgressao: "Progressão das transferências e adaptação do domicílio",
      metas: [{ indicador: "Quedas no período", unidade: "quedas", operador: "IGUAL", valorAlvo: 0 }],
    },
    {
      codigo: "FISIO_ANALGESIA",
      frente: "FISIOTERAPEUTA",
      categoria: "FISIOTERAPIA",
      descricao: "Terapia manual e analgesia",
      frequencia: "Conforme dor",
      duracao: "Enquanto houver dor limitante",
      criterioProgressao: "Reduzir frequência conforme melhora da dor",
      condicao: "Quando dor limitante",
      metas: [{ indicador: "Dor (EVA 0–10)", unidade: "pontos", operador: "MENOR_IGUAL", valorAlvo: null }],
    },
    // ── Educador físico ──
    {
      codigo: "EF_RESISTIDO",
      frente: "EDUCADOR_FISICO",
      categoria: "EXERCICIO",
      descricao: "Exercício resistido progressivo supervisionado, com progressão de carga documentada (séries, repetições, %1RM)",
      frequencia: "2–3x/semana",
      duracao: DURACAO_PLANO,
      criterioProgressao: "Aumento de %1RM, séries ou repetições conforme tolerância, registrado a cada sessão",
      metas: [
        { indicador: "Força de preensão palmar", unidade: "kg", operador: "MAIOR_IGUAL", valorAlvo: preensao },
        { indicador: "Sentar-levantar 5x", unidade: "s", operador: "MENOR_IGUAL", valorAlvo: P.sentarLevantarAlteradoSeg },
        { indicador: "Velocidade de marcha", unidade: "m/s", operador: "MAIOR_IGUAL", valorAlvo: P.velocidadeMarchaBaixaMs },
      ],
    },
    {
      codigo: "EF_AEROBICO",
      frente: "EDUCADOR_FISICO",
      categoria: "EXERCICIO",
      descricao: "Treino aeróbico de baixo impacto",
      frequencia: "Semanal",
      duracao: DURACAO_PLANO,
      criterioProgressao: "Progredir duração antes da intensidade",
      metas: [{ indicador: "Tempo de treino aeróbico", unidade: "min/semana", operador: "MAIOR_IGUAL", valorAlvo: null }],
    },
    // ── Médico ──
    {
      codigo: "MED_COORDENACAO",
      frente: "MEDICO",
      categoria: "FARMACOLOGIA",
      descricao: "Coordenação geral do plano, interpretação de DXA, laboratório e imagem e decisão terapêutica medicamentosa",
      frequencia: "Nas reavaliações médicas",
      duracao: DURACAO_PLANO,
      criterioProgressao: "Ajuste de conduta conforme marcadores, DXA e eventos adversos",
      metas: [
        { indicador: "Adesão ao plano", unidade: "%", operador: "MAIOR_IGUAL", valorAlvo: 80 },
        { indicador: "Novas fraturas", unidade: "fraturas", operador: "IGUAL", valorAlvo: 0 },
      ],
    },
  ];
}

// ───────────────────────────── Metas ─────────────────────────────

export type SituacaoMeta = "SEM_MEDICAO" | "ATINGIDA" | "NAO_ATINGIDA";

export function metaAtingida(meta: Pick<Meta, "operador" | "valorAlvo" | "valorAlvoMax">, valor: number): boolean {
  if (meta.valorAlvo == null) return false;
  switch (meta.operador) {
    case "MAIOR_IGUAL":
      return valor >= meta.valorAlvo;
    case "MENOR_IGUAL":
      return valor <= meta.valorAlvo;
    case "IGUAL":
      return valor === meta.valorAlvo;
    case "ENTRE":
      return valor >= meta.valorAlvo && valor <= (meta.valorAlvoMax ?? meta.valorAlvo);
  }
}

export function situacaoMeta(meta: Meta): SituacaoMeta {
  const ultima = ultimaMedicao(meta);
  if (!ultima) return "SEM_MEDICAO";
  return metaAtingida(meta, ultima.valor) ? "ATINGIDA" : "NAO_ATINGIDA";
}

export function ultimaMedicao(meta: Meta): Medicao | null {
  if (!meta.medicoes.length) return null;
  return [...meta.medicoes].sort((a, b) => a.data.localeCompare(b.data)).at(-1)!;
}

export function descreverAlvo(meta: Pick<Meta, "operador" | "valorAlvo" | "valorAlvoMax" | "unidade">): string {
  if (meta.valorAlvo == null) return "a definir";
  const n = (v: number) => v.toLocaleString("pt-BR");
  if (meta.operador === "ENTRE") return `${n(meta.valorAlvo)}–${n(meta.valorAlvoMax ?? meta.valorAlvo)} ${meta.unidade}`;
  return `${ROTULO_OPERADOR[meta.operador]} ${n(meta.valorAlvo)} ${meta.unidade}`;
}

/** Regra de segurança (seção 11): ingestão proteica < 0,8 g/kg/dia em paciente com sarcopenia. */
export const PROTEINA_MINIMA_SARCOPENIA = 0.8;

export function alertaProteina(meta: Pick<Meta, "indicador" | "unidade">, valor: number, sarcopenia: boolean): string | null {
  if (!sarcopenia || meta.unidade !== "g/kg/dia" || !/prote/i.test(meta.indicador)) return null;
  return valor < PROTEINA_MINIMA_SARCOPENIA
    ? `Ingestão proteica de ${valor.toLocaleString("pt-BR")} g/kg/dia, abaixo de ${PROTEINA_MINIMA_SARCOPENIA.toLocaleString("pt-BR")} g/kg/dia, em paciente com sarcopenia`
    : null;
}

// ───────────────────────────── Agenda ─────────────────────────────

export interface ItemAgenda {
  frente: Frente;
  descricao: string;
  diaDoPlano: number;
  dataPrevista: Date;
}

/** Reavaliações de todas as frentes que cabem na duração do plano (meses × 30 dias). */
export function gerarAgenda(dataInicio: Date, duracaoMeses: number): ItemAgenda[] {
  const limite = duracaoMeses * 30;
  const itens: ItemAgenda[] = [];
  for (const frente of Object.keys(DIAS_REAVALIACAO) as Frente[]) {
    for (const dia of DIAS_REAVALIACAO[frente]) {
      if (dia > limite) continue;
      const d = new Date(dataInicio);
      d.setDate(d.getDate() + dia);
      itens.push({ frente, descricao: DESCRICAO_REAVALIACAO[frente], diaDoPlano: dia, dataPrevista: d });
    }
  }
  return itens.sort((a, b) => a.diaDoPlano - b.diaDoPlano || a.frente.localeCompare(b.frente));
}
