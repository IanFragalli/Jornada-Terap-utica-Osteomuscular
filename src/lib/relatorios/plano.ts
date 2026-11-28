/**
 * PDF do plano completo (seção 10.10): versão para o paciente (linguagem simples)
 * e versão para a equipe (dados técnicos, critérios e rastreabilidade).
 * Função pura sobre os dados carregados por carregarPaciente().
 */
import type { Abordagem } from "@/lib/triage/engine";
import { ROTULO_ABORDAGEM, ROTULO_RISCO, calcularIdade, type ResultadoTriagem } from "@/lib/triage/engine";
import { faseAtual, mesDoPlano, type FasePlano } from "@/lib/clinical/abordagens";
import { evolucaoDoCiclo } from "@/lib/clinical/ciclo-evolucao";
import { alertasEvolucao, type Serie } from "@/lib/clinical/evolucao";
import { ROTULO_FRENTE, descreverAlvo, situacaoMeta, ultimaMedicao, type Frente, type Meta } from "@/lib/clinical/multidisciplinar";
import { ROTULO_CLASSE, ROTULO_VIA, CLASSES_FARMACOLOGICAS, type Classe, type Via } from "@/lib/clinical/seguranca";
import { ROTULO_MOMENTO, situacaoPrazo } from "@/lib/clinical/jornada-exames";
import { ROTULO_STATUS_JORNADA, statusEfetivo } from "@/lib/clinical/renovacao";
import { RODAPE_CONFIDENCIAL, aviso, campos, lista, paragrafo, secao, tabela, type Bloco, type Documento } from "./documento";
import type { PacienteCompleto } from "./carregar";
import { dataBr, num } from "./texto";

export type Publico = "paciente" | "equipe";
type Plano = PacienteCompleto["carePlans"][number];

export const ROTULO_STATUS_PLANO: Record<string, string> = { ATIVO: "Ativo", CONCLUIDO: "Concluído", RENOVADO: "Renovado", SUSPENSO: "Suspenso" };
const ROTULO_STATUS_PRESCRICAO: Record<string, string> = { AGUARDANDO_CONSENTIMENTO: "Aguardando consentimento", ATIVA: "Ativa", SUSPENSA: "Suspensa", ENCERRADA: "Encerrada" };
const ROTULO_STATUS_EXAME: Record<string, string> = { PENDENTE: "Pendente", COLETADO: "Coletado", LAUDADO: "Laudado" };
const ROTULO_TENDENCIA: Record<Serie["tendencia"], string> = { MELHORA: "Melhora", PIORA: "Piora", SEM_MUDANCA: "Sem mudança", SEM_DADOS: "—" };
const ROTULO_CRITERIO: Record<string, string> = { ATINGIDO: "Atingido", NAO_ATINGIDO: "Não atingido", SEM_DADOS: "Sem dados" };
const ROTULO_META: Record<string, string> = { ATINGIDA: "Atingida", NAO_ATINGIDA: "Não atingida", SEM_MEDICAO: "Sem medição" };

/** Nome do plano em linguagem simples, para o paciente. */
export const ABORDAGEM_PACIENTE: Record<Abordagem, { nome: string; explicacao: string }> = {
  A: { nome: "Plano de prevenção e fortalecimento", explicacao: "O foco é fortalecer músculos e ossos com alimentação, exercícios e prevenção de quedas." },
  B: { nome: "Plano de tratamento combinado", explicacao: "Combina tratamento com remédios ou suplementos, alimentação orientada e exercícios para recuperar força e proteger os ossos." },
  C: { nome: "Plano intensivo com acompanhamento próximo", explicacao: "Tratamento mais intenso, com consultas e exames frequentes, para reduzir o risco de novas fraturas." },
};

/**
 * Sinais de alerta para o paciente procurar a equipe.
 * VALIDADO_CLINICO (28/11/2026): lista elaborada a partir dos eventos adversos conhecidos
 * de cada classe (fratura atípica e osteonecrose de mandíbula com antirreabsortivos,
 * hipocalcemia, reação de fase aguda pós-infusão) e validada pelo médico responsável.
 */
