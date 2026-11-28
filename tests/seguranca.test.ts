import { describe, expect, it } from "vitest";
import { alertasPaciente, avaliarSegurancaExames, contraindicacoesAVerificar, examesObrigatorios, exigeConsentimento, ultimoValor, type ExameRegistro } from "@/lib/clinical/seguranca";

const HOJE = new Date("2026-11-28T12:00:00Z");
let n = 0;
const lab = (codigo: string, valores: Record<string, number>, dataResultado = "2026-11-01", extra: Partial<ExameRegistro> = {}): ExameRegistro => ({
  id: `e${n++}`, codigo, nome: codigo, status: "LAUDADO", dataPrevista: null, dataResultado: new Date(`${dataResultado}T12:00:00Z`), valores, ...extra,
});
const normais = () => [lab("CALCIO", { calcioTotal: 9.2 }), lab("VIT_D_25", { vitD25: 32 }), lab("CREATININA_TFG", { tfge: 75 })];
const codigos = (r: ReturnType<typeof avaliarSegurancaExames>) => r.bloqueios.map((b) => b.codigo);

describe("seção 11: antirreabsortiva", () => {
  it("libera com cálcio, vitamina D e TFGe adequados", () => {
    const r = avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: normais(), hoje: HOJE });
    expect(r.bloqueios).toEqual([]);
    expect(r.valoresUsados.map((v) => v.chave).sort()).toEqual(["calcioTotal", "tfge", "vitD25"]);
  });

  it("bloqueia cálcio < 8,5 mg/dL; 8,5 libera", () => {
    const ex = (c: number) => [lab("CALCIO", { calcioTotal: c }), lab("VIT_D_25", { vitD25: 32 }), lab("CREATININA_TFG", { tfge: 75 })];
    expect(codigos(avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: ex(8.4), hoje: HOJE }))).toEqual(["HIPOCALCEMIA"]);
    expect(codigos(avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: ex(8.5), hoje: HOJE }))).toEqual([]);
  });

  it("bloqueia 25-OH-vitamina D < 20 ng/mL; 20 libera", () => {
    const ex = (v: number) => [lab("CALCIO", { calcioTotal: 9 }), lab("VIT_D_25", { vitD25: v }), lab("CREATININA_TFG", { tfge: 75 })];
    expect(codigos(avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: ex(19.9), hoje: HOJE }))).toEqual(["VITAMINA_D_BAIXA"]);
    expect(codigos(avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: ex(20), hoje: HOJE }))).toEqual([]);
  });

  it("TFGe < 30 bloqueia, mas é superável com indicação específica justificada", () => {
    const ex = [lab("CALCIO", { calcioTotal: 9 }), lab("VIT_D_25", { vitD25: 30 }), lab("CREATININA_TFG", { tfge: 29 })];
    const r = avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: ex, hoje: HOJE });
    expect(r.bloqueios).toEqual([expect.objectContaining({ codigo: "TFGE_BAIXA", superavel: true })]);
    const j = avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: ex, hoje: HOJE, justificativaTfge: "Denosumabe com nefrologia" });
    expect(j.bloqueios).toEqual([]);
    expect(j.alertas[0]).toMatch(/indicação específica/);
  });

  it("usa o resultado laudado mais recente (hipocalcemia corrigida libera)", () => {
    const ex = [lab("CALCIO", { calcioTotal: 7.9 }, "2026-09-01"), lab("CALCIO", { calcioTotal: 9.0 }, "2026-11-20"), lab("VIT_D_25", { vitD25: 30 }), lab("CREATININA_TFG", { tfge: 70 })];
    expect(ultimoValor(ex, "CALCIO", "calcioTotal")!.valor).toBe(9.0);
    expect(codigos(avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: ex, hoje: HOJE }))).toEqual([]);
  });

  it("resultado de controle vale por 90 dias: 90 libera, 91 bloqueia", () => {
    const ex = (data: string) => [lab("CALCIO", { calcioTotal: 9.2 }, data), lab("VIT_D_25", { vitD25: 32 }), lab("CREATININA_TFG", { tfge: 75 })];
    expect(codigos(avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: ex("2026-08-30"), hoje: HOJE }))).toEqual([]);
    expect(codigos(avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: ex("2026-08-29"), hoje: HOJE }))).toEqual(["RESULTADO_ANTIGO"]);
  });

  it("sem resultado laudado não dá para verificar: bloqueia", () => {
    const ex = [lab("CALCIO", { calcioTotal: 9 }), { ...lab("VIT_D_25", {}), status: "PENDENTE" as const, dataResultado: null }];
    const r = codigos(avaliarSegurancaExames({ via: "OUTRA", classe: "ANTIRREABSORTIVA", exames: ex, hoje: HOJE }));
    expect(r.filter((c) => c === "SEM_RESULTADO")).toHaveLength(2); // vit D e TFGe
  });
});

