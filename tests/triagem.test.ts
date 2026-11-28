import { describe, expect, it } from "vitest";
import { avaliarTriagem, calcularImc } from "@/lib/triage/engine";
import type { PacienteTriagem, TriagemInput } from "@/lib/triage/schema";
import { sugerirExamesBaseline } from "@/lib/clinical/exames";

const REF = new Date("2026-11-28");

function paciente(p: Partial<PacienteTriagem> = {}): PacienteTriagem {
  return {
    sexo: "FEMININO",
    dataNascimento: new Date("1970-06-01"), // 56 anos
    pesoKg: 65,
    alturaCm: 165, // IMC 23,9
    historicoFamiliarFratura: false,
    tabagismo: false,
    corticoideUso: false,
    corticoideDoseMgDia: null,
    corticoideMeses: null,
    menopausa: true,
    idadeMenopausa: 50,
    fraturas: [],
    ...p,
  };
}

function triagem(t: { anamnese?: Partial<TriagemInput["anamnese"]>; funcional?: Partial<TriagemInput["funcional"]>; fisico?: Partial<TriagemInput["fisico"]> } = {}): TriagemInput {
  return {
    dataAvaliacao: REF,
    anamnese: { doencasOsseas: [], perdaPesoInvoluntaria: false, fraquezaPercebida: false, dificuldadeEscadas: false, quedasRecorrentes: false, ...t.anamnese },
    funcional: {
      sarcF: { forca: 0, ajudaCaminhar: 0, levantarCadeira: 0, subirEscadas: 0, quedas: 0 },
      fraxMaiorSemDmo: 5, fraxQuadrilSemDmo: 0.5, fraxMaiorComDmo: null, fraxQuadrilComDmo: null,
      fraxLimiarMaior: 10, fraxLimiarQuadril: 3, tScoreMinimo: -1.5, quedasUltimos12m: 0,
      ...t.funcional,
    },
    fisico: { preensaoKg: 24, sentarLevantar5xSeg: 10, tugSeg: 9, velocidadeMarchaMs: 1.1, circPanturrilhaCm: 35, apoioUnipodalSeg: 20, ...t.fisico },
  };
}

const fratura = (mesesAtras: number, mecanismo: "FRAGILIDADE" | "TRAUMA_ALTA_ENERGIA" = "FRAGILIDADE") => {
  const d = new Date(REF); d.setMonth(d.getMonth() - mesesAtras);
  return { local: "Punho", data: d, mecanismo };
};

