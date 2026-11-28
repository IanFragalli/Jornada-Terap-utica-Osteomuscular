import { renderToBuffer } from "@react-pdf/renderer";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { pode } from "@/lib/auth/roles";
import { prisma } from "@/lib/db";
import { registrarAuditoria } from "@/lib/audit";
import { ROTULO_CLASSE, ROTULO_VIA, exigeConsentimento, type Classe, type Via } from "@/lib/clinical/seguranca";
import { PrescricaoPdf } from "@/lib/pdf/prescricao-pdf";

export const runtime = "nodejs";

const fmt = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });

function linhasDetalhes(det: unknown): [string, string][] {
  if (!det || typeof det !== "object") return [];
  const d = det as Record<string, unknown>;
  switch (d.via) {
    case "INJETAVEL":
      return [["Aplicação", d.aplicacao === "INTRAMUSCULAR" ? "Intramuscular" : "Subcutânea"]];
    case "ORAL_MANIPULADO":
      return [
        ["Fórmula", String(d.formula ?? "")],
        ["Concentração", String(d.concentracao ?? "")],
        ["Posologia", String(d.posologia ?? "")],
        ["Farmácia", String(d.farmacia ?? "")],
      ];
    case "VENOSA":
      return [
        ["Tempo de infusão", `${d.tempoInfusaoMin} min`],
        ["Diluição", String(d.diluicao ?? "")],
        ["Monitoramento", String(d.monitoramentoSinaisVitais ?? "")],
      ];
    default:
      return [];
  }
}

export async function GET(req: Request, { params }: { params: { id: string; pid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user || !pode(session.user.role, "verPaciente")) return new Response("Não autorizado", { status: 401 });

  const doc = new URL(req.url).searchParams.get("doc");
  if (doc !== "termo" && doc !== "orientacoes") return new Response("Documento inválido", { status: 400 });

  const p = await prisma.prescription.findUnique({
    where: { id: params.pid },
    include: { carePlan: { include: { patient: true } }, prescritor: true },
  });
  if (!p || p.carePlan.patientId !== params.id) return new Response("Prescrição não encontrada", { status: 404 });
  if (doc === "termo" && !exigeConsentimento(p.via as Via)) return new Response("Esta via não exige termo de consentimento", { status: 400 });

  const exames = p.examesControleVinculados.length
    ? await prisma.examOrder.findMany({ where: { id: { in: p.examesControleVinculados } }, select: { nome: true } })
    : [];
  const pac = p.carePlan.patient;

  const buffer = await renderToBuffer(
    <PrescricaoPdf
      doc={doc}
      paciente={{ nome: pac.nome, dataNascimento: fmt(pac.dataNascimento), cpf: null }}
      prescritor={{ nome: p.prescritor.nome, registro: p.prescritor.registro }}
      prescricao={{
        principioAtivo: p.principioAtivo,
        via: ROTULO_VIA[p.via as Via],
        classe: ROTULO_CLASSE[p.classe as Classe],
        dose: p.dose,
        periodicidade: p.periodicidade,
        duracao: p.duracao,
        indicacao: p.indicacao,
        riscosInformados: p.riscosInformados,
        orientacoesPaciente: p.orientacoesPaciente,
        detalhes: linhasDetalhes(p.detalhes),
        examesControle: Array.from(new Set(exames.map((e) => e.nome))),
        criadoEm: fmt(p.criadoEm),
      }}
      emitidoEm={new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
    />,
  );

  await registrarAuditoria({ userId: session.user.id, acao: "EXPORT", entidade: "Prescription", entidadeId: p.id, dados: { doc } });

  return new Response(new Uint8Array(buffer), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${doc}-${p.id}.pdf"`, "Cache-Control": "no-store" },
  });
}
