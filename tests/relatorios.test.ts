import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { sanitizarPdf, textoPdf } from "@/lib/relatorios/texto";
import { escolherPlano, relatorioPlano, sinaisDeAlerta } from "@/lib/relatorios/plano";
import { periodoAnual, relatorioAnual, resumoAnual } from "@/lib/relatorios/anual";
import type { PacienteCompleto } from "@/lib/relatorios/carregar";
import type { Bloco, Documento } from "@/lib/relatorios/documento";
import { RelatorioPdf } from "@/lib/pdf/relatorio-pdf";

const d = (s: string) => new Date(`${s}T12:00:00Z`);
const HOJE = d("2026-11-28");
const medico = { nome: "Dra. Teste", registro: "CRM-SP 1" };

function followUp(data: string, extra: Record<string, unknown> = {}) {
  return {
    id: `f-${data}`, carePlanId: "c2", data: d(data), registradoPorId: null, registradoPor: { nome: "Dra. Teste" },
    adesaoPercent: null, quedasNoPeriodo: null, novaFratura: false, novaFraturaLocal: null, pesoKg: null,
    preensaoKg: null, sentarLevantar5xSeg: null, tugSeg: null, velocidadeMarchaMs: null, circPanturrilhaCm: null,
    eventosAdversos: null, examesMomento: [], evolucaoClinica: null, ajusteConduta: null, proximoRetorno: null, criadoEm: d(data),
    ...extra,
  };
}

function exame(codigo: string, nome: string, extra: Record<string, unknown> = {}) {
  return {
    id: `e-${codigo}-${Math.random()}`, patientId: "p1", assessmentId: null, carePlanId: "c2", preventivePlanId: null, tipo: "LABORATORIAL",
    codigo, nome, justificativaClinica: "", dataSolicitacao: d("2026-01-10"), dataPrevista: null, dataResultado: null, resultado: null,
    status: "PENDENTE", momento: "M3", ...extra,
  };
}

const fases = [
  { numero: 1, nome: "Estruturação", mesInicio: 1, mesFim: 3, acoes: ["Iniciar terapia"] },
  { numero: 2, nome: "Consolidação", mesInicio: 4, mesFim: 9, acoes: ["Progredir carga"] },
];

const assessment = {
  id: "a1", dataAvaliacao: d("2025-06-01"), avaliador: medico, classificacaoRisco: "ALTO", riscoSugerido: "MUITO_ALTO",
  abordagemDefinida: "B", abordagemSugerida: "C", justificativaDecisao: "Paciente recusa infusão", tScoreMinimo: -2.8,
  fraxMaiorComDmo: 22, fraxQuadrilComDmo: 4, fraxMaiorSemDmo: null, fraxQuadrilSemDmo: null, sarcF: 5,
  preensaoKg: 14, sentarLevantar5xSeg: 18, tugSeg: 13, velocidadeMarchaMs: 0.7, circPanturrilhaCm: 30,
  justificativaMotor: { risco: { criterios: ["T-score <= -2,5"] }, sarcopenia: { justificativa: "Sarcopenia provável" } },
};