export function sinaisDeAlerta(e: { classes: Classe[]; vias: Via[] }): string[] {
  const out = [
    "Qualquer queda, mesmo que não tenha doído.",
    "Dor forte e repentina nas costas, no quadril ou em outro osso, principalmente após um esforço pequeno.",
    "Perda de força ou dificuldade nova para andar, levantar da cadeira ou subir escadas.",
  ];
  if (e.classes.includes("ANTIRREABSORTIVA")) {
    out.push("Dor na coxa ou na virilha que não passa.");
    out.push("Dor, inchaço ou ferida na boca ou na mandíbula. Antes de extrair dentes ou fazer implante, avise o dentista sobre o tratamento.");
    out.push("Cãibras, formigamento nas mãos ou ao redor da boca.");
  }
  if (e.vias.includes("VENOSA")) out.push("Febre, dor no corpo ou mal-estar nos dias seguintes à infusão.");
  if (e.vias.length) out.push("Qualquer reação diferente depois de usar um tratamento: anote o que sentiu e avise a equipe.");
  return out;
}

export function escolherPlano(p: PacienteCompleto, planoId?: string | null): Plano | null {
  if (planoId) return p.carePlans.find((c) => c.id === planoId) ?? null;
  return p.carePlans.find((c) => c.status === "ATIVO") ?? p.carePlans.at(-1) ?? null;
}

/** Janela de exames mostrada ao paciente: vencidos e previstos nos próximos 120 dias (VALIDADO_CLINICO, 28/11/2026). */
export const DIAS_EXAMES_PACIENTE = 120;

const rotuloFrente = (f: string) => ROTULO_FRENTE[f as Frente] ?? f;

function identificacao(p: PacienteCompleto, hoje: Date): [string, string][] {
  return [
    ["Paciente", p.nome],
    ["Nascimento", `${dataBr(p.dataNascimento)} (${calcularIdade(p.dataNascimento, hoje)} anos)`],
    ["Sexo", p.sexo === "FEMININO" ? "Feminino" : "Masculino"],
    ["IMC", num(p.imc, 1)],
  ];
}

function proximasConsultas(p: PacienteCompleto, plano: Plano, hoje: Date) {
  const preventivo = p.planosPreventivos.find((x) => x.ativo);
  const itens = [
    ...plano.appointments.map((a) => ({ data: a.dataPrevista, frente: a.frente, descricao: a.descricao, status: a.status, responsavel: a.responsavel?.nome ?? null })),
    ...(preventivo?.appointments ?? []).map((a) => ({ data: a.dataPrevista, frente: a.frente, descricao: a.descricao, status: a.status, responsavel: null })),
  ];
  return itens.filter((a) => a.status === "AGENDADO" && a.data >= new Date(hoje.toISOString().slice(0, 10))).sort((a, b) => a.data.getTime() - b.data.getTime());
}

function examesPendentes(p: PacienteCompleto, plano: Plano) {
  const preventivo = p.planosPreventivos.find((x) => x.ativo);
  return p.examOrders
    .filter((e) => e.status !== "LAUDADO" && (e.carePlanId === plano.id || (preventivo && e.preventivePlanId === preventivo.id) || (!e.carePlanId && !e.preventivePlanId)))
    .sort((a, b) => (a.dataPrevista?.getTime() ?? Infinity) - (b.dataPrevista?.getTime() ?? Infinity));
}

// ───────────────────────────── Paciente ─────────────────────────────

