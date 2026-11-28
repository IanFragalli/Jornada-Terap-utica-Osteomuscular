/**
 * Regras do Módulo 2 (solicitação de exames por momento da jornada).
 * Funções puras: testáveis e usadas tanto no servidor quanto na interface.
 */
import { CATALOGO_POR_MOMENTO, sugerirExamesBaseline, type ContextoSugestao, type ExameSugerido, type Momento } from "./exames";

export const MOMENTOS: Momento[] = ["BASELINE", "M3", "M6", "M9", "M12"];

export const MESES_MOMENTO: Record<Momento, number> = { BASELINE: 0, M3: 3, M6: 6, M9: 9, M12: 12 };

export const ROTULO_MOMENTO: Record<Momento | "PREVENTIVO", string> = {
  BASELINE: "Baseline",
  M3: "3 meses",
  M6: "6 meses",
  M9: "9 meses",
  M12: "12 meses",
  PREVENTIVO: "Plano preventivo",
};

/** Momentos de controle que cabem em um plano de N meses (3–12). */
export function momentosParaDuracao(duracaoMeses: number): Momento[] {
  if (duracaoMeses < 3 || duracaoMeses > 12) throw new Error("Duração do plano deve ser de 3 a 12 meses");
  return MOMENTOS.filter((m) => MESES_MOMENTO[m] <= duracaoMeses);
}

/** Data prevista de um momento a partir da data de início (âncora) da jornada. */
export function dataPrevistaMomento(inicio: Date, momento: Momento): Date {
  const d = new Date(inicio);
  const dia = d.getDate();
  d.setMonth(d.getMonth() + MESES_MOMENTO[momento]);
  // 31/jan + 1 mês não pode virar março: volta para o último dia do mês correto
  if (d.getDate() !== dia) d.setDate(0);
  return d;
}

/** Exames sugeridos para qualquer momento. Itens condicionais vêm desmarcados. */
export function sugerirExamesMomento(momento: Momento, ctx: ContextoSugestao): ExameSugerido[] {
  if (momento === "BASELINE") return sugerirExamesBaseline(ctx);
  return CATALOGO_POR_MOMENTO[momento].map((e) => ({
    ...e,
    preSelecionado: !e.condicao,
    motivoSelecao: e.condicao ?? `Controle de ${ROTULO_MOMENTO[momento]} da jornada`,
  }));
}

export function exameDoMomento(momento: Momento, codigo: string) {
  return CATALOGO_POR_MOMENTO[momento].find((e) => e.codigo === codigo);
}

// ───────────────────────────── Prazos ─────────────────────────────

export type StatusExame = "PENDENTE" | "COLETADO" | "LAUDADO";
export type SituacaoPrazo = "CONCLUIDO" | "VENCIDO" | "PROXIMO" | "NO_PRAZO" | "SEM_PRAZO";

/** Janela, em dias, para avisar que um exame está para vencer. */
export const DIAS_AVISO_PROXIMO = 15;

const DIA_MS = 24 * 60 * 60 * 1000;
const inicioDoDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * Exame vencido: ainda sem laudo e com data prevista anterior a hoje.
 * Exame laudado nunca está vencido; exame sem data prevista não tem prazo.
 */
export function situacaoPrazo(e: { status: StatusExame; dataPrevista: Date | null }, hoje: Date): SituacaoPrazo {
  if (e.status === "LAUDADO") return "CONCLUIDO";
  if (!e.dataPrevista) return "SEM_PRAZO";
  const dias = Math.round((inicioDoDia(e.dataPrevista).getTime() - inicioDoDia(hoje).getTime()) / DIA_MS);
  if (dias < 0) return "VENCIDO";
  if (dias <= DIAS_AVISO_PROXIMO) return "PROXIMO";
  return "NO_PRAZO";
}

export function diasDeAtraso(dataPrevista: Date, hoje: Date): number {
  return Math.max(0, Math.round((inicioDoDia(hoje).getTime() - inicioDoDia(dataPrevista).getTime()) / DIA_MS));
}

// ──────────────────────── Resultados estruturados ────────────────────────

export interface CampoResultado {
  chave: string;
  rotulo: string;
  unidade: string;
}

/**
 * Campos estruturados por exame. São os valores que as regras de segurança
 * (seção 11) e os gráficos de evolução vão ler. Demais exames: laudo em texto.
 */
