import { describe, expect, it } from "vitest";
import { alertaProteina, descreverAlvo, gerarAgenda, metaAtingida, modelosIntervencao, situacaoMeta, DIAS_REAVALIACAO } from "@/lib/clinical/multidisciplinar";

const ctx = { sexo: "FEMININO" as const, sarcopenia: false, duracaoMeses: 12 };

describe("modelos de intervenção", () => {
  it("cobre as quatro frentes", () => {
    const frentes = new Set(modelosIntervencao(ctx).map((m) => m.frente));
    expect(Array.from(frentes).sort()).toEqual(["EDUCADOR_FISICO", "FISIOTERAPEUTA", "MEDICO", "NUTRICIONISTA"]);
  });

  it("toda intervenção tem frequência, duração, critério de progressão e ao menos uma meta", () => {
    for (const m of modelosIntervencao(ctx)) {
      expect(m.frequencia.length).toBeGreaterThan(0);
      expect(m.duracao.length).toBeGreaterThan(0);
      expect(m.criterioProgressao.length).toBeGreaterThan(0);
      expect(m.metas.length).toBeGreaterThan(0);
    }
  });

  it("valores da especificação: cálcio 1.000–1.200 mg/dia, proteína 25–30 g por refeição", () => {
    const m = modelosIntervencao(ctx);
    expect(m.find((x) => x.codigo === "NUT_CALCIO")!.metas[0]).toMatchObject({ operador: "ENTRE", valorAlvo: 1000, valorAlvoMax: 1200 });
    expect(m.find((x) => x.codigo === "NUT_PROTEINA")!.metas[1]).toMatchObject({ valorAlvo: 25, valorAlvoMax: 30 });
  });

  it("proteína: 1,0–1,2 g/kg sem sarcopenia; 1,2–1,5 g/kg com sarcopenia", () => {
    expect(modelosIntervencao(ctx).find((x) => x.codigo === "NUT_PROTEINA")!.metas[0]).toMatchObject({ valorAlvo: 1.0, valorAlvoMax: 1.2 });
    expect(modelosIntervencao({ ...ctx, sarcopenia: true }).find((x) => x.codigo === "NUT_PROTEINA")!.metas[0]).toMatchObject({ valorAlvo: 1.2, valorAlvoMax: 1.5 });
  });

  it("metas de força usam o corte por sexo; frequências da especificação", () => {
    const f = modelosIntervencao(ctx);
    const h = modelosIntervencao({ ...ctx, sexo: "MASCULINO" });
    expect(f.find((x) => x.codigo === "EF_RESISTIDO")!.metas[0].valorAlvo).toBe(16);
    expect(h.find((x) => x.codigo === "EF_RESISTIDO")!.metas[0].valorAlvo).toBe(27);
    expect(f.find((x) => x.codigo === "FISIO_RESISTENCIA")!.frequencia).toBe("2–3x/semana");
    expect(f.find((x) => x.codigo === "FISIO_EQUILIBRIO")!.frequencia).toBe("3x/semana");
  });

  it("metas sem número na especificação ficam a definir", () => {
    expect(modelosIntervencao(ctx).find((x) => x.codigo === "NUT_VITD")!.metas[0].valorAlvo).toBeNull();
  });
});

describe("metas", () => {
  it("avalia operadores", () => {
    expect(metaAtingida({ operador: "MAIOR_IGUAL", valorAlvo: 16 }, 16)).toBe(true);
    expect(metaAtingida({ operador: "MENOR_IGUAL", valorAlvo: 15 }, 15.5)).toBe(false);
    expect(metaAtingida({ operador: "ENTRE", valorAlvo: 1000, valorAlvoMax: 1200 }, 1100)).toBe(true);
    expect(metaAtingida({ operador: "ENTRE", valorAlvo: 1000, valorAlvoMax: 1200 }, 1300)).toBe(false);
    expect(metaAtingida({ operador: "IGUAL", valorAlvo: 0 }, 0)).toBe(true);
  });

  it("situação usa a medição mais recente", () => {
    const meta = { indicador: "TUG", unidade: "s", operador: "MENOR_IGUAL" as const, valorAlvo: 20, medicoes: [{ data: "2026-03-01", valor: 18 }, { data: "2026-01-01", valor: 25 }] };
    expect(situacaoMeta(meta)).toBe("ATINGIDA");
    expect(situacaoMeta({ ...meta, medicoes: [] })).toBe("SEM_MEDICAO");
    expect(descreverAlvo({ operador: "ENTRE", valorAlvo: 1.2, valorAlvoMax: 1.5, unidade: "g/kg/dia" })).toBe("1,2–1,5 g/kg/dia");
  });

  it("alerta proteína < 0,8 g/kg/dia só em sarcopenia", () => {
    const meta = { indicador: "Ingestão proteica", unidade: "g/kg/dia" };
    expect(alertaProteina(meta, 0.7, true)).toMatch(/abaixo de 0,8/);
    expect(alertaProteina(meta, 0.8, true)).toBeNull();
    expect(alertaProteina(meta, 0.5, false)).toBeNull();
  });
});

describe("agenda compartilhada", () => {
  const inicio = new Date(2026, 0, 1);
  it("dias da especificação por frente", () => {
    expect(DIAS_REAVALIACAO.MEDICO).toEqual([30, 90, 180, 270, 360]);
    expect(DIAS_REAVALIACAO.EDUCADOR_FISICO).toEqual([90, 180]);
  });
  it("plano de 12 meses: todas as reavaliações (3 + 3 + 2 + 5)", () => {
    expect(gerarAgenda(inicio, 12)).toHaveLength(13);
  });
  it("plano de 6 meses corta 270 e 360 dias do médico", () => {
    const a = gerarAgenda(inicio, 6);
    expect(a.filter((x) => x.frente === "MEDICO").map((x) => x.diaDoPlano)).toEqual([30, 90, 180]);
    expect(a).toHaveLength(11);
  });
  it("plano de 3 meses: só 30 e 90 dias", () => {
    expect(new Set(gerarAgenda(inicio, 3).map((x) => x.diaDoPlano))).toEqual(new Set([30, 90]));
  });
  it("data prevista = início + dias", () => {
    expect(gerarAgenda(inicio, 3)[0].dataPrevista).toEqual(new Date(2026, 0, 31));
  });
});
