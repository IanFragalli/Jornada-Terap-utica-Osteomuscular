import { describe, expect, it } from "vitest";
import { dataPrevistaMomento, momentosParaDuracao, situacaoPrazo, sugerirExamesMomento, diasDeAtraso, CAMPOS_RESULTADO } from "@/lib/clinical/jornada-exames";
import { CATALOGO_POR_MOMENTO } from "@/lib/clinical/exames";
import { avaliarTriagem } from "@/lib/triage/engine";

const resultadoBase = avaliarTriagem(
  { sexo: "MASCULINO", dataNascimento: new Date("1950-01-01"), pesoKg: 70, alturaCm: 170, historicoFamiliarFratura: false, tabagismo: false, corticoideUso: false, corticoideDoseMgDia: null, corticoideMeses: null, menopausa: false, idadeMenopausa: null, fraturas: [] },
  {
    dataAvaliacao: new Date("2026-11-28"),
    anamnese: { doencasOsseas: [], perdaPesoInvoluntaria: false, fraquezaPercebida: false, dificuldadeEscadas: false, quedasRecorrentes: false },
    funcional: { sarcF: { forca: 0, ajudaCaminhar: 0, levantarCadeira: 0, subirEscadas: 0, quedas: 0 }, quedasUltimos12m: 0 },
    fisico: {},
  },
);
const ctx = { sexo: "MASCULINO" as const, imc: 24.2, doencasOsseas: [], resultado: resultadoBase };

describe("geração de exames por momento", () => {
  it("momentos cabem na duração do plano", () => {
    expect(momentosParaDuracao(3)).toEqual(["BASELINE", "M3"]);
    expect(momentosParaDuracao(6)).toEqual(["BASELINE", "M3", "M6"]);
    expect(momentosParaDuracao(9)).toEqual(["BASELINE", "M3", "M6", "M9"]);
    expect(momentosParaDuracao(12)).toEqual(["BASELINE", "M3", "M6", "M9", "M12"]);
    expect(() => momentosParaDuracao(2)).toThrow();
    expect(() => momentosParaDuracao(13)).toThrow();
  });

  it("data prevista soma os meses do momento sem pular o fim do mês", () => {
    expect(dataPrevistaMomento(new Date(2026, 0, 15), "M3")).toEqual(new Date(2026, 3, 15));
    expect(dataPrevistaMomento(new Date(2026, 10, 30), "M3")).toEqual(new Date(2027, 1, 28));
    expect(dataPrevistaMomento(new Date(2026, 0, 15), "BASELINE")).toEqual(new Date(2026, 0, 15));
  });

  it("3 meses: cálcio, vitamina D, PTH, função renal, CTX, P1NP e reavaliação funcional", () => {
    const codigos = sugerirExamesMomento("M3", ctx).map((e) => e.codigo);
    expect(codigos).toEqual(["CALCIO", "VIT_D_25", "PTH", "CREATININA_TFG", "CTX", "P1NP", "FUNCIONAL_REAVAL"]);
  });

  it("6 meses: DXA só condicional (desmarcada)", () => {
    const dxa = sugerirExamesMomento("M6", ctx).find((e) => e.codigo === "DXA_COLUNA_FEMUR")!;
    expect(dxa.preSelecionado).toBe(false);
    expect(dxa.condicao).toMatch(/mudança terapêutica/);
  });

  it("12 meses: DXA completa marcada; radiografia de coluna condicional", () => {
    const ex = sugerirExamesMomento("M12", ctx);
    expect(ex.find((e) => e.codigo === "DXA_COLUNA_FEMUR")!.preSelecionado).toBe(true);
    expect(ex.find((e) => e.codigo === "RX_COLUNA_TL")!.preSelecionado).toBe(false);
  });

  it("baseline masculino inclui testosterona e não estradiol", () => {
    const codigos = sugerirExamesMomento("BASELINE", ctx).map((e) => e.codigo);
    expect(codigos).toContain("TESTOSTERONA");
    expect(codigos).not.toContain("ESTRADIOL");
  });

  it("todo exame do catálogo tem justificativa padrão", () => {
    for (const lista of Object.values(CATALOGO_POR_MOMENTO)) for (const e of lista) expect(e.justificativaPadrao.trim().length).toBeGreaterThan(3);
  });

  it("exames das regras de segurança têm campos estruturados", () => {
    expect(CAMPOS_RESULTADO.CALCIO.map((c) => c.chave)).toContain("calcioTotal");
    expect(CAMPOS_RESULTADO.VIT_D_25.map((c) => c.chave)).toContain("vitD25");
    expect(CAMPOS_RESULTADO.CREATININA_TFG.map((c) => c.chave)).toContain("tfge");
  });
});

describe("alerta de exame vencido", () => {
  const hoje = new Date(2026, 10, 28);
  it("pendente com data prevista passada está vencido", () => {
    expect(situacaoPrazo({ status: "PENDENTE", dataPrevista: new Date(2026, 10, 27) }, hoje)).toBe("VENCIDO");
    expect(situacaoPrazo({ status: "COLETADO", dataPrevista: new Date(2026, 9, 1) }, hoje)).toBe("VENCIDO");
    expect(diasDeAtraso(new Date(2026, 10, 18), hoje)).toBe(10);
  });
  it("vence hoje ainda está no prazo (próximo)", () => {
    expect(situacaoPrazo({ status: "PENDENTE", dataPrevista: hoje }, hoje)).toBe("PROXIMO");
  });
  it("até 15 dias: próximo; depois: no prazo", () => {
    expect(situacaoPrazo({ status: "PENDENTE", dataPrevista: new Date(2026, 11, 13) }, hoje)).toBe("PROXIMO");
    expect(situacaoPrazo({ status: "PENDENTE", dataPrevista: new Date(2026, 11, 14) }, hoje)).toBe("NO_PRAZO");
  });
  it("laudado nunca vence; sem data não tem prazo", () => {
    expect(situacaoPrazo({ status: "LAUDADO", dataPrevista: new Date(2020, 0, 1) }, hoje)).toBe("CONCLUIDO");
    expect(situacaoPrazo({ status: "PENDENTE", dataPrevista: null }, hoje)).toBe("SEM_PRAZO");
  });
});

describe("formato do resultado gravado", () => {
  it("lê { valores, laudo } (canônico) e valores na raiz (legado)", async () => {
    const { valoresResultado } = await import("@/lib/clinical/jornada-exames");
    expect(valoresResultado({ valores: { ctx: 300, tfge: 70 }, laudo: "texto" })).toEqual({ ctx: 300, tfge: 70 });
    expect(valoresResultado({ ctx: 300 })).toEqual({ ctx: 300 });
    expect(valoresResultado({ laudo: "só texto" })).toBeNull();
    expect(valoresResultado(null)).toBeNull();
    expect(valoresResultado({ valores: { ctx: "300", vitD25: 25 } })).toEqual({ vitD25: 25 });
  });
});
