import { carregarPaciente } from "@/lib/relatorios/carregar";
import { relatorioAnual } from "@/lib/relatorios/anual";
import { responderPdf, sessaoExportacao } from "@/lib/relatorios/resposta";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const s = await sessaoExportacao();
  if ("erro" in s) return s.erro;
  const hoje = new Date();
  const ano = Number(new URL(req.url).searchParams.get("ano") ?? hoje.getUTCFullYear());
  if (!Number.isInteger(ano) || ano < 2000 || ano > hoje.getUTCFullYear()) return new Response("Ano inválido", { status: 400 });

  const p = await carregarPaciente(params.id);
  if (!p) return new Response("Paciente não encontrado", { status: 404 });

  return responderPdf(relatorioAnual(p, ano, hoje), { userId: s.user.id, entidade: "Patient", entidadeId: p.id, dados: { documento: "relatorio-anual", ano } });
}
