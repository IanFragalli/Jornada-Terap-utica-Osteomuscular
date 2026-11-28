import { describe, expect, it } from "vitest";
import { PERMISSOES, pode, podeAtuarNaFrente } from "@/lib/auth/roles";

const CLINICOS = ["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO"] as const;

describe("matriz de permissões (revisão de segurança)", () => {
  it("decisão terapêutica é exclusiva do médico (seções 6, 7 e 13)", () => {
    for (const acao of ["registrarTriagem", "solicitarExames", "gerenciarPlano", "prescrever"] as const) expect(PERMISSOES[acao]).toEqual(["MEDICO"]);
  });

  it("administrador só cadastra pacientes, lista nomes e gerencia usuários: sem acesso ao prontuário (decisão de 28/11/2026)", () => {
    expect(pode("ADMIN", "verPaciente")).toBe(false);
    expect(pode("ADMIN", "listarPacientes")).toBe(true);
    expect(pode("ADMIN", "cadastrarPaciente")).toBe(true);
    for (const acao of Object.keys(PERMISSOES) as (keyof typeof PERMISSOES)[]) {
      if (acao === "gerenciarUsuarios" || acao === "cadastrarPaciente" || acao === "listarPacientes") continue;
      expect(pode("ADMIN", acao), acao).toBe(false);
    }
    expect(pode("ADMIN", "gerenciarUsuarios")).toBe(true);
  });

  it("exportação de prontuário em PDF só para perfis assistenciais", () => {
    expect([...PERMISSOES.exportarRelatorio].sort()).toEqual([...CLINICOS].sort());
  });

  it("toda a equipe registra acompanhamento, resultados e eventos adversos", () => {
    for (const r of CLINICOS) for (const acao of ["registrarAcompanhamento", "registrarResultadoExame", "registrarEventoAdverso"] as const) expect(pode(r, acao)).toBe(true);
  });

  it("sem perfil não há permissão; cada profissional atua só na própria frente", () => {
    expect(pode(undefined, "verPaciente")).toBe(false);
    expect(podeAtuarNaFrente("NUTRICIONISTA", "FISIOTERAPEUTA")).toBe(false);
    expect(podeAtuarNaFrente("NUTRICIONISTA", "NUTRICIONISTA")).toBe(true);
    expect(podeAtuarNaFrente("MEDICO", "EDUCADOR_FISICO")).toBe(true);
    expect(podeAtuarNaFrente("ADMIN", "NUTRICIONISTA")).toBe(false);
  });
});
