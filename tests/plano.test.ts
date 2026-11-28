import { describe, expect, it } from "vitest";
import { distribuirFases, criteriosIniciais, mesDoPlano, faseAtual, dataFimPlano, PROTOCOLOS } from "@/lib/clinical/abordagens";

const faixas = (f: ReturnType<typeof distribuirFases>) => f.map((x) => [x.mesInicio, x.mesFim]);

describe("fases das abordagens", () => {
  it("duração máxima segue exatamente a especificação", () => {
    expect(faixas(distribuirFases("A", 6))).toEqual([[1, 1], [2, 3], [4, 6]]);
    expect(faixas(distribuirFases("B", 9))).toEqual([[1, 1], [2, 4], [5, 7], [8, 9]]);
    expect(faixas(distribuirFases("C", 12))).toEqual([[1, 1], [2, 4], [5, 8], [9, 12]]);
  });

  it("durações menores mantêm todas as fases e encurtam as mais longas", () => {
    expect(faixas(distribuirFases("A", 3))).toEqual([[1, 1], [2, 2], [3, 3]]);
    expect(faixas(distribuirFases("A", 4))).toEqual([[1, 1], [2, 3], [4, 4]]);
    expect(faixas(distribuirFases("B", 6))).toEqual([[1, 1], [2, 3], [4, 5], [6, 6]]);
    expect(faixas(distribuirFases("C", 9))).toEqual([[1, 1], [2, 4], [5, 7], [8, 9]]);
  });

  it("toda distribuição cobre exatamente a duração, sem buracos", () => {
    for (const ab of ["A", "B", "C"] as const) {
      const p = PROTOCOLOS[ab];
      for (let d = p.duracaoMin; d <= p.duracaoMax; d++) {
        const f = distribuirFases(ab, d);
        expect(f[0].mesInicio).toBe(1);
        expect(f.at(-1)!.mesFim).toBe(d);
        for (let i = 1; i < f.length; i++) expect(f[i].mesInicio).toBe(f[i - 1].mesFim + 1);
        expect(f.length).toBe(p.fases.length);
      }
    }
  });

  it("duração fora da faixa da abordagem é recusada", () => {
    expect(() => distribuirFases("A", 7)).toThrow(/3 a 6/);
    expect(() => distribuirFases("B", 5)).toThrow(/6 a 9/);
    expect(() => distribuirFases("C", 13)).toThrow(/9 a 12/);
  });

  it("critérios de evolução da especificação (B inclui adesão ≥ 80%)", () => {
    expect(criteriosIniciais("B").map((c) => c.texto)).toContain("Adesão ≥ 80%");
    expect(criteriosIniciais("C")).toHaveLength(7);
    expect(criteriosIniciais("A").every((c) => c.status === "NAO_AVALIADO")).toBe(true);
  });
});

describe("andamento do plano", () => {
  const inicio = new Date(2026, 0, 15);
  it("mês corrente", () => {
    expect(mesDoPlano(inicio, new Date(2026, 0, 14))).toBe(0);
    expect(mesDoPlano(inicio, new Date(2026, 0, 15))).toBe(1);
    expect(mesDoPlano(inicio, new Date(2026, 1, 14))).toBe(1);
    expect(mesDoPlano(inicio, new Date(2026, 1, 15))).toBe(2);
    expect(mesDoPlano(inicio, new Date(2026, 6, 20))).toBe(7);
  });
  it("fase atual", () => {
    const f = distribuirFases("B", 9);
    expect(faseAtual(f, 1)!.nome).toBe("Estruturação e início farmacológico");
    expect(faseAtual(f, 4)!.nome).toBe("Intensificação");
    expect(faseAtual(f, 9)!.nome).toBe("Transição");
    expect(faseAtual(f, 10)).toBeNull();
  });
  it("data de término", () => {
    expect(dataFimPlano(inicio, 6)).toEqual(new Date(2026, 6, 15));
  });
});
