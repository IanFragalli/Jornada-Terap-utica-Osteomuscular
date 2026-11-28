import { prisma } from "@/lib/db";
import type { ExameRegistro, Classe } from "./seguranca";

/** Dados do paciente usados pelas regras de segurança (sempre lidos do banco no servidor). */
export async function contextoSeguranca(patientId: string) {
  const p = await prisma.patient.findUnique({
    where: { id: patientId },
    include: {
      fraturas: true,
      examOrders: true,
      assessments: { orderBy: { dataAvaliacao: "desc" }, take: 1 },
      carePlans: {
        where: { status: "ATIVO" },
        take: 1,
        include: { prescriptions: { where: { status: { in: ["ATIVA", "AGUARDANDO_CONSENTIMENTO"] } } } },
      },
    },
  });
  if (!p) return null;
  const exames: ExameRegistro[] = p.examOrders.map((e) => ({
    id: e.id,
    codigo: e.codigo,
    nome: e.nome,
    status: e.status,
    dataPrevista: e.dataPrevista,
    dataResultado: e.dataResultado,
    valores: ((e.resultado as { valores?: Record<string, number> } | null)?.valores ?? {}) as Record<string, number>,
  }));
  const plano = p.carePlans[0] ?? null;
  return {
    paciente: p,
    plano,
    exames,
    prescricoesAtivas: (plano?.prescriptions ?? []).map((x) => ({ principioAtivo: x.principioAtivo, classe: x.classe as Classe })),
    fraturasFragilidade: p.fraturas.filter((f) => f.mecanismo === "FRAGILIDADE").length,
    risco: p.assessments[0]?.classificacaoRisco ?? null,
  };
}