export const CAMPOS_RESULTADO: Record<string, CampoResultado[]> = {
  CALCIO: [
    { chave: "calcioTotal", rotulo: "Cálcio total", unidade: "mg/dL" },
    { chave: "calcioIonico", rotulo: "Cálcio iônico", unidade: "mmol/L" },
  ],
  VIT_D_25: [{ chave: "vitD25", rotulo: "25-OH-vitamina D", unidade: "ng/mL" }],
  PTH: [{ chave: "pth", rotulo: "PTH intacto", unidade: "pg/mL" }],
  CREATININA_TFG: [
    { chave: "creatinina", rotulo: "Creatinina", unidade: "mg/dL" },
    { chave: "tfge", rotulo: "TFGe (CKD-EPI)", unidade: "mL/min/1,73m²" },
  ],
  FOSFORO: [{ chave: "fosforo", rotulo: "Fósforo", unidade: "mg/dL" }],
  MAGNESIO: [{ chave: "magnesio", rotulo: "Magnésio", unidade: "mg/dL" }],
  FA_TOTAL_OSSEA: [
    { chave: "faTotal", rotulo: "Fosfatase alcalina total", unidade: "U/L" },
    { chave: "faOssea", rotulo: "Fosfatase alcalina óssea", unidade: "µg/L" },
  ],
  FA_OSSEA: [{ chave: "faOssea", rotulo: "Fosfatase alcalina óssea", unidade: "µg/L" }],
  CTX: [{ chave: "ctx", rotulo: "CTX", unidade: "pg/mL" }],
  P1NP: [{ chave: "p1np", rotulo: "P1NP", unidade: "ng/mL" }],
  ALBUMINA_PT: [
    { chave: "albumina", rotulo: "Albumina", unidade: "g/dL" },
    { chave: "proteinaTotal", rotulo: "Proteína total", unidade: "g/dL" },
  ],
  CALCIURIA_24H: [{ chave: "calciuria24h", rotulo: "Calciúria 24h", unidade: "mg/24h" }],
  DXA_COLUNA_FEMUR: [
    { chave: "tScoreColuna", rotulo: "T-score coluna L1–L4", unidade: "DP" },
    { chave: "tScoreColo", rotulo: "T-score colo femoral", unidade: "DP" },
    { chave: "tScoreFemurTotal", rotulo: "T-score fêmur total", unidade: "DP" },
    { chave: "dmoColuna", rotulo: "DMO coluna", unidade: "g/cm²" },
    { chave: "dmoFemurTotal", rotulo: "DMO fêmur total", unidade: "g/cm²" },
  ],
  DXA_ANTEBRACO: [{ chave: "tScoreRadio33", rotulo: "T-score rádio 33%", unidade: "DP" }],
  DXA_COMPOSICAO: [{ chave: "asm", rotulo: "Massa muscular apendicular (ASM)", unidade: "kg" }],
  BIOIMPEDANCIA: [
    { chave: "massaMuscular", rotulo: "Massa muscular", unidade: "kg" },
    { chave: "gorduraVisceral", rotulo: "Gordura visceral", unidade: "nível" },
  ],
  FUNCIONAL_BASELINE: [
    { chave: "preensaoKg", rotulo: "Preensão palmar", unidade: "kg" },
    { chave: "tugSeg", rotulo: "TUG", unidade: "s" },
    { chave: "velocidadeMarchaMs", rotulo: "Velocidade de marcha", unidade: "m/s" },
  ],
  FUNCIONAL_REAVAL: [
    { chave: "preensaoKg", rotulo: "Preensão palmar", unidade: "kg" },
    { chave: "tugSeg", rotulo: "TUG", unidade: "s" },
    { chave: "sentarLevantar5xSeg", rotulo: "Sentar-levantar 5x", unidade: "s" },
  ],
  FUNCIONAL_COMPLETO: [
    { chave: "preensaoKg", rotulo: "Preensão palmar", unidade: "kg" },
    { chave: "tugSeg", rotulo: "TUG", unidade: "s" },
    { chave: "sentarLevantar5xSeg", rotulo: "Sentar-levantar 5x", unidade: "s" },
    { chave: "velocidadeMarchaMs", rotulo: "Velocidade de marcha", unidade: "m/s" },
    { chave: "circPanturrilhaCm", rotulo: "Circunferência de panturrilha", unidade: "cm" },
  ],
};

export interface ResultadoExame {
  valores: Record<string, number>;
  laudo?: string;
}

/**
 * Valores numéricos de um resultado gravado. O formato canônico é { valores, laudo };
 * registros antigos com os valores na raiz também são aceitos.
 * Fonte única para segurança, evolução, renovação e relatórios.
 */
export function valoresResultado(resultado: unknown): Record<string, number> | null {
  if (!resultado || typeof resultado !== "object") return null;
  const r = resultado as Record<string, unknown>;
  const base = r.valores && typeof r.valores === "object" ? (r.valores as Record<string, unknown>) : r;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(base)) if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
  return Object.keys(out).length ? out : null;
}
