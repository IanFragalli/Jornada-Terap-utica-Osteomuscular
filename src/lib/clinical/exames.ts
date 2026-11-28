/**
 * Catálogo de exames por momento da jornada (Módulo 2 da especificação).
 * Nesta etapa a triagem usa o BASELINE; os demais momentos ficam no catálogo
 * para o módulo de exames (etapa 3 da ordem de implementação).
 */
import type { ResultadoTriagem } from "@/lib/triage/engine";
import type { DoencaOssea } from "@/lib/triage/schema";

export type TipoExame = "DENSITOMETRIA" | "LABORATORIAL" | "IMAGEM" | "FUNCIONAL";
export type Momento = "BASELINE" | "M3" | "M6" | "M9" | "M12";

export interface ExameCatalogo {
  codigo: string;
  nome: string;
  tipo: TipoExame;
  justificativaPadrao: string;
  /** Condição da especificação ("casos selecionados", "quando sintomático"...) */
  condicao?: string;
}

export interface ContextoSugestao {
  sexo: "FEMININO" | "MASCULINO";
  imc: number;
  doencasOsseas: string[];
  resultado: ResultadoTriagem;
}

export interface ExameSugerido extends ExameCatalogo {
  preSelecionado: boolean;
  motivoSelecao: string;
}

const tem = (ctx: ContextoSugestao, d: DoencaOssea) => ctx.doencasOsseas.includes(d);

type Regra = ExameCatalogo & {
  aplica?: (ctx: ContextoSugestao) => boolean; // se falso, o exame não aparece (ex.: sexo)
  seleciona?: (ctx: ContextoSugestao) => boolean | string; // padrão: selecionado
};

