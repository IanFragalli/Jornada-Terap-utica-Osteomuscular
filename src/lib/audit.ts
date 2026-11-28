import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

type Tx = Prisma.TransactionClient | typeof prisma;

/** Rastreabilidade: quem, quando, o quê e por quê (seção 13 / LGPD). */
export async function registrarAuditoria(
  e: { userId?: string; acao: string; entidade: string; entidadeId?: string; motivo?: string; dados?: Prisma.InputJsonValue },
  tx: Tx = prisma,
) {
  await tx.auditLog.create({ data: e });
}
