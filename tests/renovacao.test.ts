import { describe, expect, it } from "vitest";
import { abordagemRenovacao, cronogramaPreventivo, indicacaoRenovacao, parametrosPreventivo, statusEfetivo, valoresDoCiclo } from "@/lib/clinical/renovacao";
import { montarSeries, type Criterio } from "@/lib/clinical/evolucao";

const c = (status: Criterio["status"], texto = "Critério"): Criterio => ({ codigo: texto, texto, status, justificativa: "" });
const d = (s: string) => new Date(`${s}T12:00:00Z`);

describe("indicação de renovação (seção 9)", () => {
  it("objetivos parcialmente atingidos indicam renovação", () => {
    const r = indicacaoRenovacao({ criterios: [c("ATINGIDO"), c("NAO_ATINGIDO", "Ganho de massa muscular")], terapiasFarmacologicasAtivas: [], riscoAtual: "MODERADO" });
    expect(r.indicada).toBe(true);
    expect(r.decisaoSugerida).toBe("RENOVAR");
    expect(r.motivos[0]).toMatch(/1 de 2 critérios/);
  });

  it("manutenção farmacológica e risco persistente alto indicam renovação", () => {
    const r = indicacaoRenovacao({ criterios: [c("ATINGIDO")], terapiasFarmacologicasAtivas: ["Denosumabe"], riscoAtual: "MUITO_ALTO" });
    expect(r.motivos).toHaveLength(2);
    expect(r.motivos[0]).toMatch(/Denosumabe/);
    expect(r.motivos[1]).toMatch(/muito alto/);
  });

  it("tudo atingido, sem terapia e risco baixo: sugere plano preventivo", () => {
    const r = indicacaoRenovacao({ criterios: [c("ATINGIDO"), c("ATINGIDO"), c("SEM_DADOS")], terapiasFarmacologicasAtivas: [], riscoAtual: "BAIXO" });
    expect(r.indicada).toBe(false);
    expect(r.decisaoSugerida).toBe("PREVENTIVO");
  });
});

describe("abordagem do novo ciclo (A → B → C conforme evolução)", () => {
  it("evolução favorável mantém a abordagem", () => {
    expect(abordagemRenovacao({ atual: "A", riscoAtual: "MODERADO", criterios: [c("ATINGIDO"), c("NAO_ATINGIDO")], novaFratura: false }).sugerida).toBe("A");
  });

  it("menos da metade dos critérios atingidos escala A → B", () => {
    const r = abordagemRenovacao({ atual: "A", riscoAtual: "MODERADO", criterios: [c("ATINGIDO"), c("NAO_ATINGIDO"), c("NAO_ATINGIDO")], novaFratura: false });
    expect(r.sugerida).toBe("B");
    expect(r.justificativa[0]).toMatch(/escalonar de A para B/);
  });

  it("nova fratura escala B → C quando o risco permite", () => {
    expect(abordagemRenovacao({ atual: "B", riscoAtual: "ALTO", criterios: [c("ATINGIDO")], novaFratura: true }).sugerida).toBe("C");
  });

  it("respeita o teto do risco atual e alerta para refazer a triagem", () => {
    const r = abordagemRenovacao({ atual: "B", riscoAtual: "MODERADO", criterios: [], novaFratura: true });
    expect(r.sugerida).toBe("B");
    expect(r.alertas[0]).toMatch(/refazer a triagem/);
  });

  it("risco atual exige o piso: A com risco muito alto vai para C", () => {
    expect(abordagemRenovacao({ atual: "A", riscoAtual: "MUITO_ALTO", criterios: [c("ATINGIDO")], novaFratura: false }).sugerida).toBe("C");
  });
});

describe("plano preventivo contínuo", () => {
  it("intervalos dentro das faixas da especificação por risco", () => {
    expect(parametrosPreventivo("BAIXO")).toMatchObject({ intervaloConsultaMeses: 12, intervaloDxaMeses: 24, intervaloLabMeses: 12, intervaloFuncionalMeses: 12 });
    expect(parametrosPreventivo("MODERADO")).toMatchObject({ intervaloConsultaMeses: 12, intervaloDxaMeses: 24 });
    expect(parametrosPreventivo("ALTO")).toMatchObject({ intervaloConsultaMeses: 6, intervaloDxaMeses: 12 });
  });

  it("cronograma de 24 meses: consultas semestrais, DXA anual, laboratório e funcional anuais", () => {
    const itens = cronogramaPreventivo(d("2027-01-31"), parametrosPreventivo("ALTO"));
    const por = (t: string) => itens.filter((i) => i.tipo === t);
    expect(por("CONSULTA").map((i) => i.mes)).toEqual([6, 12, 18, 24]);
    expect(por("DXA").map((i) => i.mes)).toEqual([12, 24]);
    expect(por("LABORATORIO")[0].exames.map((e) => e.codigo)).toEqual(["CALCIO", "VIT_D_25", "PTH", "CREATININA_TFG"]);
    expect(por("FUNCIONAL")[0].frente).toBe("FISIOTERAPEUTA");
    // 31/jan + 6 meses = 31/jul; nunca pula de mês
    expect(por("CONSULTA")[0].data.toISOString().slice(0, 10)).toBe("2027-07-31");
  });
});

describe("comparativo de ciclos e status", () => {
  it("valores de início e fim dentro da janela do ciclo", () => {
    const series = montarSeries({
      sexo: "FEMININO",
      triagem: null,
      retornos: [],
      exames: [
        { codigo: "CTX", status: "LAUDADO", dataResultado: d("2026-01-10"), valores: { ctx: 600 } },
        { codigo: "CTX", status: "LAUDADO", dataResultado: d("2026-07-10"), valores: { ctx: 300 } },
        { codigo: "CTX", status: "LAUDADO", dataResultado: d("2027-01-10"), valores: { ctx: 280 } },
      ],
    });
    const ciclo1 = valoresDoCiclo(series, d("2026-01-01"), d("2026-07-31")).find((v) => v.chave === "ctx");
    expect(ciclo1).toEqual({ chave: "ctx", inicio: 600, fim: 300 });
  });

  it("ciclo a 30 dias do fim aparece como em renovação", () => {
    expect(statusEfetivo({ statusJornada: "ATIVO", fimPlanoAtivo: d("2026-12-20"), hoje: d("2026-11-28") })).toBe("EM_RENOVACAO");
    expect(statusEfetivo({ statusJornada: "ATIVO", fimPlanoAtivo: d("2027-03-20"), hoje: d("2026-11-28") })).toBe("ATIVO");
    expect(statusEfetivo({ statusJornada: "PREVENTIVO", fimPlanoAtivo: null, hoje: d("2026-11-28") })).toBe("PREVENTIVO");
  });
});
