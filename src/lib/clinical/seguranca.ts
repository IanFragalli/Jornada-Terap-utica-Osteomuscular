/**
 * Regras clínicas de segurança (seção 11) e regras do Módulo 4 (terapias medicamentosas).
 * Funções puras: o servidor sempre reavalia antes de gravar; a tela só pré-visualiza.
 * O sistema organiza e registra; a decisão terapêutica é sempre médica.
 */
import { situacaoPrazo, type StatusExame } from "./jornada-exames";

export type Via = "INJETAVEL" | "ORAL_MANIPULADO" | "VENOSA" | "OUTRA";
export type Classe = "ANTIRREABSORTIVA" | "ANABOLICA" | "SUPLEMENTO" | "HORMONAL" | "REGENERATIVA" | "ADJUVANTE_FISICO" | "OUTRA";

export const ROTULO_VIA: Record<Via, string> = {
  INJETAVEL: "Injetável (subcutânea / intramuscular)",
  ORAL_MANIPULADO: "Oral manipulada",
  VENOSA: "Intravenosa / infusão",
  OUTRA: "Outra",
};

export const ROTULO_CLASSE: Record<Classe, string> = {
  ANTIRREABSORTIVA: "Antirreabsortiva",
  ANABOLICA: "Anabólica",
  SUPLEMENTO: "Suplementação (vitamina D, cálcio, magnésio, K2, creatina…)",
  HORMONAL: "Terapia hormonal",
  REGENERATIVA: "Medicina regenerativa adjuvante",
  ADJUVANTE_FISICO: "Estimulação elétrica / ultrassom de baixa intensidade",
  OUTRA: "Outra",
};

/** Classes consideradas "terapia farmacológica" para o alerta de fratura sem tratamento. */
export const CLASSES_FARMACOLOGICAS: Classe[] = ["ANTIRREABSORTIVA", "ANABOLICA"];

/** Limiares da seção 11 (ESPECIFICACAO) */
export const LIMIARES = {
  calcioMinimoMgDl: 8.5, // bloquear antirreabsortiva se cálcio < 8,5 mg/dL
  vitDMinimaNgMl: 20, // bloquear antirreabsortiva se 25-OH-D < 20 ng/mL
  tfgeMinima: 30, // bloquear antirreabsortiva se TFGe < 30 (exceto indicação específica)
  dxaMesesAltoRisco: 24, // alertar se DXA não realizada em 24 meses em alto risco
} as const;

/**
 * VALIDADO_CLINICO: validade de um resultado de controle "antes de cada ciclo".
 * A especificação não fixa o prazo; validado pelo médico responsável: 90 dias.
 */
export const VALIDADE_EXAME_CONTROLE_DIAS: number | null = 90;

export interface ExameRegistro {
  id: string;
  codigo: string;
  nome: string;
  status: StatusExame;
  dataPrevista: Date | null;
  dataResultado: Date | null;
  valores: Record<string, number>;
}

export interface ValorUsado {
  codigo: string;
  chave: string;
  rotulo: string;
  valor: number;
  unidade: string;
  data: Date;
  exameId: string;
}

export interface Bloqueio {
  codigo: string;
  mensagem: string;
  /** Pode ser superado com justificativa médica ("exceto indicação específica") */
  superavel?: boolean;
}

export interface ResultadoSeguranca {
  bloqueios: Bloqueio[];
  alertas: string[];
  valoresUsados: ValorUsado[];
  examesObrigatorios: string[];
}

const DIA = 24 * 60 * 60 * 1000;

const PARAMETROS_LAB = {
  calcio: { codigo: "CALCIO", chave: "calcioTotal", rotulo: "Cálcio total", unidade: "mg/dL" },
  vitD: { codigo: "VIT_D_25", chave: "vitD25", rotulo: "25-OH-vitamina D", unidade: "ng/mL" },
  tfge: { codigo: "CREATININA_TFG", chave: "tfge", rotulo: "TFGe", unidade: "mL/min/1,73m²" },
} as const;

