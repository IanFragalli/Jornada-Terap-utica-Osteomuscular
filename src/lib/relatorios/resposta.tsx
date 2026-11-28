import { renderToBuffer } from "@react-pdf/renderer";
import { usuarioDaRota } from "@/lib/auth/session";
import { registrarAuditoria } from "@/lib/audit";
import { RelatorioPdf } from "@/lib/pdf/relatorio-pdf";
import type { Documento } from "./documento";

/** Sessão (conferida no banco) com permissão de exportação, ou a resposta de erro. */
export const sessaoExportacao = () => usuarioDaRota("exportarRelatorio");

/** Renderiza o documento, registra a exportação na auditoria e devolve o PDF. */
export async function responderPdf(doc: Documento, audit: { userId: string; entidade: string; entidadeId: string; dados: Record<string, string | number> }) {
  const buffer = await renderToBuffer(<RelatorioPdf doc={doc} />);
  await registrarAuditoria({ userId: audit.userId, acao: "EXPORT", entidade: audit.entidade, entidadeId: audit.entidadeId, dados: audit.dados });
  return new Response(new Uint8Array(buffer), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${doc.arquivo}.pdf"`, "Cache-Control": "no-store" },
  });
}
