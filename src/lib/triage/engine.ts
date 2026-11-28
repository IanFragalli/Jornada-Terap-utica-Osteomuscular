/**
 * Motor de regras da triagem (Módulo 1, Etapas 1–5).
 * Função pura: mesmo resultado no navegador (pré-visualização) e no servidor (gravação).
 * Resultado é SEMPRE uma sugestão com justificativa; a decisão é do profissional.
 */
import { PARAMETROS as P } from "@/lib/clinical/parametros";
import { DOENCAS_OSSEAS, type PacienteTriagem, type TriagemInput } from "./schema";

export type RiskLevel = "BAIXO" | "MODERADO" | "ALTO" | "MUITO_ALTO";
export type Abordagem = "A" | "B" | "C";
export type StatusFrax = "ABAIXO" | "PROXIMO" | "ACIMA" | "INDISPONIVEL";
export type StatusSarcopenia = "AUSENTE" | "RASTREIO_POSITIVO" | "PROVAVEL" | "CONFIRMADA" | "GRAVE";

export interface Fator {
  codigo: string;
  descricao: string;
}

export interface AchadoFisico {
  codigo: string;
  teste: string;
  valor: number | null;
  referencia: string;
  alterado: boolean | null; // null = não avaliado
  interpretacao: string;
}

export interface ResultadoTriagem {
  idade: number;
  imc: number;
  fatoresMaiores: Fator[];
  fatoresSarcopenia: Fator[];
  sarcF: { score: number; positivo: boolean };
  frax: { status: StatusFrax; base: "COM_DMO" | "SEM_DMO" | null; detalhe: string };
  achadosFisicos: AchadoFisico[];
  funcaoPreservada: boolean;
  sarcopenia: { status: StatusSarcopenia; justificativa: string };
  fraturasFragilidade: { total: number; recentes: number };
  risco: { nivel: RiskLevel; criterios: string[] };
  abordagem: { sugerida: Abordagem; permitidas: Abordagem[]; justificativa: string[] };
  alertas: string[];
}

export const ROTULO_RISCO: Record<RiskLevel, string> = {
  BAIXO: "Baixo",
  MODERADO: "Moderado",
  ALTO: "Alto",
  MUITO_ALTO: "Muito alto",
};

export const ROTULO_ABORDAGEM: Record<Abordagem, string> = {
  A: "Abordagem A — Preventiva-estrutural (3 a 6 meses)",
  B: "Abordagem B — Terapêutica combinada (6 a 9 meses)",
  C: "Abordagem C — Intensiva e monitorada (9 a 12 meses)",
};

/** Etapa 5: mapeamento risco → abordagens possíveis (especificação) */
export const ABORDAGENS_POR_RISCO: Record<RiskLevel, Abordagem[]> = {
  BAIXO: ["A"],
  MODERADO: ["A", "B"],
  ALTO: ["B", "C"],
  MUITO_ALTO: ["C"],
};

const fmt = (n: number, d = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: d });

export function calcularIdade(nascimento: Date, ref: Date): number {
  let idade = ref.getFullYear() - nascimento.getFullYear();
  const m = ref.getMonth() - nascimento.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < nascimento.getDate())) idade--;
  return idade;
}

export function calcularImc(pesoKg: number, alturaCm: number): number {
  const h = alturaCm / 100;
  return Math.round((pesoKg / (h * h)) * 10) / 10;
}

export function mesesEntre(a: Date, b: Date): number {
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) - (b.getDate() < a.getDate() ? 1 : 0);
}

export function somarSarcF(s: TriagemInput["funcional"]["sarcF"]): number {
  return s.forca + s.ajudaCaminhar + s.levantarCadeira + s.subirEscadas + s.quedas;
}