/** Exames cujo resultado é obrigatório antes de prescrever/aplicar, por via e classe. */
export function examesObrigatorios(via: Via, classe: Classe): string[] {
  const s = new Set<string>();
  if (classe === "ANTIRREABSORTIVA") ["CALCIO", "VIT_D_25", "CREATININA_TFG"].forEach((c) => s.add(c));
  if (via === "INJETAVEL") ["CALCIO", "VIT_D_25", "CREATININA_TFG"].forEach((c) => s.add(c)); // "antes de cada ciclo"
  if (via === "VENOSA") ["CALCIO", "CREATININA_TFG"].forEach((c) => s.add(c)); // checklist pré-infusão
  return Array.from(s);
}

/** Resultado laudado mais recente de um parâmetro. */
export function ultimoValor(exames: ExameRegistro[], codigo: string, chave: string): { valor: number; data: Date; exameId: string } | null {
  const candidatos = exames
    .filter((e) => e.codigo === codigo && e.status === "LAUDADO" && e.dataResultado && typeof e.valores?.[chave] === "number")
    .sort((a, b) => b.dataResultado!.getTime() - a.dataResultado!.getTime());
  const e = candidatos[0];
  return e ? { valor: e.valores[chave], data: e.dataResultado!, exameId: e.id } : null;
}

const fmt = (n: number) => n.toLocaleString("pt-BR");

export interface EntradaSeguranca {
  via: Via;
  classe: Classe;
  exames: ExameRegistro[];
  hoje: Date;
  /** Justificativa de "indicação específica" para TFGe < 30 */
  justificativaTfge?: string | null;
}

/**
 * Bloqueios por exames: resultados obrigatórios presentes, exames de controle vencidos
 * e limiares de cálcio, vitamina D e TFGe para antirreabsortivos.
 */
