import { carregarPaciente } from "@/lib/relatorios/carregar";
import { escolherPlano, relatorioPlano } from "@/lib/relatorios/plano";
import { responderPdf, sessaoExportacao } from "@/lib/relatorios/resposta";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const s = await sessaoExportacao();
  if ("erro" in s) return s.erro;
  const url = new URL(req.url);
  const publico = url.searchParams.get("publico");
  if (publico !== "paciente" && publico !== "equipe") return new Response("Público inválido (paciente ou equipe)", { status: 400 });

  const p = await carregarPaciente(params.id);
  if (!p) return new Response("Paciente não encontrado", { status: 404 });
  const plano = escolherPlano(p, url.searchParams.get("plano"));
  if (!plano) return new Response("Paciente sem plano terapêutico", { status: 404 });

  return responderPdf(relatorioPlano(p, plano, publico, new Date()), { userId: s.user.id, entidade: "CarePlan", entidadeId: plano.id, dados: { documento: "plano", publico, patientId: p.id } });
}