function avaliarFrax(f: TriagemInput["funcional"]): ResultadoTriagem["frax"] {
  const temCom = f.fraxMaiorComDmo != null || f.fraxQuadrilComDmo != null;
  const temSem = f.fraxMaiorSemDmo != null || f.fraxQuadrilSemDmo != null;
  if (!temCom && !temSem) return { status: "INDISPONIVEL", base: null, detalhe: "FRAX não informado" };
  if (f.fraxLimiarMaior == null && f.fraxLimiarQuadril == null)
    return { status: "INDISPONIVEL", base: temCom ? "COM_DMO" : "SEM_DMO", detalhe: "Limiar de intervenção FRAX não informado" };

  const base = temCom ? "COM_DMO" : "SEM_DMO";
  const maior = temCom ? f.fraxMaiorComDmo : f.fraxMaiorSemDmo;
  const quadril = temCom ? f.fraxQuadrilComDmo : f.fraxQuadrilSemDmo;

  const comparar = (valor: number | null | undefined, limiar: number | null | undefined): StatusFrax | null => {
    if (valor == null || limiar == null) return null;
    if (valor >= limiar) return "ACIMA";
    if (valor >= limiar * P.fraxProximidadeFator) return "PROXIMO";
    return "ABAIXO";
  };
  const ordem: StatusFrax[] = ["ABAIXO", "PROXIMO", "ACIMA"];
  const resultados = [comparar(maior, f.fraxLimiarMaior), comparar(quadril, f.fraxLimiarQuadril)].filter(
    (x): x is StatusFrax => x !== null,
  );
  if (resultados.length === 0)
    return { status: "INDISPONIVEL", base, detalhe: "FRAX e limiar não correspondem (fratura maior / quadril)" };
  const status = resultados.reduce((a, b) => (ordem.indexOf(b) > ordem.indexOf(a) ? b : a));

  const partes: string[] = [];
  if (maior != null && f.fraxLimiarMaior != null) partes.push(`fratura maior ${fmt(maior)}% (limiar ${fmt(f.fraxLimiarMaior)}%)`);
  if (quadril != null && f.fraxLimiarQuadril != null) partes.push(`quadril ${fmt(quadril)}% (limiar ${fmt(f.fraxLimiarQuadril)}%)`);
  return { status, base, detalhe: `FRAX ${base === "COM_DMO" ? "com" : "sem"} DMO: ${partes.join("; ")}` };
}

function avaliarFisico(sexo: PacienteTriagem["sexo"], f: TriagemInput["fisico"]): AchadoFisico[] {
  const corte = sexo === "MASCULINO" ? P.preensaoCorteHomemKg : P.preensaoCorteMulherKg;
  const item = (
    codigo: string,
    teste: string,
    valor: number | null | undefined,
    referencia: string,
    alteradoSe: (v: number) => boolean,
    msgAlterado: string,
  ): AchadoFisico => {
    if (valor == null) return { codigo, teste, valor: null, referencia, alterado: null, interpretacao: "Não avaliado" };
    const alterado = alteradoSe(valor);
    return { codigo, teste, valor, referencia, alterado, interpretacao: alterado ? msgAlterado : "Dentro do esperado" };
  };
  return [
    item("PREENSAO", "Força de preensão palmar (kg)", f.preensaoKg, `< ${corte} kg (${sexo === "MASCULINO" ? "homens" : "mulheres"})`, (v) => v < corte, "Força reduzida"),
    item("SENTAR_LEVANTAR", "Sentar-levantar 5x (s)", f.sentarLevantar5xSeg, `> ${P.sentarLevantarAlteradoSeg} s`, (v) => v > P.sentarLevantarAlteradoSeg, "Alterado"),
    item("TUG", "Timed Up and Go (s)", f.tugSeg, `> ${P.tugAltoRiscoSeg} s`, (v) => v > P.tugAltoRiscoSeg, "Alto risco de queda"),
    item("MARCHA", "Velocidade de marcha (m/s)", f.velocidadeMarchaMs, `< ${fmt(P.velocidadeMarchaBaixaMs)} m/s`, (v) => v < P.velocidadeMarchaBaixaMs, "Desempenho baixo"),
    item("PANTURRILHA", "Circunferência de panturrilha (cm)", f.circPanturrilhaCm, `< ${P.panturrilhaCorteCm} cm`, (v) => v < P.panturrilhaCorteCm, "Risco de massa muscular reduzida"),
    {
      codigo: "UNIPODAL",
      teste: "Apoio unipodal (s)",
      valor: f.apoioUnipodalSeg ?? null,
      referencia: "registro (sem ponto de corte na especificação)",
      alterado: null,
      interpretacao: f.apoioUnipodalSeg == null ? "Não avaliado" : "Registrado",
    },
  ];
}