function paciente(): PacienteCompleto {
  const c1 = {
    id: "c1", status: "RENOVADO", motivoStatus: "Critérios parciais", tipoAbordagem: "A", versao: 1, dataInicio: d("2025-06-10"),
    dataFimPrevista: d("2025-12-10"), duracaoMeses: 6, planoAnteriorId: null, assessment, criadoPor: medico, justificativaAbordagem: null,
    objetivosPorFase: fases, followUps: [], prescriptions: [], interventions: [], appointments: [],
  };
  const c2 = {
    id: "c2", status: "ATIVO", motivoStatus: null, tipoAbordagem: "B", versao: 2, dataInicio: d("2026-01-05"), dataFimPrevista: d("2026-10-05"),
    duracaoMeses: 9, planoAnteriorId: "c1", assessment, criadoPor: medico, justificativaAbordagem: "Escalonamento após fratura", objetivosPorFase: fases,
    followUps: [
      followUp("2026-03-01", { adesaoPercent: 90, quedasNoPeriodo: 1, preensaoKg: 15 }),
      followUp("2026-06-01", { adesaoPercent: 70, quedasNoPeriodo: 2, novaFratura: true, novaFraturaLocal: "Rádio distal", preensaoKg: 17, eventosAdversos: [{ descricao: "Náusea", gravidade: "LEVE" }] }),
    ],
    prescriptions: [{
      id: "rx1", principioAtivo: "Ácido zoledrônico", via: "VENOSA", classe: "ANTIRREABSORTIVA", dose: "5 mg", periodicidade: "Anual", duracao: "3 anos",
      indicacao: "Osteoporose", status: "ATIVA", orientacoesPaciente: "Hidratar bem no dia", termoConsentimentoEm: d("2026-01-20"), criadoEm: d("2026-01-15"), prescritor: medico,
      administracoes: [{ data: d("2025-12-20"), lote: "L0" }, { data: d("2026-01-25"), lote: "L1" }],
      eventosAdversos: [{ data: d("2026-01-27"), gravidade: "GRAVE", descricao: "Reação de fase aguda intensa", conduta: "Internação" }],
    }],
    interventions: [{ id: "i1", frente: "FISIOTERAPEUTA", descricao: "Treino de equilíbrio", frequencia: "2x/semana", duracao: "12 semanas", ativa: true, responsavel: { nome: "Fisio" },
      metasMensuraveis: [{ indicador: "TUG", unidade: "s", operador: "MENOR_IGUAL", valorAlvo: 12, medicoes: [{ data: "2026-03-01", valor: 11 }] }] }],
    appointments: [
      { dataPrevista: d("2026-12-10"), frente: "MEDICO", descricao: "Reavaliação médica", status: "AGENDADO", responsavel: null },
      { dataPrevista: d("2026-02-04"), frente: "NUTRICIONISTA", descricao: "Reavaliação nutricional", status: "REALIZADO", responsavel: null },
      { dataPrevista: d("2026-03-04"), frente: "FISIOTERAPEUTA", descricao: "Reavaliação funcional", status: "FALTOU", responsavel: null },
    ],
  };
  return {
    id: "p1", nome: "Paciente Teste", dataNascimento: d("1950-03-01"), sexo: "FEMININO", imc: 22.4, statusJornada: "ATIVO",
    fraturas: [
      { id: "fr0", local: "Vértebra T12", data: d("2024-05-01"), mecanismo: "FRAGILIDADE" },
      { id: "fr1", local: "Rádio distal", data: d("2026-05-28"), mecanismo: "FRAGILIDADE" },
    ],
    assessments: [assessment],
    examOrders: [
      exame("CTX", "CTX", { status: "LAUDADO", dataResultado: d("2025-06-05"), carePlanId: null, momento: "BASELINE", resultado: { ctx: 700 } }),
      exame("CTX", "CTX", { status: "LAUDADO", dataResultado: d("2026-04-05"), resultado: { valores: { ctx: 300 } } }),
      exame("CTX", "CTX", { status: "LAUDADO", dataResultado: d("2026-09-05"), resultado: { valores: { ctx: 250 }, laudo: "ok" } }),
      exame("VIT_D_25", "25-OH-vitamina D", { dataPrevista: d("2026-11-01") }),
      exame("PTH", "PTH", { dataPrevista: d("2027-01-15") }),
      exame("P1NP", "P1NP", { dataPrevista: d("2027-09-15") }),
    ],
    carePlans: [c1, c2],
    planosPreventivos: [],
  } as unknown as PacienteCompleto;
}

const texto = (doc: Documento) => JSON.stringify(doc.blocos);
const secoes = (doc: Documento) => doc.blocos.filter((b): b is Extract<Bloco, { tipo: "secao" }> => b.tipo === "secao").map((b) => b.titulo);

