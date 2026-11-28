import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { registrarAcesso } from "@/lib/audit";
import { exigirPermissao } from "@/lib/auth/session";
import { podeAtuarNaFrente } from "@/lib/auth/roles";
import { modelosIntervencao, ROTULO_FRENTE, situacaoMeta, type Frente, type Meta } from "@/lib/clinical/multidisciplinar";
import { agendaView } from "@/lib/clinical/serializar";
import type { ResultadoTriagem } from "@/lib/triage/engine";
import { NovaIntervencao } from "./nova-intervencao";
import { CartaoIntervencao } from "./cartao-intervencao";
import { AgendaItem } from "./agenda-item";
import { GerarAgendaBotao } from "./gerar-agenda";

const FRENTES: Frente[] = ["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO"];

export default async function MultidisciplinarPage({ params }: { params: { id: string } }) {
  const user = await exigirPermissao("verPaciente");
  await registrarAcesso(user.id, params.id, "multidisciplinar");
  const p = await prisma.patient.findUnique({
    where: { id: params.id },
    include: {
      carePlans: {
        where: { status: "ATIVO" },
        take: 1,
        include: {
          assessment: { select: { justificativaMotor: true } },
          interventions: { orderBy: [{ ativa: "desc" }, { criadoEm: "asc" }], include: { responsavel: { select: { nome: true } } } },
          appointments: { orderBy: [{ dataPrevista: "asc" }, { frente: "asc" }], include: { responsavel: { select: { nome: true } } } },
        },
      },
    },
  });
  if (!p) notFound();
  const plano = p.carePlans[0];

  const cabecalho = (
    <div>
      <p className="muted"><Link href={`/pacientes/${p.id}`} className="hover:underline">{p.nome}</Link></p>
      <h1 className="h1">Plano multidisciplinar</h1>
    </div>
  );
  if (!plano)
    return (
      <div className="space-y-6">
        {cabecalho}
        <div className="card"><p className="muted">O paciente não tem plano terapêutico ativo. Crie o plano para organizar as intervenções e a agenda da equipe.</p></div>
      </div>
    );

  const profissionais = await prisma.user.findMany({ where: { ativo: true, role: { in: FRENTES } }, select: { id: true, nome: true, role: true }, orderBy: { nome: "asc" } });
  const motor = plano.assessment?.justificativaMotor as unknown as ResultadoTriagem | undefined;
  const sarcopenia = !!motor && ["PROVAVEL", "CONFIRMADA", "GRAVE"].includes(motor.sarcopenia.status);
  const modelos = modelosIntervencao({ sexo: p.sexo, sarcopenia, duracaoMeses: plano.duracaoMeses });
  const frentesPermitidas = FRENTES.filter((f) => podeAtuarNaFrente(user.role, f));

  const ativas = plano.interventions.filter((i) => i.ativa);
  const todasMetas = ativas.flatMap((i) => i.metasMensuraveis as unknown as Meta[]);
  const atingidas = todasMetas.filter((m) => situacaoMeta(m) === "ATINGIDA").length;
  const proximos = plano.appointments.filter((a) => a.status === "AGENDADO");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {cabecalho}
        <Link href={`/pacientes/${p.id}/plano`} className="btn-secondary">Plano · Abordagem {plano.tipoAbordagem}</Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card"><p className="muted">Intervenções ativas</p><p className="text-3xl font-semibold">{ativas.length}</p></div>
        <div className="card"><p className="muted">Metas atingidas</p><p className="text-3xl font-semibold">{atingidas}/{todasMetas.length}</p></div>
        <div className="card"><p className="muted">Próxima reavaliação</p><p className="text-lg font-semibold">{proximos[0] ? `${proximos[0].dataPrevista.toLocaleDateString("pt-BR", { timeZone: "UTC" })} · ${ROTULO_FRENTE[proximos[0].frente as Frente]}` : "—"}</p></div>
      </div>

      {sarcopenia && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">Paciente com sarcopenia na triagem: meta proteica sugerida de 1,2–1,5 g/kg/dia (confirmar função renal) e alerta se ingestão &lt; 0,8 g/kg/dia.</p>}

      <NovaIntervencao planoId={plano.id} modelos={modelos} frentesPermitidas={frentesPermitidas} profissionais={profissionais} jaUsados={plano.interventions.filter((i) => i.ativa).map((i) => i.codigoModelo ?? "")} />

      {FRENTES.map((fr) => {
        const lista = plano.interventions.filter((i) => i.frente === fr);
        return (
          <section key={fr} className="card space-y-3">
            <h2 className="h2">{ROTULO_FRENTE[fr]}</h2>
            {lista.length === 0 ? <p className="muted">Nenhuma intervenção registrada.</p> : lista.map((i) => (
              <CartaoIntervencao
                key={i.id}
                podeEditar={podeAtuarNaFrente(user.role, i.frente)}
                i={{
                  id: i.id,
                  descricao: i.descricao,
                  frequencia: i.frequencia,
                  duracao: i.duracao,
                  criterioProgressao: i.criterioProgressao,
                  responsavel: i.responsavel?.nome ?? null,
                  metas: i.metasMensuraveis as unknown as Meta[],
                  ativa: i.ativa,
                  motivoEncerramento: i.motivoEncerramento,
                }}
              />
            ))}
          </section>
        );
      })}

      <section className="card space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="h2">Agenda da equipe</h2>
          <Link href="/agenda" className="text-sm font-medium text-teal-800 hover:underline">Agenda geral →</Link>
        </div>
        {plano.appointments.length === 0 ? (
          <GerarAgendaBotao planoId={plano.id} podeGerar={user.role === "MEDICO"} />
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-2">Data</th><th>Frente</th><th>Responsável</th><th>Status</th></tr></thead>
            <tbody>
              {plano.appointments.map((a) => (
                <AgendaItem key={a.id} a={agendaView(a)} podeEditar={podeAtuarNaFrente(user.role, a.frente)} profissionais={profissionais} />
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