function avaliarSarcopenia(
  achados: AchadoFisico[],
  sarcFPositivo: boolean,
  fatoresSarc: Fator[],
): ResultadoTriagem["sarcopenia"] {
  const a = (c: string) => achados.find((x) => x.codigo === c)?.alterado === true;
  const baixaForca = a("PREENSAO") || a("SENTAR_LEVANTAR");
  const baixaMassa = a("PANTURRILHA");
  const baixoDesempenho = a("MARCHA") || a("TUG");

  if (baixaForca && baixaMassa && baixoDesempenho)
    return { status: "GRAVE", justificativa: "Força reduzida + massa reduzida (panturrilha) + baixo desempenho físico" };
  if (baixaForca && baixaMassa)
    return { status: "CONFIRMADA", justificativa: "Força reduzida + massa muscular reduzida (panturrilha; confirmar com DXA/bioimpedância)" };
  if (baixaForca) return { status: "PROVAVEL", justificativa: "Força muscular reduzida (preensão e/ou sentar-levantar)" };
  if (sarcFPositivo || fatoresSarc.length > 0)
    return {
      status: "RASTREIO_POSITIVO",
      justificativa: sarcFPositivo ? "SARC-F ≥ 4 sem confirmação objetiva de baixa força" : "Sintomas sugestivos sem confirmação objetiva",
    };
  return { status: "AUSENTE", justificativa: "Sem achados de sarcopenia" };
}