describe("texto seguro para PDF", () => {
  it("troca símbolos que a Helvetica não desenha", () => {
    expect(textoPdf("TFGe ≥ 35 → ok ✓ ⚠ 1,5 µg ▲")).toBe("TFGe >= 35 -> ok OK ! 1,5 ug +");
    expect(textoPdf("Fêmur: ação, coração — “ok” • 1–2")).toBe('Fêmur: ação, coração — "ok" • 1–2');
    expect(textoPdf("emoji 😀 fora")).toBe("emoji  fora");
  });
  it("aplica em profundidade e preserva datas", () => {
    const dt = new Date();
    const r = sanitizarPdf({ a: ["≤ 1"], b: { c: "≥ 2", dt } });
    expect(r).toEqual({ a: ["<= 1"], b: { c: ">= 2", dt } });
    expect(r.b.dt).toBe(dt);
  });
});

describe("PDF do plano completo (seção 10.10)", () => {
  it("escolhe o plano ativo por padrão, ou o pedido", () => {
    const p = paciente();
    expect(escolherPlano(p)!.id).toBe("c2");
    expect(escolherPlano(p, "c1")!.id).toBe("c1");
    expect(escolherPlano(p, "outro")).toBeNull();
  });

  it("versão do paciente: linguagem simples, tratamentos, consultas, exames e sinais de alerta", () => {
    const p = paciente();
    const doc = relatorioPlano(p, escolherPlano(p)!, "paciente", HOJE);
    expect(doc.titulo).toBe("Meu plano de cuidado");
    expect(secoes(doc)).toEqual(["Seu plano", "Seus tratamentos", "O que cada profissional vai fazer com você", "Próximas consultas e reavaliações", "Exames que você precisa fazer", "Quando procurar a equipe antes da consulta"]);
    const t = texto(doc);
    expect(t).toContain("Plano de tratamento combinado");
    expect(t).toContain("Hidratar bem no dia");
    expect(t).toContain("Reavaliação médica"); // consulta futura
    expect(t).not.toContain("Reavaliação nutricional"); // já realizada
    expect(t).toContain("Atrasado"); // vitamina D vencida
    expect(t).toContain("PTH"); // dentro de 120 dias
    expect(t).not.toContain("P1NP"); // fora da janela: só contado
    expect(t).toContain("Outros 1 exame(s)");
    expect(t).toContain("Dor na coxa"); // antirreabsortivo
    expect(t).toContain("infusão"); // via venosa
    // nada técnico de equipe
    for (const termo of ["Critérios de evolução", "Reação de fase aguda", "CRM", "Sugestão do sistema"]) expect(t).not.toContain(termo);
  });

  it("versão da equipe: triagem, critérios sugeridos, indicadores, prescrições, eventos e histórico", () => {
    const p = paciente();
    const doc = relatorioPlano(p, escolherPlano(p)!, "equipe", HOJE);
    expect(secoes(doc)).toEqual(expect.arrayContaining(["Triagem que originou o plano", "Plano terapêutico", "Critérios de evolução", "Indicadores: baseline e valor atual", "Plano multidisciplinar", "Prescrições", "Eventos adversos", "Retornos registrados", "Exames do ciclo", "Agenda pendente", "Histórico de ciclos"]));
    const t = texto(doc);
    expect(t).toContain("Sugestão do sistema: risco muito alto, abordagem C. Decisão do profissional divergente: Paciente recusa infusão");
    expect(t).toContain("Escalonamento após fratura");
    expect(t).toContain("Há evento adverso grave registrado neste ciclo.");
    expect(t).toContain("Náusea"); // evento informado no retorno
    expect(t).toContain("TUG ≤ 12 s: 11 em 01/03/2026, atingida");
    expect(t).toContain("Nova fratura registrada em 01/06/2026");
    expect(t).toContain("v1");
    expect(t).toContain("Renovado: Critérios parciais");
    expect(doc.rodape).toMatch(/LGPD/);
  });

  it("sinais de alerta dependem dos tratamentos em uso", () => {
    expect(sinaisDeAlerta({ classes: [], vias: [] })).toHaveLength(3);
    expect(sinaisDeAlerta({ classes: ["ANTIRREABSORTIVA"], vias: ["INJETAVEL"] }).join(" ")).toMatch(/mandíbula/);
    expect(sinaisDeAlerta({ classes: ["SUPLEMENTO"], vias: ["ORAL_MANIPULADO"] }).join(" ")).not.toMatch(/mandíbula|infusão/);
  });
});