const BASELINE: Regra[] = [
  // Densitometria
  { codigo: "DXA_COLUNA_FEMUR", nome: "DXA coluna lombar (L1–L4) e fêmur proximal (colo, trocanter, fêmur total)", tipo: "DENSITOMETRIA", justificativaPadrao: "Diagnóstico densitométrico e baseline de DMO antes de iniciar terapia" },
  {
    codigo: "DXA_ANTEBRACO",
    nome: "DXA antebraço (rádio 33%)",
    tipo: "DENSITOMETRIA",
    justificativaPadrao: "Coluna/fêmur potencialmente não interpretáveis",
    condicao: "Quando coluna/fêmur não interpretáveis (obesidade, artrose, cirurgia, hiperparatireoidismo)",
    seleciona: (c) =>
      tem(c, "HIPERPARATIREOIDISMO") ? "Hiperparatireoidismo informado" : c.imc >= 30 ? `IMC ${c.imc} (obesidade)` : false,
  },
  { codigo: "DXA_VFA", nome: "VFA — avaliação vertebral por imagem", tipo: "DENSITOMETRIA", justificativaPadrao: "Rastreio de fraturas vertebrais morfométricas", condicao: "Quando disponível", seleciona: () => false },
  {
    codigo: "DXA_COMPOSICAO",
    nome: "Composição corporal por DXA (massa muscular apendicular — ASM)",
    tipo: "DENSITOMETRIA",
    justificativaPadrao: "Quantificação de massa muscular apendicular para diagnóstico de sarcopenia",
    condicao: "Quando possível",
    seleciona: (c) => (c.resultado.sarcopenia.status !== "AUSENTE" ? "Achados de sarcopenia na triagem" : false),
  },
  // Laboratório
  { codigo: "HEMOGRAMA", nome: "Hemograma completo", tipo: "LABORATORIAL", justificativaPadrao: "Avaliação basal e rastreio de causas secundárias" },
  { codigo: "CALCIO", nome: "Cálcio total e iônico", tipo: "LABORATORIAL", justificativaPadrao: "Segurança antes de terapia antirreabsortiva (bloqueio se < 8,5 mg/dL)" },
  { codigo: "FOSFORO", nome: "Fósforo", tipo: "LABORATORIAL", justificativaPadrao: "Metabolismo mineral" },
  { codigo: "MAGNESIO", nome: "Magnésio", tipo: "LABORATORIAL", justificativaPadrao: "Metabolismo mineral" },
  { codigo: "VIT_D_25", nome: "25-OH-vitamina D", tipo: "LABORATORIAL", justificativaPadrao: "Guiar suplementação; segurança antes de antirreabsortivo (bloqueio se < 20 ng/mL)" },
  { codigo: "PTH", nome: "PTH intacto", tipo: "LABORATORIAL", justificativaPadrao: "Rastreio de hiperparatireoidismo primário/secundário" },
  { codigo: "CREATININA_TFG", nome: "Creatinina + TFGe (CKD-EPI)", tipo: "LABORATORIAL", justificativaPadrao: "Função renal: segurança terapêutica (bloqueio de antirreabsortivo se TFGe < 30)" },
  { codigo: "FA_TOTAL_OSSEA", nome: "Fosfatase alcalina total e óssea", tipo: "LABORATORIAL", justificativaPadrao: "Marcador de formação óssea e rastreio de doença osteometabólica" },
  { codigo: "TSH_T4L", nome: "TSH e T4 livre", tipo: "LABORATORIAL", justificativaPadrao: "Rastreio de hipertireoidismo como causa secundária" },
  { codigo: "TESTOSTERONA", nome: "Testosterona total e livre", tipo: "LABORATORIAL", justificativaPadrao: "Rastreio de hipogonadismo como causa secundária", aplica: (c) => c.sexo === "MASCULINO" },
  { codigo: "ESTRADIOL", nome: "Estradiol", tipo: "LABORATORIAL", justificativaPadrao: "Avaliação do status estrogênico", aplica: (c) => c.sexo === "FEMININO" },
  { codigo: "ALBUMINA_PT", nome: "Albumina e proteína total", tipo: "LABORATORIAL", justificativaPadrao: "Estado nutricional e correção do cálcio" },
  { codigo: "PCR_US", nome: "PCR ultrassensível", tipo: "LABORATORIAL", justificativaPadrao: "Atividade inflamatória sistêmica" },
  { codigo: "CTX", nome: "CTX (telopeptídeo C-terminal do colágeno tipo I)", tipo: "LABORATORIAL", justificativaPadrao: "Marcador de reabsorção: baseline para avaliar resposta terapêutica" },
  { codigo: "P1NP", nome: "P1NP (propeptídeo N-terminal do procolágeno tipo 1)", tipo: "LABORATORIAL", justificativaPadrao: "Marcador de formação: baseline para avaliar resposta terapêutica" },
  { codigo: "B12_FOLATO", nome: "Vitamina B12 e ácido fólico", tipo: "LABORATORIAL", justificativaPadrao: "Rastreio de deficiências nutricionais" },
  {
    codigo: "SOROLOGIAS",
    nome: "Sorologia para hepatites e HIV",
    tipo: "LABORATORIAL",
    justificativaPadrao: "Antes de terapia imunossupressora",
    condicao: "Antes de terapia imunossupressora, se aplicável",
    seleciona: () => false,
  },
  {
    codigo: "ELETROFORESE",
    nome: "Eletroforese de proteínas",
    tipo: "LABORATORIAL",
    justificativaPadrao: "Rastreio de mieloma",
    condicao: "Casos selecionados",
    seleciona: (c) => (tem(c, "NEOPLASIA") ? "Neoplasia informada" : false),
  },
  { codigo: "CALCIURIA_24H", nome: "Calciúria de 24h", tipo: "LABORATORIAL", justificativaPadrao: "Avaliar hipercalciúria antes de terapia" },
  { codigo: "VIT_D_125", nome: "1,25-OH-vitamina D", tipo: "LABORATORIAL", justificativaPadrao: "Investigação de distúrbio do metabolismo da vitamina D", condicao: "Casos selecionados", seleciona: (c) => (tem(c, "DRC") ? "DRC informada" : false) },
  // Imagem
  { codigo: "RX_COLUNA_TL", nome: "Radiografia de coluna toracolombar", tipo: "IMAGEM", justificativaPadrao: "Avaliação de fraturas vertebrais" },
  { codigo: "RX_QUADRIL_PUNHO", nome: "Radiografia de quadril e punho", tipo: "IMAGEM", justificativaPadrao: "Investigação de sintomas localizados", condicao: "Quando sintomáticos", seleciona: () => false },
  { codigo: "USG_TIREOIDE_PARA", nome: "Ultrassonografia de tireoide e paratireoides", tipo: "IMAGEM", justificativaPadrao: "Investigação de alteração laboratorial", condicao: "Se alteração laboratorial", seleciona: (c) => (tem(c, "HIPERPARATIREOIDISMO") || tem(c, "HIPERTIREOIDISMO") ? "Doença tireoidiana/paratireoidiana informada" : false) },
  { codigo: "TC_RM_COLUNA", nome: "TC ou RM de coluna", tipo: "IMAGEM", justificativaPadrao: "Suspeita de fratura aguda ou compressão medular", condicao: "Suspeita de fratura aguda ou compressão medular", seleciona: () => false },
  // Funcional
  { codigo: "BIOIMPEDANCIA", nome: "Bioimpedância (massa muscular, gordura visceral)", tipo: "FUNCIONAL", justificativaPadrao: "Baseline de composição corporal" },
  { codigo: "FUNCIONAL_BASELINE", nome: "Preensão palmar, TUG e velocidade de marcha (registro baseline)", tipo: "FUNCIONAL", justificativaPadrao: "Baseline funcional para metas e reavaliações" },
];