function blocosPaciente(p: PacienteCompleto, plano: Plano, hoje: Date): Bloco[] {
  const b: Bloco[] = [];
  const ab = ABORDAGEM_PACIENTE[plano.tipoAbordagem];
  const fases = plano.objetivosPorFase as unknown as FasePlano[];
  const atual = plano.status === "ATIVO" ? faseAtual(fases, mesDoPlano(plano.dataInicio, hoje)) : null;

  b.push(secao("Seu plano"));
  b.push(paragrafo(`${ab.nome}. ${ab.explicacao}`));
  b.push(campos([
    ["Início", dataBr(plano.dataInicio)],
    ["Término previsto", `${dataBr(plano.dataFimPrevista)} (${plano.duracaoMeses} meses)`],
    ["Situação", ROTULO_STATUS_PLANO[plano.status]],
    ["Etapa atual", atual ? `${atual.nome} (mês ${atual.mesInicio} a ${atual.mesFim})` : null],
  ]));
  if (atual?.acoes.length) {
    b.push(paragrafo("Nesta etapa vamos trabalhar:"));
    b.push(lista(atual.acoes));
  }

  const ativas = plano.prescriptions.filter((x) => x.status === "ATIVA" || x.status === "AGUARDANDO_CONSENTIMENTO");
  b.push(secao("Seus tratamentos"));
  if (!ativas.length) b.push(paragrafo("Nenhum remédio ou suplemento prescrito neste plano até o momento."));
  for (const x of ativas) {
    b.push(campos([
      ["Tratamento", x.principioAtivo],
      ["Como usar", `${x.dose}, ${x.periodicidade.toLowerCase()}, por ${x.duracao.toLowerCase()}`],
      ["Para que serve", x.indicacao],
      ["Orientações", x.orientacoesPaciente],
      ["Atenção", x.status === "AGUARDANDO_CONSENTIMENTO" ? "Este tratamento começa depois da assinatura do termo de consentimento." : null],
    ]));
  }

  const frentes = plano.interventions.filter((i) => i.ativa);
  b.push(secao("O que cada profissional vai fazer com você"));
  b.push(tabela(["Profissional", "O que fazer", "Frequência", "Por quanto tempo"],
    frentes.map((i) => [rotuloFrente(i.frente), i.descricao, i.frequencia, i.duracao]),
    "As orientações da equipe serão registradas nas próximas consultas.", [1.2, 3, 1.3, 1.2]));

  const consultas = proximasConsultas(p, plano, hoje).slice(0, 10);
  b.push(secao("Próximas consultas e reavaliações"));
  b.push(tabela(["Data prevista", "Com quem", "O que é"], consultas.map((a) => [dataBr(a.data), a.responsavel ? `${rotuloFrente(a.frente)} (${a.responsavel})` : rotuloFrente(a.frente), a.descricao]), "Nenhuma consulta agendada.", [1, 1.6, 2.4]));

  const exames = examesPendentes(p, plano);
  const limite = hoje.getTime() + DIAS_EXAMES_PACIENTE * 864e5;
  const comData = exames.filter((e) => e.dataPrevista && e.dataPrevista.getTime() <= limite);
  const semData = exames.filter((e) => !e.dataPrevista);
  const depois = exames.filter((e) => e.dataPrevista && e.dataPrevista.getTime() > limite).length;
  b.push(secao("Exames que você precisa fazer"));
  if (!comData.length && !semData.length) b.push(paragrafo(depois ? "Nenhum exame para os próximos meses." : "Nenhum exame pendente."));
  if (semData.length) {
    b.push(paragrafo("Exames iniciais ainda não realizados (faça o quanto antes):"));
    b.push(lista(semData.map((e) => e.nome)));
  }
  if (comData.length)
    b.push(tabela(["Exame", "Fazer até", "Situação"], comData.map((e) => [e.nome, dataBr(e.dataPrevista!), situacaoPrazo(e, hoje) === "VENCIDO" ? "Atrasado: agende o quanto antes" : e.status === "COLETADO" ? "Coletado, aguardando resultado" : "A fazer"]), "", [2.4, 1, 1.6]));
  if (depois) b.push(paragrafo(`Outros ${depois} exame(s) de controle estão previstos para depois e serão lembrados nas próximas consultas.`));
  b.push(paragrafo("Leve os resultados dos exames nas consultas ou entregue à equipe assim que ficarem prontos."));

  b.push(secao("Quando procurar a equipe antes da consulta"));
  b.push(lista(sinaisDeAlerta({ classes: ativas.map((x) => x.classe as Classe), vias: ativas.map((x) => x.via as Via) })));
  b.push(aviso("info", "Em caso de queda com dor forte, deformidade ou impossibilidade de se levantar, procure um pronto-socorro."));
  return b;
}

// ───────────────────────────── Equipe ─────────────────────────────