describe("relatório anual consolidado (seção 9)", () => {
  it("período: ano fechado vai até 31/12, ano em curso até hoje", () => {
    expect(periodoAnual(2025, HOJE).parcial).toBe(false);
    expect(periodoAnual(2025, HOJE).fim.toISOString().slice(0, 10)).toBe("2025-12-31");
    const atual = periodoAnual(2026, HOJE);
    expect(atual.parcial).toBe(true);
    expect(atual.fim).toBe(HOJE);
  });

  it("consolida só o que aconteceu no ano", () => {
    const r = resumoAnual(paciente(), 2026, HOJE);
    expect(r.ciclos.map((c) => c.id)).toEqual(["c2"]);
    expect(r.triagens).toHaveLength(0);
    expect(r.retornos).toBe(2);
    expect(r.adesaoMedia).toBe(80);
    expect(r.adesaoUltima).toBe(70);
    expect(r.quedas).toBe(3);
    // fratura do retorno e a do registro são a mesma (sem duplicar); a de 2024 fica fora
    expect(r.fraturas).toHaveLength(1);
    expect(r.fraturas[0].local).toBe("Rádio distal");
    expect(r.eventos.map((e) => e.gravidade)).toEqual(["GRAVE", "LEVE"]);
    expect(r.administracoes).toBe(1); // a de 12/2025 é do ano anterior
    expect(r.examesLaudados).toBe(2);
    expect(r.examesPendentesVencidos).toBe(1);
    expect(r.consultas).toEqual({ realizadas: 1, faltas: 1, canceladas: 0, agendadas: 0 });
    const ctx = r.indicadores.find((x) => x.serie.indicador.chave === "ctx")!;
    expect([ctx.primeiro.valor, ctx.ultimo?.valor, ctx.tendencia]).toEqual([300, 250, "MELHORA"]);
  });

  it("ano anterior traz o ciclo e a triagem daquele ano", () => {
    const r = resumoAnual(paciente(), 2025, HOJE);
    expect(r.ciclos.map((c) => c.id)).toEqual(["c1"]);
    expect(r.triagens).toHaveLength(1);
    expect(r.administracoes).toBe(1);
    expect(r.fraturas).toHaveLength(0);
  });

  it("documento traz alertas de fratura e adesão e o aviso de sugestão", () => {
    const doc = relatorioAnual(paciente(), 2026, HOJE);
    const t = texto(doc);
    expect(doc.titulo).toBe("Relatório anual consolidado 2026");
    expect(t).toContain("Nova fratura no período: Rádio distal");
    expect(t).toContain("Adesão de 70% no último retorno do período, abaixo da meta de 80%.");
    expect(t).toContain("sugestões do sistema");
  });
});

describe("renderização em PDF", () => {
  it("gera PDF válido para os três documentos", async () => {
    const p = paciente();
    const docs = [relatorioPlano(p, escolherPlano(p)!, "paciente", HOJE), relatorioPlano(p, escolherPlano(p)!, "equipe", HOJE), relatorioAnual(p, 2026, HOJE)];
    for (const doc of docs) {
      const buf = await renderToBuffer(createElement(RelatorioPdf, { doc }) as Parameters<typeof renderToBuffer>[0]);
      expect(buf.subarray(0, 4).toString()).toBe("%PDF");
      expect(buf.length).toBeGreaterThan(3000);
    }
  }, 30000);
});
