import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "./options";
import { pode, type Permissao } from "./roles";

export async function exigirSessao() {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");
  return session.user;
}

export async function exigirPermissao(acao: Permissao) {
  const user = await exigirSessao();
  if (!pode(user.role, acao)) throw new Error("Sem permissão para esta ação");
  return user;
}
