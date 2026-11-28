import { renderToBuffer } from "@react-pdf/renderer";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { pode } from "@/lib/auth/roles";
import { registrarAuditoria } from "@/lib/audit";
import { RelatorioPdf } from "@/lib/pdf/relatorio-pdf";
import type { Documento } from "./documento";

/** Sessão com permissão de exportação, ou a resposta de erro. */
export async function sessaoExportacao() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return { erro: new Response("Não autenticado", { status: 401 }) } as const;
  if (!pode(session.user.role, "exportarRelatorio")) return { erro: new Response("Sem permissão para exportar relatórios", { status: 403 }) } as const;
  return { user: session.user } as const;
}

/** Renderiza o documento, registra a exportação na auditoria e devolve o PDF. */
export async function responderPdf(doc: Documento, audit: { userId: string; entidade: string; entidadeId: string; dados: Record<string, string | number> }) {
  const buffer = await renderToBuffer(<RelatorioPdf doc={doc} />);
  await registrarAuditoria({ userId: audit.userId, acao: "EXPORT", entidade: audit.entidade, entidadeId: audit.entidadeId, dados: audit.dados });
  return new Response(new Uint8Array(buffer), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${doc.arquivo}.pdf"`, "Cache-Control": "no-store" },
  });
}