function blocosEquipe(p: PacienteCompleto, plano: Plano, hoje: Date): Bloco[] {
  const b: Bloco[] = [];
  const a = plano.assessment ? p.assessments.find((x) => x.id === plano.assessment!.id) ?? null : null;
  const motor = a?.justificativaMotor as unknown as ResultadoTriagem | undefined;

  // Triagem
  b.push(secao("Triagem que originou o plano"));
  if (!a) b.push(paragrafo("Plano sem triagem vinculada."));
  else {
    b.push(campos([
      ["Data", `${dataBr(a.dataAvaliacao)} · ${a.avaliador.nome}${a.avaliador.registro ? ` (${a.avaliador.registro})` : ""}`],
      ["Risco definido", ROTULO_RISCO[a.classificacaoRisco]],
      ["Abordagem definida", ROTULO_ABORDAGEM[a.abordagemDefinida]],
      ["T-score mínimo", a.tScoreMinimo != null ? num(a.tScoreMinimo, 1) : null],
      ["FRAX maior / quadril", a.fraxMaiorComDmo != null || a.fraxMaiorSemDmo != null ? `${num(a.fraxMaiorComDmo ?? a.fraxMaiorSemDmo, 1)}% / ${num(a.fraxQuadrilComDmo ?? a.fraxQuadrilSemDmo, 1)}% (${a.fraxMaiorComDmo != null ? "com DMO" : "sem DMO"})` : null],
      ["SARC-F", a.sarcF != null ? String(a.sarcF) : null],
      ["Sarcopenia", motor?.sarcopenia.justificativa],
    ]));
    if (a.riscoSugerido !== a.classificacaoRisco || a.abordagemSugerida !== a.abordagemDefinida)
      b.push(aviso("sugestao", `Sugestão do sistema: risco ${ROTULO_RISCO[a.riscoSugerido].toLowerCase()}, abordagem ${a.abordagemSugerida}. Decisão do profissional divergente: ${a.justificativaDecisao ?? "—"}`));
    if (motor?.risco.criterios.length) b.push(lista(motor.risco.criterios));
  }

  // Plano
  const fases = plano.objetivosPorFase as unknown as FasePlano[];
  const mes = mesDoPlano(plano.dataInicio, hoje);
  const atual = plano.status === "ATIVO" ? faseAtual(fases, mes) : null;
  b.push(secao("Plano terapêutico"));
  b.push(campos([
    ["Abordagem", ROTULO_ABORDAGEM[plano.tipoAbordagem]],
    ["Versão / status", `v${plano.versao} · ${ROTULO_STATUS_PLANO[plano.status]}${plano.motivoStatus ? ` (${plano.motivoStatus})` : ""}`],
    ["Período", `${dataBr(plano.dataInicio)} a ${dataBr(plano.dataFimPrevista)} · ${plano.duracaoMeses} meses${plano.status === "ATIVO" ? ` · mês ${mes}` : ""}`],
    ["Responsável", plano.criadoPor ? `${plano.criadoPor.nome}${plano.criadoPor.registro ? ` (${plano.criadoPor.registro})` : ""}` : null],
    ["Justificativa da abordagem", plano.justificativaAbordagem],
  ]));
  b.push(tabela(["Fase", "Meses", "Ações"], fases.map((f) => [`${f.numero}. ${f.nome}${atual?.numero === f.numero ? " (atual)" : ""}`, `${f.mesInicio}–${f.mesFim}`, f.acoes.join("; ")]), "Sem fases.", [1.4, 0.6, 4]));

  // Evolução
  const ev = evolucaoDoCiclo({ sexo: p.sexo, ciclo: plano, exames: p.examOrders, hoje });
  b.push(secao("Critérios de evolução", "Sugestão do sistema: status calculado a partir dos exames e retornos registrados, para revisão médica."));
  b.push(tabela(["Critério", "Status", "Justificativa"], ev.criterios.map((c) => [c.texto, ROTULO_CRITERIO[c.status], c.justificativa]), "Sem critérios.", [2, 0.9, 3.1]));

  const comDados = ev.series.filter((s) => s.pontos.length);
  b.push(secao("Indicadores: baseline e valor atual"));
  b.push(tabela(["Indicador", "Baseline", "Atual", "Variação", "Tendência"],
    comDados.map((s) => [
      `${s.indicador.rotulo} (${s.indicador.unidade})`,
      s.baseline ? `${num(s.baseline.valor)} · ${dataBr(new Date(s.baseline.data))}` : "—",
      s.atual && s.atual !== s.baseline ? `${num(s.atual.valor)} · ${dataBr(new Date(s.atual.data))}${s.atualAlterado ? " (alterado)" : ""}` : "—",
      s.variacao != null ? `${s.variacao > 0 ? "+" : ""}${num(s.variacao)}${s.variacaoPct != null ? ` (${s.variacaoPct > 0 ? "+" : ""}${num(s.variacaoPct, 1)}%)` : ""}` : "—",
      ROTULO_TENDENCIA[s.tendencia],
    ]), "Nenhum indicador registrado.", [2.2, 1.4, 1.6, 1.2, 0.9]));

  const alertas = plano.status === "ATIVO" ? alertasEvolucao({ retornos: ev.retornos, series: ev.series, hoje, inicioPlano: plano.dataInicio }) : [];
  if (alertas.length) {
    b.push(secao("Alertas"));
    for (const x of alertas) b.push(aviso(x.gravidade === "ALTA" ? "alerta" : "info", x.mensagem));
  }

  // Multidisciplinar
  b.push(secao("Plano multidisciplinar"));
  b.push(tabela(["Frente", "Intervenção", "Frequência / duração", "Metas (última medição)"],
    plano.interventions.map((i) => [
      `${rotuloFrente(i.frente)}${i.responsavel ? `\n${i.responsavel.nome}` : ""}${i.ativa ? "" : "\n(encerrada)"}`,
      i.descricao,
      `${i.frequencia} · ${i.duracao}`,
      ((i.metasMensuraveis as unknown as Meta[]) ?? []).map((m) => {
        const u = ultimaMedicao(m);
        return `${m.indicador} ${descreverAlvo(m)}: ${u ? `${num(u.valor)} em ${dataBr(new Date(u.data))}, ` : ""}${ROTULO_META[situacaoMeta(m)].toLowerCase()}`;
      }).join("\n") || "—",
    ]), "Nenhuma intervenção registrada.", [1.1, 2, 1.3, 2.4]));

  // Prescrições
  b.push(secao("Prescrições"));
  b.push(tabela(["Tratamento", "Via / classe", "Posologia", "Status", "Aplicações"],
    plano.prescriptions.map((x) => [
      `${x.principioAtivo}\n${x.prescritor.nome}${x.prescritor.registro ? ` (${x.prescritor.registro})` : ""} · ${dataBr(x.criadoEm)}`,
      `${ROTULO_VIA[x.via as Via]} · ${ROTULO_CLASSE[x.classe as Classe]}`,
      `${x.dose}, ${x.periodicidade}, ${x.duracao}`,
      `${ROTULO_STATUS_PRESCRICAO[x.status]}${x.termoConsentimentoEm ? `\nTCLE ${dataBr(x.termoConsentimentoEm)}` : ""}`,
      x.administracoes.length ? `${x.administracoes.length} (última ${dataBr(x.administracoes.at(-1)!.data)})` : "—",
    ]), "Nenhuma prescrição.", [2, 1.4, 2, 1.1, 1]));
  const eventos = plano.prescriptions.flatMap((x) => x.eventosAdversos.map((e) => ({ ...e, trat: x.principioAtivo })));
  const eventosRetorno = plano.followUps.flatMap((f) => ((f.eventosAdversos as { descricao?: string; gravidade?: string }[] | null) ?? []).map((e) => ({ data: f.data, gravidade: e.gravidade ?? "—", descricao: e.descricao ?? "", conduta: "", trat: "Registrado no retorno" })));
  b.push(secao("Eventos adversos"));
  b.push(tabela(["Data", "Tratamento", "Gravidade", "Descrição", "Conduta"],
    [...eventos, ...eventosRetorno].sort((x, y) => x.data.getTime() - y.data.getTime()).map((e) => [dataBr(e.data), e.trat, e.gravidade.charAt(0) + e.gravidade.slice(1).toLowerCase(), e.descricao, e.conduta || "—"]),
    "Nenhum evento adverso registrado.", [0.9, 1.4, 0.9, 2.2, 1.6]));
  if (eventos.some((e) => e.gravidade === "GRAVE")) b.push(aviso("alerta", "Há evento adverso grave registrado neste ciclo."));

  // Retornos
  b.push(secao("Retornos registrados"));
  b.push(tabela(["Data", "Adesão", "Quedas", "Nova fratura", "Evolução / ajuste de conduta"],
    plano.followUps.map((f) => [
      `${dataBr(f.data)}${f.registradoPor ? `\n${f.registradoPor.nome}` : ""}`,
      f.adesaoPercent != null ? `${f.adesaoPercent}%` : "—",
      f.quedasNoPeriodo != null ? String(f.quedasNoPeriodo) : "—",
      f.novaFratura ? `Sim${f.novaFraturaLocal ? ` (${f.novaFraturaLocal})` : ""}` : "Não",
      [f.evolucaoClinica, f.ajusteConduta ? `Ajuste: ${f.ajusteConduta}` : null].filter(Boolean).join("\n") || "—",
    ]), "Nenhum retorno registrado.", [1, 0.7, 0.7, 1, 3.4]));

  // Exames
  const examesCiclo = p.examOrders.filter((e) => e.carePlanId === plano.id || (e.momento === "BASELINE" && plano.assessment && e.assessmentId === plano.assessment.id));
  b.push(secao("Exames do ciclo"));
  b.push(tabela(["Momento", "Exame", "Prevista", "Status"],
    examesCiclo.map((e) => [ROTULO_MOMENTO[e.momento], e.nome, e.dataPrevista ? dataBr(e.dataPrevista) : "—", `${ROTULO_STATUS_EXAME[e.status]}${e.dataResultado ? ` ${dataBr(e.dataResultado)}` : ""}${situacaoPrazo(e, hoje) === "VENCIDO" ? " (vencido)" : ""}`]),
    "Nenhum exame vinculado.", [0.9, 2.6, 0.9, 1.4]));

  // Agenda
  const agenda = proximasConsultas(p, plano, hoje);
  b.push(secao("Agenda pendente"));
  b.push(tabela(["Data", "Frente", "Descrição", "Responsável"], agenda.map((x) => [dataBr(x.data), rotuloFrente(x.frente), x.descricao, x.responsavel ?? "—"]), "Nenhum compromisso pendente.", [0.9, 1.3, 2.6, 1.3]));

  // Histórico
  b.push(secao("Histórico de ciclos"));
  b.push(tabela(["Versão", "Abordagem", "Período", "Status", "Critérios atingidos"],
    p.carePlans.map((c) => {
      const e = evolucaoDoCiclo({ sexo: p.sexo, ciclo: c, exames: p.examOrders, hoje });
      const aval = e.criterios.filter((x) => x.status !== "SEM_DADOS");
      return [`v${c.versao}${c.id === plano.id ? " (este)" : ""}`, c.tipoAbordagem, `${dataBr(c.dataInicio)} a ${dataBr(c.dataFimPrevista)}`, `${ROTULO_STATUS_PLANO[c.status]}${c.motivoStatus ? `: ${c.motivoStatus}` : ""}`, `${aval.filter((x) => x.status === "ATINGIDO").length} de ${aval.length} avaliados`];
    }), "—", [0.7, 0.8, 1.6, 2.2, 1.2]));
  const prev = p.planosPreventivos.find((x) => x.ativo);
  if (prev) b.push(aviso("info", `Plano preventivo contínuo ativo desde ${dataBr(prev.dataInicio)}: consultas a cada ${prev.intervaloConsultaMeses} meses, DXA a cada ${prev.intervaloDxaMeses} meses.`));
  return b;
}

