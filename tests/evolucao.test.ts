import { describe, expect, it } from "vitest";
import { alertasEvolucao, avaliarCriterios, montarSeries, type ExameEvolucao, type RetornoEvolucao } from "@/lib/clinical/evolucao";

const d = (s: string) => new Date(`${s}T12:00:00Z`);
const triagem = { data: d("2026-01-10"), valores: { preensaoKg: 14, sentarLevantar5xSeg: 17, tugSeg: 12, velocidadeMarchaMs: 0.7, circPanturrilhaCm: 30 } };
const retorno = (data: string, r: Partial<RetornoEvolucao> = {}): RetornoEvolucao => ({
  id: data, data: d(data), adesaoPercent: 90, quedasNoPeriodo: 0, novaFratura: false, valores: {}, eventosGraves: 0, proximoRetorno: null, ...r,
});
const exame = (codigo: string, data: string, valores: Record<string, number>): ExameEvolucao => ({ codigo, status: "LAUDADO", dataResultado: d(data), valores });
const serie = (series: ReturnType<typeof montarSeries>, chave: string) => series.find((s) => s.indicador.chave === chave)!;

describe("séries de evolução", () => {
  it("junta triagem, retornos e exames em ordem de data, com variação vs. baseline", () => {
    const series = montarSeries({
      sexo: "FEMININO",
      triagem,
      retornos: [retorno("2026-04-10", { valores: { preensaoKg: 17, tugSeg: 10 } })],
      exames: [exame("FUNCIONAL_REAVAL", "2026-02-10", { preensaoKg: 15 })],
    });
    const p = serie(series, "preensaoKg");
    expect(p.pontos.map((x) => [x.data.slice(0, 10), x.valor, x.origem])).toEqual([
      ["2026-01-10", 14, "TRIAGEM"],
      ["2026-02-10", 15, "EXAME"],
      ["2026-04-10", 17, "RETORNO"],
    ]);
    expect(p.variacao).toBe(3);
    expect(p.variacaoPct).toBe(21.4);
    expect(p.tendencia).toBe("MELHORA");
    // TUG: menor é melhor
    expect(serie(series, "tugSeg").tendencia).toBe("MELHORA");
  });

  it("referências da especificação: preensão por sexo, TUG > 20, marcha < 0,8", () => {
    const f = montarSeries({ sexo: "FEMININO", triagem, retornos: [], exames: [] });
    expect(serie(f, "preensaoKg").referencia!.valor).toBe(16);
    expect(serie(f, "preensaoKg").atualAlterado).toBe(true); // 14 < 16
    expect(serie(f, "velocidadeMarchaMs").atualAlterado).toBe(true); // 0,7 < 0,8
    expect(serie(f, "tugSeg").atualAlterado).toBe(false); // 12 ≤ 20
    const m = montarSeries({ sexo: "MASCULINO", triagem, retornos: [], exames: [] });
    expect(serie(m, "preensaoKg").referencia!.valor).toBe(27);
  });

  it("ignora exames não laudados e um único ponto não tem tendência", () => {
    const s = montarSeries({ sexo: "FEMININO", triagem: null, retornos: [], exames: [{ ...exame("CTX", "2026-01-10", { ctx: 500 }) }, { codigo: "CTX", status: "COLETADO", dataResultado: d("2026-04-10"), valores: { ctx: 300 } }] });
    expect(serie(s, "ctx").pontos).toHaveLength(1);
    expect(serie(s, "ctx").tendencia).toBe("SEM_DADOS");
  });
});