describe("classificação de risco — quatro níveis", () => {
  it("BAIXO: sem fatores maiores, FRAX abaixo do limiar, função preservada → Abordagem A", () => {
    const r = avaliarTriagem(paciente(), triagem());
    expect(r.risco.nivel).toBe("BAIXO");
    expect(r.abordagem.sugerida).toBe("A");
    expect(r.abordagem.permitidas).toEqual(["A"]);
  });

  it("MODERADO: 1 fator maior (tabagismo), sem fratura", () => {
    const r = avaliarTriagem(paciente({ tabagismo: true }), triagem());
    expect(r.risco.nivel).toBe("MODERADO");
    expect(r.abordagem.permitidas).toEqual(["A", "B"]);
    expect(r.abordagem.sugerida).toBe("A");
  });

  it("2 fatores maiores sem fratura: MODERADO; 3 fatores: ALTO", () => {
    const dois = avaliarTriagem(paciente({ tabagismo: true, historicoFamiliarFratura: true }), triagem());
    expect(dois.risco.nivel).toBe("MODERADO");
    const tres = avaliarTriagem(paciente({ tabagismo: true, historicoFamiliarFratura: true, pesoKg: 48 }), triagem());
    expect(tres.fatoresMaiores).toHaveLength(3);
    expect(tres.risco.nivel).toBe("ALTO");
    expect(tres.risco.criterios[0]).toMatch(/3 fatores maiores/);
  });

  it("MODERADO: FRAX próximo ao limiar sem fatores maiores", () => {
    const r = avaliarTriagem(paciente(), triagem({ funcional: { fraxMaiorSemDmo: 9 } }));
    expect(r.frax.status).toBe("PROXIMO");
    expect(r.risco.nivel).toBe("MODERADO");
  });

  it("MODERADO: função não preservada impede baixo risco", () => {
    const r = avaliarTriagem(paciente(), triagem({ fisico: { tugSeg: 25 } }));
    expect(r.funcaoPreservada).toBe(false);
    expect(r.risco.nivel).toBe("MODERADO");
  });

  it("ALTO: T-score ≤ -2,5 sem fratura → Abordagem B", () => {
    const r = avaliarTriagem(paciente(), triagem({ funcional: { tScoreMinimo: -2.5 } }));
    expect(r.risco.nivel).toBe("ALTO");
    expect(r.abordagem.sugerida).toBe("B");
  });

  it("ALTO: fratura por fragilidade antiga (≥ 24 meses)", () => {
    const r = avaliarTriagem(paciente({ fraturas: [fratura(36)] }), triagem());
    expect(r.risco.nivel).toBe("ALTO");
  });

  it("ALTO: FRAX acima do limiar (prioriza FRAX com DMO)", () => {
    const r = avaliarTriagem(paciente(), triagem({ funcional: { fraxMaiorSemDmo: 5, fraxMaiorComDmo: 12 } }));
    expect(r.frax.base).toBe("COM_DMO");
    expect(r.frax.status).toBe("ACIMA");
    expect(r.risco.nivel).toBe("ALTO");
  });

  it("ALTO: FRAX de quadril acima do limiar mesmo com fratura maior abaixo", () => {
    const r = avaliarTriagem(paciente(), triagem({ funcional: { fraxQuadrilSemDmo: 3 } }));
    expect(r.risco.nivel).toBe("ALTO");
  });

  it("fratura por trauma de alta energia não conta como fragilidade", () => {
    const r = avaliarTriagem(paciente({ fraturas: [fratura(6, "TRAUMA_ALTA_ENERGIA")] }), triagem());
    expect(r.risco.nivel).toBe("BAIXO");
  });

  it("MUITO ALTO: fratura recente (< 24 meses) → Abordagem C", () => {
    const r = avaliarTriagem(paciente({ fraturas: [fratura(23)] }), triagem());
    expect(r.risco.nivel).toBe("MUITO_ALTO");
    expect(r.abordagem.sugerida).toBe("C");
  });

  it("MUITO ALTO: múltiplas fraturas antigas", () => {
    const r = avaliarTriagem(paciente({ fraturas: [fratura(40), fratura(60)] }), triagem());
    expect(r.risco.nivel).toBe("MUITO_ALTO");
  });

  it("MUITO ALTO: T-score ≤ -3,0 com fratura", () => {
    const r = avaliarTriagem(paciente({ fraturas: [fratura(48)] }), triagem({ funcional: { tScoreMinimo: -3.0 } }));
    expect(r.risco.nivel).toBe("MUITO_ALTO");
  });

  it("T-score ≤ -3,0 sem fratura é ALTO e sugere C", () => {
    const r = avaliarTriagem(paciente(), triagem({ funcional: { tScoreMinimo: -3.2 } }));
    expect(r.risco.nivel).toBe("ALTO");
    expect(r.abordagem.sugerida).toBe("C");
  });

  it("MUITO ALTO: corticoide em dose alta e prolongado", () => {
    const r = avaliarTriagem(paciente({ corticoideUso: true, corticoideDoseMgDia: 10, corticoideMeses: 6 }), triagem());
    expect(r.risco.nivel).toBe("MUITO_ALTO");
  });

  it("corticoide em dose baixa ≥ 3 meses é fator maior (moderado)", () => {
    const r = avaliarTriagem(paciente({ corticoideUso: true, corticoideDoseMgDia: 5, corticoideMeses: 6 }), triagem());
    expect(r.fatoresMaiores.map((f) => f.codigo)).toContain("CORTICOIDE");
    expect(r.risco.nivel).toBe("MODERADO");
  });
});

