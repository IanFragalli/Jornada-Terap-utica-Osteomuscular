import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { registrarAuditoria } from "@/lib/audit";

/** Proteção contra tentativa de senha: bloqueio temporário após falhas seguidas. */
export const LOGIN_MAX_FALHAS = 5;
export const LOGIN_JANELA_MIN = 15;

const credenciais = z.object({ email: z.string().email(), senha: z.string().min(1) });

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 }, // turno de 8h
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "E-mail e senha",
      credentials: { email: { label: "E-mail", type: "email" }, senha: { label: "Senha", type: "password" } },
      async authorize(raw) {
        const parsed = credenciais.safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        const user = await prisma.user.findUnique({ where: { email } });
        // Falhas na janela, contadas a partir do último login bem-sucedido
        const ultimoLogin = user ? await prisma.auditLog.findFirst({ where: { acao: "LOGIN", userId: user.id }, orderBy: { criadoEm: "desc" }, select: { criadoEm: true } }) : null;
        const janela = Date.now() - LOGIN_JANELA_MIN * 60_000;
        const desde = new Date(Math.max(janela, ultimoLogin?.criadoEm.getTime() ?? 0));
        const falhas = await prisma.auditLog.count({ where: { acao: "LOGIN_FALHA", entidade: "Login", entidadeId: email, criadoEm: { gte: desde } } });
        if (falhas >= LOGIN_MAX_FALHAS) {
          await registrarAuditoria({ userId: user?.id, acao: "LOGIN_BLOQUEADO", entidade: "Login", entidadeId: email });
          return null;
        }
        const ok = !!user && user.ativo && (await bcrypt.compare(parsed.data.senha, user.senhaHash));
        if (!ok || !user) {
          await registrarAuditoria({ userId: user?.id, acao: "LOGIN_FALHA", entidade: "Login", entidadeId: email, dados: { motivo: !user ? "usuario_inexistente" : !user.ativo ? "usuario_inativo" : "senha" } });
          return null;
        }
        await registrarAuditoria({ userId: user.id, acao: "LOGIN", entidade: "User", entidadeId: user.id });
        return { id: user.id, name: user.nome, email: user.email, role: user.role };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      session.user.id = token.id;
      session.user.role = token.role;
      return session;
    },
  },
};
