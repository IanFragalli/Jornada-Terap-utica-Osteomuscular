/** Carrega tudo o que os relatórios precisam de um paciente (somente servidor). */
import { prisma } from "@/lib/db";

export async function carregarPaciente(patientId: string) {
  return prisma.patient.findUnique({
    where: { id: patientId },
    include: {
      fraturas: { orderBy: { data: "asc" } },
      assessments: { orderBy: { dataAvaliacao: "asc" }, include: { avaliador: { select: { nome: true, registro: true } } } },
      examOrders: { orderBy: [{ dataPrevista: "asc" }, { nome: "asc" }] },
      carePlans: {
        orderBy: { dataInicio: "asc" },
        include: {
          assessment: true,
          criadoPor: { select: { nome: true, registro: true } },
          followUps: { orderBy: { data: "asc" }, include: { registradoPor: { select: { nome: true } } } },
          prescriptions: {
            orderBy: { criadoEm: "asc" },
            include: {
              prescritor: { select: { nome: true, registro: true } },
              administracoes: { orderBy: { data: "asc" }, select: { data: true, lote: true } },
              eventosAdversos: { orderBy: { data: "asc" }, select: { data: true, gravidade: true, descricao: true, conduta: true } },
            },
          },
          interventions: { orderBy: [{ frente: "asc" }, { criadoEm: "asc" }], include: { responsavel: { select: { nome: true } } } },
          appointments: { orderBy: { dataPrevista: "asc" }, include: { responsavel: { select: { nome: true } } } },
        },
      },
      planosPreventivos: { orderBy: { dataInicio: "asc" }, include: { appointments: { orderBy: { dataPrevista: "asc" } } } },
    },
  });
}

export type PacienteCompleto = NonNullable<Awaited<ReturnType<typeof carregarPaciente>>>;