describe("limiares da especificação", () => {
  it("idade ≥ 65 é fator; 64 não é", () => {
    expect(avaliarTriagem(paciente({ dataNascimento: new Date("1961-06-01") }), triagem()).fatoresMaiores.map((f) => f.codigo)).toContain("IDADE");
    expect(avaliarTriagem(paciente({ dataNascimento: new Date("1962-12-01") }), triagem()).fatoresMaiores.map((f) => f.codigo)).not.toContain("IDADE");
  });

  it("IMC < 19 é baixo peso", () => {
    expect(calcularImc(50, 165)).toBe(18.4);
    expect(avaliarTriagem(paciente({ pesoKg: 50 }), triagem()).fatoresMaiores.map((f) => f.codigo)).toContain("BAIXO_PESO");
  });

  it("SARC-F ≥ 4 é positivo; 3 não é", () => {
    const s3 = avaliarTriagem(paciente(), triagem({ funcional: { sarcF: { forca: 1, ajudaCaminhar: 1, levantarCadeira: 1, subirEscadas: 0, quedas: 0 } } }));
    const s4 = avaliarTriagem(paciente(), triagem({ funcional: { sarcF: { forca: 2, ajudaCaminhar: 1, levantarCadeira: 1, subirEscadas: 0, quedas: 0 } } }));
    expect(s3.sarcF).toEqual({ score: 3, positivo: false });
    expect(s4.sarcF).toEqual({ score: 4, positivo: true });
  });

  it("preensão: < 16 kg mulher, < 27 kg homem", () => {
    const pre = (sexo: "FEMININO" | "MASCULINO", kg: number) =>
      avaliarTriagem(paciente({ sexo, menopausa: false, idadeMenopausa: null }), triagem({ fisico: { preensaoKg: kg } })).achadosFisicos.find((a) => a.codigo === "PREENSAO")!.alterado;
    expect(pre("FEMININO", 15.9)).toBe(true);
    expect(pre("FEMININO", 16)).toBe(false);
    expect(pre("MASCULINO", 26.9)).toBe(true);
    expect(pre("MASCULINO", 27)).toBe(false);
  });

  it("sentar-levantar > 15 s, TUG > 20 s, marcha < 0,8 m/s, panturrilha < 31 cm", () => {
    const alt = (fisico: Partial<TriagemInput["fisico"]>, codigo: string) =>
      avaliarTriagem(paciente(), triagem({ fisico })).achadosFisicos.find((a) => a.codigo === codigo)!.alterado;
    expect(alt({ sentarLevantar5xSeg: 15 }, "SENTAR_LEVANTAR")).toBe(false);
    expect(alt({ sentarLevantar5xSeg: 15.1 }, "SENTAR_LEVANTAR")).toBe(true);
    expect(alt({ tugSeg: 20 }, "TUG")).toBe(false);
    expect(alt({ tugSeg: 20.1 }, "TUG")).toBe(true);
    expect(alt({ velocidadeMarchaMs: 0.8 }, "MARCHA")).toBe(false);
    expect(alt({ velocidadeMarchaMs: 0.79 }, "MARCHA")).toBe(true);
    expect(alt({ circPanturrilhaCm: 31 }, "PANTURRILHA")).toBe(false);
    expect(alt({ circPanturrilhaCm: 30.9 }, "PANTURRILHA")).toBe(true);
  });
});

describe("sarcopenia e abordagem", () => {
  it("sarcopenia grave em alto risco sugere C", () => {
    const r = avaliarTriagem(paciente(), triagem({ funcional: { tScoreMinimo: -2.7 }, fisico: { preensaoKg: 12, circPanturrilhaCm: 29, velocidadeMarchaMs: 0.6 } }));
    expect(r.sarcopenia.status).toBe("GRAVE");
    expect(r.risco.nivel).toBe("ALTO");
    expect(r.abordagem.sugerida).toBe("C");
  });

  it("sarcopenia confirmada em risco moderado sugere B", () => {
    const r = avaliarTriagem(paciente({ tabagismo: true }), triagem({ fisico: { preensaoKg: 12, circPanturrilhaCm: 29 } }));
    expect(r.sarcopenia.status).toBe("CONFIRMADA");
    expect(r.abordagem.sugerida).toBe("B");
  });
});

describe("exames baseline", () => {
  it("gera lista com justificativa e filtra por sexo", () => {
    const r = avaliarTriagem(paciente(), triagem());
    const ex = sugerirExamesBaseline({ sexo: "FEMININO", imc: r.imc, doencasOsseas: [], resultado: r });
    const codigos = ex.map((e) => e.codigo);
    expect(codigos).toContain("ESTRADIOL");
    expect(codigos).not.toContain("TESTOSTERONA");
    expect(ex.every((e) => e.justificativaPadrao.length > 0)).toBe(true);
    expect(ex.find((e) => e.codigo === "DXA_COLUNA_FEMUR")!.preSelecionado).toBe(true);
    expect(ex.find((e) => e.codigo === "ELETROFORESE")!.preSelecionado).toBe(false);
  });

  it("pré-seleciona antebraço em hiperparatireoidismo", () => {
    const r = avaliarTriagem(paciente(), triagem({ anamnese: { doencasOsseas: ["HIPERPARATIREOIDISMO"] } }));
    const ex = sugerirExamesBaseline({ sexo: "FEMININO", imc: r.imc, doencasOsseas: ["HIPERPARATIREOIDISMO"], resultado: r });
    expect(ex.find((e) => e.codigo === "DXA_ANTEBRACO")!.preSelecionado).toBe(true);
  });
});