export function avaliarTriagem(paciente: PacienteTriagem, t: TriagemInput): ResultadoTriagem {
  const ref = t.dataAvaliacao;
  const idade = calcularIdade(paciente.dataNascimento, ref);
  const imc = calcularImc(paciente.pesoKg, paciente.alturaCm);
  const alertas: string[] = [];

  // ── Etapa 1: fatores de risco clínicos (maiores) ──
  const fraturasFrag = paciente.fraturas.filter((f) => f.mecanismo === "FRAGILIDADE");
  const recentes = fraturasFrag.filter((f) => mesesEntre(f.data, ref) < P.fraturaRecenteMeses);

  const fatoresMaiores: Fator[] = [];
  if (idade >= P.idadeRisco) fatoresMaiores.push({ codigo: "IDADE", descricao: `Idade ${idade} anos (≥ ${P.idadeRisco})` });
  if (paciente.sexo === "FEMININO" && paciente.menopausa && paciente.idadeMenopausa != null && paciente.idadeMenopausa < P.menopausaPrecoceIdade)
    fatoresMaiores.push({ codigo: "MENOPAUSA_PRECOCE", descricao: `Menopausa aos ${paciente.idadeMenopausa} anos (< ${P.menopausaPrecoceIdade})` });
  if (fraturasFrag.length > 0)
    fatoresMaiores.push({ codigo: "FRATURA_FRAGILIDADE", descricao: `${fraturasFrag.length} fratura(s) prévia(s) por fragilidade` });
  if (paciente.historicoFamiliarFratura) fatoresMaiores.push({ codigo: "HIST_FAMILIAR", descricao: "Histórico familiar de fratura por fragilidade" });
  if (paciente.corticoideUso && (paciente.corticoideMeses ?? 0) >= P.corticoideMesesRisco)
    fatoresMaiores.push({
      codigo: "CORTICOIDE",
      descricao: `Corticosteroide por ${paciente.corticoideMeses} meses (≥ ${P.corticoideMesesRisco})${paciente.corticoideDoseMgDia != null ? `, ${fmt(paciente.corticoideDoseMgDia)} mg/dia` : ""}`,
    });
  if (paciente.tabagismo) fatoresMaiores.push({ codigo: "TABAGISMO", descricao: "Tabagismo" });
  if (imc < P.imcBaixoPeso) fatoresMaiores.push({ codigo: "BAIXO_PESO", descricao: `IMC ${fmt(imc)} (< ${P.imcBaixoPeso})` });
  const doencas = DOENCAS_OSSEAS.filter((d) => t.anamnese.doencasOsseas.includes(d.codigo));
  if (doencas.length > 0)
    fatoresMaiores.push({ codigo: "DOENCA_OSSEA", descricao: `Doença que afeta o osso: ${doencas.map((d) => d.nome).join(", ")}` });

  const fatoresSarcopenia: Fator[] = [];
  if (t.anamnese.perdaPesoInvoluntaria) fatoresSarcopenia.push({ codigo: "PERDA_PESO", descricao: "Perda de peso involuntária" });
  if (t.anamnese.fraquezaPercebida) fatoresSarcopenia.push({ codigo: "FRAQUEZA", descricao: "Fraqueza percebida" });
  if (t.anamnese.dificuldadeEscadas) fatoresSarcopenia.push({ codigo: "ESCADAS", descricao: "Dificuldade para subir escadas" });
  if (t.anamnese.quedasRecorrentes) fatoresSarcopenia.push({ codigo: "QUEDAS", descricao: "Quedas recorrentes" });

  // ── Etapa 2: SARC-F, FRAX, quedas ──
  const sarcFScore = somarSarcF(t.funcional.sarcF);
  const sarcF = { score: sarcFScore, positivo: sarcFScore >= P.sarcFPositivo };
  const frax = avaliarFrax(t.funcional);
  if (frax.status === "INDISPONIVEL") alertas.push(`${frax.detalhe}: a classificação considera apenas os demais critérios.`);
  if (t.funcional.fraxMaiorSemDmo == null && t.funcional.fraxQuadrilSemDmo == null)
    alertas.push("A especificação pede FRAX com e sem DMO: FRAX sem DMO não informado.");
  if (t.funcional.quedasUltimos12m >= 2 && !t.anamnese.quedasRecorrentes)
    alertas.push(`${t.funcional.quedasUltimos12m} quedas em 12 meses: considerar marcar "quedas recorrentes".`);

  // ── Etapa 3: avaliação física ──
  const achadosFisicos = avaliarFisico(paciente.sexo, t.fisico);
  const avaliados = achadosFisicos.filter((a) => a.alterado !== null);
  const funcaoPreservada = avaliados.every((a) => a.alterado === false);
  if (avaliados.length === 0) alertas.push("Nenhum teste físico objetivo registrado: função não pôde ser confirmada como preservada.");
  const sarcopenia = avaliarSarcopenia(achadosFisicos, sarcF.positivo, fatoresSarcopenia);

  // ── Etapa 4: classificação de risco ──
  const tScore = t.funcional.tScoreMinimo ?? null;
  const corticoideAltoProlongado =
    paciente.corticoideUso &&
    (paciente.corticoideDoseMgDia ?? 0) >= P.corticoideDoseAltaMgDia &&
    (paciente.corticoideMeses ?? 0) >= P.corticoideProlongadoMeses;

  const muitoAlto: string[] = [];
  if (recentes.length > 0) muitoAlto.push(`Fratura por fragilidade recente (< ${P.fraturaRecenteMeses} meses)`);
  if (fraturasFrag.length >= P.fraturasMultiplas) muitoAlto.push(`Múltiplas fraturas por fragilidade (${fraturasFrag.length})`);
  if (tScore != null && tScore <= P.tScoreMuitoAlto && fraturasFrag.length > 0)
    muitoAlto.push(`T-score ${fmt(tScore)} (≤ ${fmt(P.tScoreMuitoAlto)}) com fratura`);
  if (corticoideAltoProlongado)
    muitoAlto.push(
      `Corticosteroide em dose alta (${fmt(paciente.corticoideDoseMgDia ?? 0)} mg/dia ≥ ${fmt(P.corticoideDoseAltaMgDia)}) por ${paciente.corticoideMeses} meses`,
    );

  const alto: string[] = [];
  if (fraturasFrag.length > 0) alto.push("Fratura por fragilidade prévia");
  if (tScore != null && tScore <= P.tScoreOsteoporose) alto.push(`T-score ${fmt(tScore)} (≤ ${fmt(P.tScoreOsteoporose)})`);
  if (frax.status === "ACIMA") alto.push(`FRAX acima do limiar (${frax.detalhe})`);

  let nivel: RiskLevel;
  let criterios: string[];
  if (muitoAlto.length > 0) {
    nivel = "MUITO_ALTO";
    criterios = muitoAlto;
  } else if (alto.length > 0) {
    nivel = "ALTO";
    criterios = alto;
  } else if (fatoresMaiores.length > 0 || frax.status === "PROXIMO") {
    nivel = "MODERADO";
    criterios = [
      ...(fatoresMaiores.length > 0 ? [`${fatoresMaiores.length} fator(es) maior(es): ${fatoresMaiores.map((f) => f.descricao).join("; ")}`] : []),
      ...(frax.status === "PROXIMO" ? [`FRAX próximo ao limiar (${frax.detalhe})`] : []),
      "Sem fratura prévia por fragilidade",
    ];
    if (fatoresMaiores.length > 2)
      alertas.push(
        `${fatoresMaiores.length} fatores maiores: a especificação define moderado como 1–2 fatores; avaliar se o caso deve ser reclassificado como alto.`,
      );
  } else if (!funcaoPreservada) {
    nivel = "MODERADO";
    criterios = [
      "Sem fatores maiores e FRAX abaixo do limiar, porém função não preservada (não atende ao critério de baixo risco)",
      ...avaliados.filter((a) => a.alterado).map((a) => `${a.teste}: ${a.interpretacao}`),
    ];
  } else {
    nivel = "BAIXO";
    criterios = ["Sem fatores maiores", frax.status === "ABAIXO" ? `FRAX abaixo do limiar (${frax.detalhe})` : "FRAX não disponível", "Função preservada"];
    if (frax.status === "INDISPONIVEL") alertas.push("Baixo risco não confirmado: falta FRAX abaixo do limiar de intervenção.");
  }

  // ── Etapa 5: abordagem sugerida ──
  const permitidas = ABORDAGENS_POR_RISCO[nivel];
  let sugerida: Abordagem = permitidas[0];
  const justificativa: string[] = [`Risco ${ROTULO_RISCO[nivel].toLowerCase()} → ${permitidas.map((a) => `Abordagem ${a}`).join(" ou ")}`];

  if (nivel === "MODERADO") {
    if (sarcopenia.status === "CONFIRMADA" || sarcopenia.status === "GRAVE") {
      sugerida = "B";
      justificativa.push(`Sarcopenia ${sarcopenia.status === "GRAVE" ? "grave" : "confirmada"}: Abordagem B indicada para sarcopenia moderada`);
      if (sarcopenia.status === "GRAVE") alertas.push("Sarcopenia grave é critério de indicação da Abordagem C; o mapeamento de risco moderado permite apenas A ou B.");
    } else {
      justificativa.push("Sem sarcopenia moderada/grave: Abordagem A (osteopenia sem fratura, sarcopenia leve)");
    }
  } else if (nivel === "ALTO") {
    const indicaC: string[] = [];
    if (sarcopenia.status === "GRAVE") indicaC.push("sarcopenia grave");
    if (paciente.corticoideUso && (paciente.corticoideMeses ?? 0) >= P.corticoideProlongadoMeses) indicaC.push("uso prolongado de corticosteroide");
    if (tScore != null && tScore <= P.tScoreMuitoAlto) indicaC.push(`T-score ≤ ${fmt(P.tScoreMuitoAlto)}`);
    if (indicaC.length > 0) {
      sugerida = "C";
      justificativa.push(`Critérios de indicação da Abordagem C: ${indicaC.join(", ")}`);
    } else {
      justificativa.push("Osteoporose estabelecida/fratura não recente sem critérios de C: Abordagem B");
    }
  } else if (nivel === "MUITO_ALTO") {
    justificativa.push("Risco muito alto: Abordagem C (intensiva e monitorada)");
  }

  return {
    idade,
    imc,
    fatoresMaiores,
    fatoresSarcopenia,
    sarcF,
    frax,
    achadosFisicos,
    funcaoPreservada,
    sarcopenia,
    fraturasFragilidade: { total: fraturasFrag.length, recentes: recentes.length },
    risco: { nivel, criterios },
    abordagem: { sugerida, permitidas, justificativa },
    alertas,
  };
}
