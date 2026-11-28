import { renderToBuffer } from "@react-pdf/renderer";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { pode } from "@/lib/auth/roles";
import { prisma } from "@/lib/db";
import { registrarAuditoria } from "@/lib/audit";
import { MOMENTOS, ROTULO_MOMENTO } from "@/lib/clinical/jornada-exames";
import { ExamesPdf } from "@/lib/pdf/exames-pdf";

export const runtime = "nodejs";

const fmt = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user || !pode(session.user.role, "verPaciente")) return new Response("Não autorizado", { status: 401 });

  const momento = new URL(req.url).searchParams.get("momento");
  const grupos_ = [...MOMENTOS, "PREVENTIVO" as const];
  if (momento && !grupos_.includes(momento as (typeof grupos_)[number])) return new Response("Momento inválido", { status: 400 });

  const p = await prisma.patient.findUnique({
    where: { id: params.id },
    include: {
      // Para o paciente: só o que ainda precisa ser feito
      examOrders: { where: { status: { not: "LAUDADO" }, ...(momento ? { momento: momento as (typeof grupos_)[number] } : {}) }, orderBy: { nome: "asc" } },
      assessments: { orderBy: { dataAvaliacao: "desc" }, take: 1, include: { avaliador: true } },
    },
  });
  if (!p) return new Response("Paciente não encontrado", { status: 404 });

  const me = await prisma.user.findUnique({ where: { id: session.user.id } });
  const medico = me?.role === "MEDICO" ? me : p.assessments[0]?.avaliador;

  const grupos = grupos_.map((m) => {
    const exames = p.examOrders.filter((e) => e.momento === m).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const datas = exames.map((e) => e.dataPrevista).filter((d): d is Date => !!d);
    return {
      titulo: ROTULO_MOMENTO[m],
      dataPrevista: datas.length ? fmt(new Date(Math.min(...datas.map((d) => d.getTime())))) : null,
      exames: exames.map((e) => ({ nome: e.nome, justificativa: e.justificativaClinica })),
    };
  }).filter((g) => g.exames.length > 0);

  const buffer = await renderToBuffer(
    <ExamesPdf
      paciente={{ nome: p.nome, dataNascimento: fmt(p.dataNascimento), sexo: p.sexo === "FEMININO" ? "Feminino" : "Masculino" }}
      solicitante={medico ? { nome: medico.nome, registro: medico.registro } : null}
      grupos={grupos}
      emitidoEm={new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
    />,
  );

  await registrarAuditoria({ userId: session.user.id, acao: "EXPORT", entidade: "ExamOrder", entidadeId: p.id, dados: { momento: momento ?? "TODOS" } });

  const nomeArquivo = `exames-${momento ?? "jornada"}.pdf`;
  return new Response(new Uint8Array(buffer), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${nomeArquivo}"`, "Cache-Control": "no-store" },
  });
}