describe("exames obrigatórios vencidos", () => {
  it("bloqueia prescrição com exame obrigatório vencido", () => {
    const vencido = lab("CALCIO", {}, "2026-01-01", { status: "PENDENTE", dataResultado: null, dataPrevista: new Date("2026-11-01T12:00:00Z") });
    const r = avaliarSegurancaExames({ via: "INJETAVEL", classe: "ANABOLICA", exames: [...normais(), vencido], hoje: HOJE });
    expect(codigos(r)).toEqual(["EXAME_VENCIDO"]);
  });
  it("exame vencido que não é obrigatório para a via não bloqueia", () => {
    const vencido = lab("CTX", {}, "2026-01-01", { status: "PENDENTE", dataResultado: null, dataPrevista: new Date("2026-11-01T12:00:00Z") });
    expect(codigos(avaliarSegurancaExames({ via: "INJETAVEL", classe: "ANABOLICA", exames: [...normais(), vencido], hoje: HOJE }))).toEqual([]);
  });
  it("obrigatórios por via", () => {
    expect(examesObrigatorios("INJETAVEL", "ANABOLICA").sort()).toEqual(["CALCIO", "CREATININA_TFG", "VIT_D_25"]);
    expect(examesObrigatorios("VENOSA", "OUTRA").sort()).toEqual(["CALCIO", "CREATININA_TFG"]);
    expect(examesObrigatorios("ORAL_MANIPULADO", "SUPLEMENTO")).toEqual([]);
  });
});

describe("consentimento e contraindicações", () => {
  it("termo obrigatório antes de injetável ou venosa", () => {
    expect(exigeConsentimento("INJETAVEL")).toBe(true);
    expect(exigeConsentimento("VENOSA")).toBe(true);
    expect(exigeConsentimento("ORAL_MANIPULADO")).toBe(false);
  });
  it("injetável verifica hipocalcemia, clearance e gestação (mulher)", () => {
    expect(contraindicacoesAVerificar("INJETAVEL", "FEMININO").map((c) => c.codigo)).toEqual(expect.arrayContaining(["HIPOCALCEMIA", "CLEARANCE", "GESTACAO"]));
    expect(contraindicacoesAVerificar("INJETAVEL", "MASCULINO").map((c) => c.codigo)).not.toContain("GESTACAO");
  });
});

describe("alertas do paciente", () => {
  const base = { fraturasFragilidade: 0, risco: "MODERADO" as const, prescricoesAtivas: [], medicamentosEmUso: [], exames: [], hoje: HOJE };
  it("fratura prévia sem terapia farmacológica", () => {
    expect(alertasPaciente({ ...base, fraturasFragilidade: 1 })[0]).toMatch(/sem terapia farmacológica/);
    expect(alertasPaciente({ ...base, fraturasFragilidade: 1, prescricoesAtivas: [{ principioAtivo: "Denosumabe", classe: "ANTIRREABSORTIVA" }] })).toEqual([]);
    expect(alertasPaciente({ ...base, fraturasFragilidade: 1, prescricoesAtivas: [{ principioAtivo: "Colecalciferol", classe: "SUPLEMENTO" }] })).toHaveLength(1);
  });
  it("DXA ausente ou > 24 meses em alto risco", () => {
    expect(alertasPaciente({ ...base, risco: "ALTO" })[0]).toMatch(/sem DXA/);
    expect(alertasPaciente({ ...base, risco: "ALTO", exames: [lab("DXA_COLUNA_FEMUR", {}, "2024-10-01")] })[0]).toMatch(/última: 01\/10\/2024/);
    expect(alertasPaciente({ ...base, risco: "ALTO", exames: [lab("DXA_COLUNA_FEMUR", {}, "2025-06-01")] })).toEqual([]);
    expect(alertasPaciente({ ...base, risco: "MODERADO" })).toEqual([]);
  });
  it("interação de cálcio com outros medicamentos", () => {
    const a = alertasPaciente({ ...base, prescricoesAtivas: [{ principioAtivo: "Carbonato de cálcio", classe: "SUPLEMENTO" }], medicamentosEmUso: ["Levotiroxina 50 mcg", "Losartana"] });
    expect(a[0]).toMatch(/levotiroxina/);
    expect(alertasPaciente({ ...base, medicamentosEmUso: ["Levotiroxina"] })).toEqual([]);
  });
});