describe("critérios de evolução por abordagem (seção 8)", () => {
  const base = { classesTerapia: [] as ("ANTIRREABSORTIVA" | "ANABOLICA")[], eventosGravesPrescricoes: 0 };

  it("A: massa mantida, melhora funcional, DMO estável, sem quedas", () => {
    const retornos = [retorno("2026-04-10", { valores: { preensaoKg: 17 } })];
    const series = montarSeries({
      sexo: "FEMININO", triagem, retornos,
      exames: [exame("BIOIMPEDANCIA", "2026-01-12", { massaMuscular: 38 }), exame("BIOIMPEDANCIA", "2026-04-12", { massaMuscular: 38 }), exame("DXA_COLUNA_FEMUR", "2026-01-12", { dmoColuna: 0.81 }), exame("DXA_COLUNA_FEMUR", "2026-07-12", { dmoColuna: 0.8 })],
    });
    const c = avaliarCriterios({ ...base, abordagem: "A", series, retornos });
    expect(c.map((x) => [x.codigo, x.status])).toEqual([
      ["MASSA_MUSCULAR_MANTIDA", "ATINGIDO"],
      ["MELHORA_FUNCIONAL", "ATINGIDO"],
      ["DMO_ESTAVEL", "ATINGIDO"],
      ["SEM_QUEDAS", "ATINGIDO"],
    ]);
    expect(c[2].justificativa).toMatch(/estável \(LSC 5,3%\)/); // -1,2% < LSC

  });

  it("B: CTX deve cair com antirreabsortiva; adesão média ≥ 80%; nova fratura reprova", () => {
    const retornos = [retorno("2026-04-10", { adesaoPercent: 70 }), retorno("2026-07-10", { adesaoPercent: 85, novaFratura: true, novaFraturaLocal: "Rádio distal" })];
    const series = montarSeries({ sexo: "FEMININO", triagem, retornos, exames: [exame("CTX", "2026-01-12", { ctx: 600 }), exame("CTX", "2026-04-12", { ctx: 250 })] });
    const c = avaliarCriterios({ ...base, abordagem: "B", series, retornos, classesTerapia: ["ANTIRREABSORTIVA"] });
    const st = Object.fromEntries(c.map((x) => [x.codigo, x.status]));
    expect(st.MARCADORES_CONFORME_TERAPIA).toBe("ATINGIDO");
    expect(st.ADESAO).toBe("ATINGIDO"); // último retorno 85%
    expect(st.SEM_NOVA_FRATURA).toBe("NAO_ATINGIDO");
    expect(st.MASSA_MUSCULAR_GANHO).toBe("SEM_DADOS");
  });

  it("B: anabólica espera aumento de P1NP; sem terapia farmacológica o critério fica sem dados", () => {
    const retornos = [retorno("2026-04-10")];
    const series = montarSeries({ sexo: "FEMININO", triagem, retornos, exames: [exame("P1NP", "2026-01-12", { p1np: 40 }), exame("P1NP", "2026-04-12", { p1np: 90 })] });
    expect(avaliarCriterios({ ...base, abordagem: "B", series, retornos, classesTerapia: ["ANABOLICA"] })[0].status).toBe("ATINGIDO");
    expect(avaliarCriterios({ ...base, abordagem: "B", series, retornos })[0].status).toBe("SEM_DADOS");
  });

  it("C: controle de marcadores usa os limiares de segurança e evento grave reprova", () => {
    const retornos = [retorno("2026-04-10")];
    const series = montarSeries({ sexo: "FEMININO", triagem, retornos, exames: [exame("CALCIO", "2026-04-12", { calcioTotal: 8.3 }), exame("VIT_D_25", "2026-04-12", { vitD25: 31 })] });
    const c = avaliarCriterios({ ...base, abordagem: "C", series, retornos, eventosGravesPrescricoes: 1 });
    const st = Object.fromEntries(c.map((x) => [x.codigo, x.status]));
    expect(c).toHaveLength(7);
    expect(st.CONTROLE_MARCADORES).toBe("NAO_ATINGIDO");
    expect(st.SEM_EA_GRAVE).toBe("NAO_ATINGIDO");
    expect(st.SEM_NOVA_FRATURA).toBe("ATINGIDO");
  });
});

describe("DMO com variação mínima significativa (ISCD)", () => {
  const dxa = (a: number, b: number, chave = "dmoColuna") => montarSeries({ sexo: "FEMININO", triagem: null, retornos: [], exames: [exame("DXA_COLUNA_FEMUR", "2026-01-12", { [chave]: a }), exame("DXA_COLUNA_FEMUR", "2027-01-12", { [chave]: b })] });
  const st = (series: ReturnType<typeof montarSeries>) => avaliarCriterios({ classesTerapia: [], eventosGravesPrescricoes: 0, abordagem: "A", series, retornos: [] }).find((c) => c.codigo === "DMO_ESTAVEL")!;

  it("coluna: perda de 5% fica dentro do LSC de 5,3%; perda de 6% é significativa", () => {
    expect(serie(dxa(1.0, 0.95), "dmoColuna").tendencia).toBe("SEM_MUDANCA");
    expect(st(dxa(1.0, 0.95)).status).toBe("ATINGIDO");
    expect(serie(dxa(1.0, 0.94), "dmoColuna").tendencia).toBe("PIORA");
    expect(st(dxa(1.0, 0.94)).status).toBe("NAO_ATINGIDO");
  });

  it("fêmur total usa LSC de 5,0%; ganho acima do LSC é significativo", () => {
    expect(serie(dxa(0.8, 0.84, "dmoFemurTotal"), "dmoFemurTotal").tendencia).toBe("MELHORA"); // +5%
    expect(serie(dxa(0.8, 0.83, "dmoFemurTotal"), "dmoFemurTotal").tendencia).toBe("SEM_MUDANCA"); // +3,75%
  });
});

describe("alertas do acompanhamento", () => {
  it("adesão baixa, nova fratura, queda, retorno vencido e função alterada", () => {
    const retornos = [retorno("2026-10-01", { adesaoPercent: 60, quedasNoPeriodo: 1, novaFratura: true, proximoRetorno: d("2026-11-01"), valores: { tugSeg: 22 } })];
    const series = montarSeries({ sexo: "FEMININO", triagem, retornos, exames: [] });
    const a = alertasEvolucao({ retornos, series, hoje: d("2026-11-28"), inicioPlano: d("2026-01-10") }).map((x) => x.codigo);
    expect(a).toEqual(expect.arrayContaining(["ADESAO_BAIXA", "NOVA_FRATURA", "QUEDA", "RETORNO_VENCIDO", "FUNCAO_ALTERADA"]));
  });

  it("sem retorno após 30 dias do início do plano", () => {
    const series = montarSeries({ sexo: "FEMININO", triagem, retornos: [], exames: [] });
    expect(alertasEvolucao({ retornos: [], series, hoje: d("2026-02-15"), inicioPlano: d("2026-01-10") }).map((x) => x.codigo)).toEqual(["SEM_RETORNO"]);
    expect(alertasEvolucao({ retornos: [], series, hoje: d("2026-02-05"), inicioPlano: d("2026-01-10") })).toEqual([]);
  });
});
