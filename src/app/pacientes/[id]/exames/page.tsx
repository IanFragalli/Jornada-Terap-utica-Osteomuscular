import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { registrarAcesso } from "@/lib/audit";
import { exigirPermissao } from "@/lib/auth/session";
import { pode } from "@/lib/auth/roles";
import { MOMENTOS, ROTULO_MOMENTO, situacaoPrazo, type ResultadoExame } from "@/lib/clinical/jornada-exames";
import type { Momento } from "@/lib/clinical/exames";
import type { ResultadoTriagem } from "@/lib/triage/engine";
import type { TriagemInput } from "@/lib/triage/schema";
import { GeradorExames } from "./gerador";
import { ExameLinha } from "./exame-linha";

export default async function ExamesPage({ params }: { params: { id: string } }) {
  const user = await exigirPermissao("verPaciente");
  await registrarAcesso(user.id, params.id, "exames");
  const p = await prisma.patient.findUnique({
    where: { id: params.id },
    include: {
      examOrders: { orderBy: [{ dataSolicitacao: "asc" }, { nome: "asc" }] },
      assessments: { orderBy: { dataAvaliacao: "desc" }, take: 1 },
      carePlans: { where: { status: "ATIVO" }, orderBy: { dataInicio: "desc" }, take: 1 },
    },
  });
  if (!p) notFound();

  const a = p.assessments[0];
  const hoje = new Date();
  const vencidos = p.examOrders.filter((e) => situacaoPrazo(e, hoje) === "VENCIDO").length;
  const porMomento = Object.fromEntries([...MOMENTOS, "PREVENTIVO" as const].map((m) => [m, p.examOrders.filter((e) => e.momento === m).sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"))])) as Record<Momento | "PREVENTIVO", typeof p.examOrders>;
  const jaSolicitados = Object.fromEntries(MOMENTOS.map((m) => [m, porMomento[m].length]).filter(([, n]) => n)) as Partial<Record<Momento, number>>;
  // Âncora da jornada: início do plano ativo; enquanto não houver plano, a data da triagem.
  const inicio = p.carePlans[0]?.dataInicio ?? a?.dataAvaliacao ?? hoje;
  const podeEditar = pode(user.role, "registrarResultadoExame");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="muted"><Link href={`/pacientes/${p.id}`} className="hover:underline">{p.nome}</Link></p>
          <h1 className="h1">Exames</h1>
        </div>
        <div className="flex gap-2">
          {p.examOrders.length > 0 && <a className="btn-secondary" href={`/pacientes/${p.id}/exames/pdf`} target="_blank">Exportar PDF para o paciente</a>}
        </div>
      </div>

      {vencidos > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {vencidos} exame(s) de controle vencido(s): data prevista já passou e não há laudo.
        </div>
      )}

      {pode(user.role, "solicitarExames") &&
        (a ? (
          <GeradorExames
            patientId={p.id}
            inicioPadrao={inicio.toISOString().slice(0, 10)}
            jaSolicitados={jaSolicitados}
            ctx={{
              sexo: p.sexo,
              imc: p.imc,
              doencasOsseas: (a.criteriosTriagem as unknown as TriagemInput).anamnese?.doencasOsseas ?? [],
              resultado: a.justificativaMotor as unknown as ResultadoTriagem,
            }}
          />
        ) : (
          <p className="muted">Realize a triagem antes de solicitar exames.</p>
        ))}

      {[...MOMENTOS, "PREVENTIVO" as const].filter((m) => porMomento[m].length > 0).map((m) => (
        <section key={m} className="card">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="h2">{ROTULO_MOMENTO[m]}</h2>
            <a className="text-sm text-teal-800 hover:underline" href={`/pacientes/${p.id}/exames/pdf?momento=${m}`} target="_blank">PDF deste momento</a>
          </div>
          {porMomento[m].map((e) => (
            <ExameLinha
              key={e.id}
              podeEditar={podeEditar}
              exame={{
                id: e.id,
                nome: e.nome,
                codigo: e.codigo,
                justificativaClinica: e.justificativaClinica,
                status: e.status,
                dataSolicitacao: e.dataSolicitacao.toISOString(),
                dataPrevista: e.dataPrevista?.toISOString() ?? null,
                dataResultado: e.dataResultado?.toISOString() ?? null,
                resultado: (e.resultado as unknown as ResultadoExame) ?? null,
              }}
            />
          ))}
        </section>
      ))}
      {p.examOrders.length === 0 && <div className="card"><p className="muted">Nenhum exame solicitado.</p></div>}
    </div>
  );
}