export function avaliarSegurancaExames(e: EntradaSeguranca): ResultadoSeguranca {
  const bloqueios: Bloqueio[] = [];
  const alertas: string[] = [];
  const valoresUsados: ValorUsado[] = [];
  const obrigatorios = examesObrigatorios(e.via, e.classe);

  // 1) Exames obrigatórios vencidos (seção 7: bloquear prescrição se exames obrigatórios estiverem vencidos)
  const vencidos = e.exames.filter((x) => obrigatorios.includes(x.codigo) && situacaoPrazo(x, e.hoje) === "VENCIDO");
  for (const v of vencidos)
    bloqueios.push({ codigo: "EXAME_VENCIDO", mensagem: `Exame obrigatório vencido: ${v.nome} (previsto para ${v.dataPrevista!.toLocaleDateString("pt-BR", { timeZone: "UTC" })})` });

  // 2) Resultado obrigatório presente (e dentro da validade, se definida)
  const lab = Object.values(PARAMETROS_LAB).filter((p) => obrigatorios.includes(p.codigo));
  const valores: Partial<Record<keyof typeof PARAMETROS_LAB, number>> = {};
  for (const [nome, p] of Object.entries(PARAMETROS_LAB) as [keyof typeof PARAMETROS_LAB, (typeof PARAMETROS_LAB)[keyof typeof PARAMETROS_LAB]][]) {
    if (!lab.includes(p)) continue;
    const u = ultimoValor(e.exames, p.codigo, p.chave);
    if (!u) {
      bloqueios.push({ codigo: "SEM_RESULTADO", mensagem: `Sem resultado laudado de ${p.rotulo}: obrigatório para esta prescrição` });
      continue;
    }
    if (VALIDADE_EXAME_CONTROLE_DIAS != null && (e.hoje.getTime() - u.data.getTime()) / DIA > VALIDADE_EXAME_CONTROLE_DIAS) {
      bloqueios.push({ codigo: "RESULTADO_ANTIGO", mensagem: `${p.rotulo} de ${u.data.toLocaleDateString("pt-BR", { timeZone: "UTC" })} fora da validade de ${VALIDADE_EXAME_CONTROLE_DIAS} dias` });
    }
    valores[nome] = u.valor;
    valoresUsados.push({ codigo: p.codigo, chave: p.chave, rotulo: p.rotulo, valor: u.valor, unidade: p.unidade, data: u.data, exameId: u.exameId });
  }

  // 3) Limiares da seção 11
  if (e.classe === "ANTIRREABSORTIVA") {
    if (valores.calcio != null && valores.calcio < LIMIARES.calcioMinimoMgDl)
      bloqueios.push({ codigo: "HIPOCALCEMIA", mensagem: `Cálcio sérico ${fmt(valores.calcio)} mg/dL < ${fmt(LIMIARES.calcioMinimoMgDl)}: corrigir hipocalcemia antes de terapia antirreabsortiva` });
    if (valores.vitD != null && valores.vitD < LIMIARES.vitDMinimaNgMl)
      bloqueios.push({ codigo: "VITAMINA_D_BAIXA", mensagem: `25-OH-vitamina D ${fmt(valores.vitD)} ng/mL < ${LIMIARES.vitDMinimaNgMl}: corrigir antes de terapia antirreabsortiva` });
    if (valores.tfge != null && valores.tfge < LIMIARES.tfgeMinima) {
      if (e.justificativaTfge?.trim()) alertas.push(`TFGe ${fmt(valores.tfge)} < ${LIMIARES.tfgeMinima}: prescrição mantida por indicação específica (${e.justificativaTfge.trim()})`);
      else bloqueios.push({ codigo: "TFGE_BAIXA", superavel: true, mensagem: `TFGe ${fmt(valores.tfge)} mL/min/1,73m² < ${LIMIARES.tfgeMinima}: bloqueado, exceto indicação específica justificada` });
    }
  } else if (e.via === "INJETAVEL" || e.via === "VENOSA") {
    // Alertas de contraindicação (Módulo 4) para injetáveis/infusões não antirreabsortivas
    if (valores.calcio != null && valores.calcio < LIMIARES.calcioMinimoMgDl) alertas.push(`Hipocalcemia: cálcio ${fmt(valores.calcio)} mg/dL`);
    if (valores.tfge != null && valores.tfge < LIMIARES.tfgeMinima) alertas.push(`Clearance reduzido: TFGe ${fmt(valores.tfge)}`);
  }

  return { bloqueios, alertas, valoresUsados, examesObrigatorios: obrigatorios };
}

// ─────────────── Contraindicações verificadas e checklist pré-infusão ───────────────

export interface ItemChecklist {
  codigo: string;
  texto: string;
}

/** Contraindicações que precisam ser verificadas (Módulo 4), por via. */
export function contraindicacoesAVerificar(via: Via, sexo: "FEMININO" | "MASCULINO"): ItemChecklist[] {
  const base: ItemChecklist[] = [
    { codigo: "ALERGIA", texto: "Alergias e reações prévias ao princípio ativo verificadas" },
    { codigo: "INTERACOES", texto: "Interações com medicamentos em uso verificadas" },
  ];
  if (via === "INJETAVEL" || via === "VENOSA") {
    base.push({ codigo: "HIPOCALCEMIA", texto: "Hipocalcemia descartada" }, { codigo: "CLEARANCE", texto: "Clearance renal adequado verificado" });
    if (sexo === "FEMININO") base.push({ codigo: "GESTACAO", texto: "Gestação descartada" });
  }
  return base;
}

/** Checklist pré-infusão obrigatório (Módulo 4). */
export const CHECKLIST_PRE_INFUSAO: ItemChecklist[] = [
  { codigo: "CALCIO", texto: "Cálcio sérico verificado e adequado" },
  { codigo: "RENAL", texto: "Função renal verificada e adequada" },
  { codigo: "HIDRATACAO", texto: "Hidratação adequada confirmada" },
  { codigo: "SINAIS_VITAIS", texto: "Sinais vitais pré-infusão registrados" },
];

