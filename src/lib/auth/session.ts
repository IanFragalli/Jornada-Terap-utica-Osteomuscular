import { cache } from "react";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { authOptions } from "./options";
import { pode, type Permissao } from "./roles";

export interface UsuarioAtual {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/**
 * Usuário da sessão conferido no banco a cada requisição: um usuário desativado
 * perde o acesso na hora (sem esperar o fim do token) e mudanças de perfil valem
 * imediatamente. Memorizado por requisição.
 */
export const usuarioAtual = cache(async (): Promise<UsuarioAtual | null> => {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const u = await prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true, nome: true, email: true, role: true, ativo: true } });
  if (!u || !u.ativo) return null;
  return { id: u.id, name: u.nome, email: u.email, role: u.role };
});

export async function exigirSessao() {
  const user = await usuarioAtual();
  if (!user) redirect("/login");
  return user;
}

export async function exigirPermissao(acao: Permissao) {
  const user = await exigirSessao();
  if (!pode(user.role, acao)) throw new Error("Sem permissão para esta ação");
  return user;
}

/** Para rotas (route handlers): usuário com a permissão, ou a resposta de erro. */
export async function usuarioDaRota(acao: Permissao): Promise<{ user: UsuarioAtual } | { erro: Response }> {
  const user = await usuarioAtual();
  if (!user) return { erro: new Response("Não autenticado", { status: 401 }) };
  if (!pode(user.role, acao)) return { erro: new Response("Sem permissão para esta ação", { status: 403 }) };
  return { user };
}