export function relatorioPlano(p: PacienteCompleto, plano: Plano, publico: Publico, hoje: Date): Documento {
  const status = statusEfetivo({ statusJornada: p.statusJornada, fimPlanoAtivo: p.carePlans.find((c) => c.status === "ATIVO")?.dataFimPrevista ?? null, hoje });
  const emitido = hoje.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const ident = identificacao(p, hoje);
  if (publico === "equipe") ident.push(["Jornada", ROTULO_STATUS_JORNADA[status]], ["Fármacos", plano.prescriptions.filter((x) => x.status === "ATIVA" && CLASSES_FARMACOLOGICAS.includes(x.classe as Classe)).map((x) => x.principioAtivo).join(", ") || "Nenhum ativo"]);
  return {
    titulo: publico === "paciente" ? "Meu plano de cuidado" : "Plano terapêutico completo",
    subtitulo: `${publico === "paciente" ? "Orientações ao paciente" : "Versão para a equipe"} · Jornada terapêutica em saúde óssea e muscular · emitido em ${emitido}`,
    identificacao: ident,
    blocos: publico === "paciente" ? blocosPaciente(p, plano, hoje) : blocosEquipe(p, plano, hoje),
    rodape: publico === "paciente"
      ? "Este documento resume o plano combinado com a sua equipe. Não mude ou interrompa tratamentos sem falar com a equipe."
      : `${RODAPE_CONFIDENCIAL} Itens marcados como sugestão do sistema exigem revisão do profissional.`,
    arquivo: `plano-${publico}-v${plano.versao}`,
  };
}
