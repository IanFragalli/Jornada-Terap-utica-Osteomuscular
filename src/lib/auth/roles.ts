import type { Role } from "@prisma/client";

export const ROTULO_ROLE: Record<Role, string> = {
  MEDICO: "Médico",
  NUTRICIONISTA: "Nutricionista",
  FISIOTERAPEUTA: "Fisioterapeuta",
  EDUCADOR_FISICO: "Educador físico",
  ADMIN: "Administrador",
};

/** Permissões por ação. A decisão terapêutica é sempre médica (seção 6 e 7). */
export const PERMISSOES = {
  cadastrarPaciente: ["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO", "ADMIN"],
  /** Lista de pacientes só com identificação (nome, idade, status da jornada). */
  listarPacientes: ["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO", "ADMIN"],
  /** Prontuário (dados clínicos). VALIDADO_CLINICO: administrador sem acesso (LGPD, necessidade). */
  verPaciente: ["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO"],
  registrarTriagem: ["MEDICO"],
  solicitarExames: ["MEDICO"],
  gerenciarPlano: ["MEDICO"],
  prescrever: ["MEDICO"],
  registrarEventoAdverso: ["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO"],
  registrarResultadoExame: ["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO"],
  registrarAcompanhamento: ["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO"],
  // Relatórios em PDF trazem o prontuário completo: só perfis assistenciais (LGPD, necessidade)
  exportarRelatorio: ["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO"],
  gerenciarUsuarios: ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permissao = keyof typeof PERMISSOES;

export function pode(role: Role | undefined, acao: Permissao): boolean {
  return !!role && (PERMISSOES[acao] as readonly Role[]).includes(role);
}

/** Cada profissional atua na própria frente; o médico coordena todas (seção 6). */
export function podeAtuarNaFrente(role: Role | undefined, frente: Role): boolean {
  return role === "MEDICO" || role === frente;
}