export const CATALOGO_POR_MOMENTO: Record<Momento, ExameCatalogo[]> = {
  BASELINE: BASELINE.map(({ aplica: _a, seleciona: _s, ...e }) => e),
  M3: [
    { codigo: "CALCIO", nome: "Cálcio", tipo: "LABORATORIAL", justificativaPadrao: "Ajuste de suplementação" },
    { codigo: "VIT_D_25", nome: "25-OH-vitamina D", tipo: "LABORATORIAL", justificativaPadrao: "Ajuste de suplementação" },
    { codigo: "PTH", nome: "PTH", tipo: "LABORATORIAL", justificativaPadrao: "Ajuste de suplementação" },
    { codigo: "CREATININA_TFG", nome: "Creatinina + TFGe", tipo: "LABORATORIAL", justificativaPadrao: "Segurança renal" },
    { codigo: "CTX", nome: "CTX", tipo: "LABORATORIAL", justificativaPadrao: "Resposta precoce à terapia" },
    { codigo: "P1NP", nome: "P1NP", tipo: "LABORATORIAL", justificativaPadrao: "Resposta precoce à terapia" },
    { codigo: "FUNCIONAL_REAVAL", nome: "Reavaliação funcional: preensão, TUG, sentar-levantar", tipo: "FUNCIONAL", justificativaPadrao: "Evolução funcional em 3 meses" },
  ],
  M6: [
    { codigo: "CALCIO", nome: "Cálcio", tipo: "LABORATORIAL", justificativaPadrao: "Controle" },
    { codigo: "VIT_D_25", nome: "25-OH-vitamina D", tipo: "LABORATORIAL", justificativaPadrao: "Controle" },
    { codigo: "PTH", nome: "PTH", tipo: "LABORATORIAL", justificativaPadrao: "Controle" },
    { codigo: "FA_OSSEA", nome: "Fosfatase alcalina óssea", tipo: "LABORATORIAL", justificativaPadrao: "Controle" },
    { codigo: "CTX", nome: "CTX", tipo: "LABORATORIAL", justificativaPadrao: "Comparar com baseline e 3 meses" },
    { codigo: "P1NP", nome: "P1NP", tipo: "LABORATORIAL", justificativaPadrao: "Comparar com baseline e 3 meses" },
    { codigo: "BIOIMPEDANCIA", nome: "Bioimpedância", tipo: "FUNCIONAL", justificativaPadrao: "Ganho de massa muscular" },
    { codigo: "FUNCIONAL_COMPLETO", nome: "Reavaliação funcional completa", tipo: "FUNCIONAL", justificativaPadrao: "Evolução funcional em 6 meses" },
    { codigo: "DXA_COLUNA_FEMUR", nome: "DXA", tipo: "DENSITOMETRIA", justificativaPadrao: "Mudança terapêutica relevante ou suspeita de perda acelerada", condicao: "Se mudança terapêutica relevante ou suspeita de perda acelerada" },
  ],
  M9: [
    { codigo: "CALCIO", nome: "Cálcio", tipo: "LABORATORIAL", justificativaPadrao: "Controle" },
    { codigo: "VIT_D_25", nome: "25-OH-vitamina D", tipo: "LABORATORIAL", justificativaPadrao: "Controle" },
    { codigo: "PTH", nome: "PTH", tipo: "LABORATORIAL", justificativaPadrao: "Controle" },
    { codigo: "CREATININA_TFG", nome: "Creatinina + TFGe", tipo: "LABORATORIAL", justificativaPadrao: "Segurança renal" },
    { codigo: "FUNCIONAL_REAVAL", nome: "Reavaliação funcional e de adesão", tipo: "FUNCIONAL", justificativaPadrao: "Revisão de necessidade de manutenção" },
  ],
  M12: [
    { codigo: "DXA_COLUNA_FEMUR", nome: "DXA completa (coluna, fêmur, antebraço se indicado)", tipo: "DENSITOMETRIA", justificativaPadrao: "Avaliação de resposta em 12 meses" },
    { codigo: "LAB_COMPLETO", nome: "Laboratório completo de controle", tipo: "LABORATORIAL", justificativaPadrao: "Controle anual" },
    { codigo: "CTX", nome: "CTX", tipo: "LABORATORIAL", justificativaPadrao: "Resposta terapêutica" },
    { codigo: "P1NP", nome: "P1NP", tipo: "LABORATORIAL", justificativaPadrao: "Resposta terapêutica" },
    { codigo: "BIOIMPEDANCIA", nome: "Bioimpedância", tipo: "FUNCIONAL", justificativaPadrao: "Composição corporal em 12 meses" },
    { codigo: "FUNCIONAL_COMPLETO", nome: "Avaliação funcional completa", tipo: "FUNCIONAL", justificativaPadrao: "Evolução funcional em 12 meses" },
    { codigo: "RX_COLUNA_TL", nome: "Radiografia de coluna", tipo: "IMAGEM", justificativaPadrao: "Nova dor ou perda de altura", condicao: "Se nova dor ou perda de altura" },
  ],
};

/** Gera a lista de exames baseline sugeridos ao final da triagem. */
export function sugerirExamesBaseline(ctx: ContextoSugestao): ExameSugerido[] {
  return BASELINE.filter((r) => !r.aplica || r.aplica(ctx)).map(({ aplica: _a, seleciona, ...e }) => {
    const sel = seleciona ? seleciona(ctx) : true;
    const preSelecionado = sel !== false;
    const motivoSelecao = typeof sel === "string" ? sel : preSelecionado ? "Baseline padrão da jornada" : e.condicao ?? "Opcional";
    return { ...e, preSelecionado, motivoSelecao };
  });
}

export function exameBaselinePorCodigo(codigo: string): ExameCatalogo | undefined {
  return CATALOGO_POR_MOMENTO.BASELINE.find((e) => e.codigo === codigo);
}