export function itensPendentes(itens: ItemChecklist[], marcados: string[]): ItemChecklist[] {
  return itens.filter((i) => !marcados.includes(i.codigo));
}

/** Termo de consentimento obrigatório antes de terapia injetável ou venosa (seção 11). */
export function exigeConsentimento(via: Via): boolean {
  return via === "INJETAVEL" || via === "VENOSA";
}

// ───────────────────── Alertas do paciente (seção 11) ─────────────────────

/**
 * VALIDADO_CLINICO: medicamentos com interação conhecida com suplementação de cálcio.
 * Lista de referência para alerta (não bloqueia), validada pelo médico responsável.
 */
export const INTERACOES_CALCIO: { termo: RegExp; nome: string }[] = [
  { termo: /levotiroxina|puran|synthroid|euthyrox/i, nome: "levotiroxina" },
  { termo: /alendronato|risedronato|ibandronato/i, nome: "bisfosfonato oral" },
  { termo: /ciprofloxacino|levofloxacino|moxifloxacino|norfloxacino|quinolona/i, nome: "quinolona" },
  { termo: /tetraciclina|doxiciclina|minociclina/i, nome: "tetraciclina" },
  { termo: /sulfato ferroso|ferro oral|\bferro\b/i, nome: "ferro oral" },
  { termo: /hidroclorotiazida|clortalidona|indapamida|tiaz/i, nome: "diurético tiazídico" },
  { termo: /digoxina/i, nome: "digoxina" },
];

const CALCIO_TERMO = /c[aá]lcio|carbonato de c|citrato de c/i;

export interface EntradaAlertas {
  fraturasFragilidade: number;
  risco: "BAIXO" | "MODERADO" | "ALTO" | "MUITO_ALTO" | null;
  prescricoesAtivas: { principioAtivo: string; classe: Classe }[];
  medicamentosEmUso: string[];
  exames: ExameRegistro[];
  hoje: Date;
}

export function alertasPaciente(e: EntradaAlertas): string[] {
  const alertas: string[] = [];

  if (e.fraturasFragilidade > 0 && !e.prescricoesAtivas.some((p) => CLASSES_FARMACOLOGICAS.includes(p.classe)))
    alertas.push("Paciente com fratura por fragilidade prévia sem terapia farmacológica (antirreabsortiva ou anabólica) ativa");

  if (e.risco === "ALTO" || e.risco === "MUITO_ALTO") {
    const dxa = e.exames
      .filter((x) => x.codigo === "DXA_COLUNA_FEMUR" && x.status === "LAUDADO" && x.dataResultado)
      .sort((a, b) => b.dataResultado!.getTime() - a.dataResultado!.getTime())[0];
    const limite = new Date(e.hoje);
    limite.setMonth(limite.getMonth() - LIMIARES.dxaMesesAltoRisco);
    if (!dxa || dxa.dataResultado! < limite)
      alertas.push(`Paciente de alto risco sem DXA nos últimos ${LIMIARES.dxaMesesAltoRisco} meses${dxa ? ` (última: ${dxa.dataResultado!.toLocaleDateString("pt-BR", { timeZone: "UTC" })})` : ""}`);
  }

  const usaCalcio = e.prescricoesAtivas.some((p) => CALCIO_TERMO.test(p.principioAtivo)) || e.medicamentosEmUso.some((m) => CALCIO_TERMO.test(m));
  if (usaCalcio) {
    const outros = [...e.medicamentosEmUso, ...e.prescricoesAtivas.map((p) => p.principioAtivo)].filter((m) => !CALCIO_TERMO.test(m));
    const achados = new Set<string>();
    for (const m of outros) for (const i of INTERACOES_CALCIO) if (i.termo.test(m)) achados.add(i.nome);
    if (achados.size) alertas.push(`Possível interação da suplementação de cálcio com: ${Array.from(achados).join(", ")}. Revisar horários e necessidade`);
  }

  return alertas;
}
