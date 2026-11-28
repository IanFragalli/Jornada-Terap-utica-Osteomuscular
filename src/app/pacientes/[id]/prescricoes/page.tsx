import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { registrarAcesso } from "@/lib/audit";
import { exigirPermissao } from "@/lib/auth/session";
import { pode } from "@/lib/auth/roles";
import { contextoSeguranca } from "@/lib/clinical/contexto-paciente";
import { alertasPaciente, type Classe, type Via } from "@/lib/clinical/seguranca";
import { CartaoPrescricao } from "./cartao-prescricao";

export default async function PrescricoesPage({ params }: { params: { id: string } }) {
  const user = await exigirPermissao("verPaciente");
  await registrarAcesso(user.id, params.id, "prescricoes");
  const ctx = await contextoSeguranca(params.id);
  if (!ctx) notFound();
  const p = ctx.paciente;
  const prescricoes = await prisma.prescription.findMany({
    where: { carePlan: { patientId: p.id } },
    orderBy: [{ criadoEm: "desc" }],
    include: {
      prescritor: { select: { nome: true } },
      administracoes: { orderBy: { data: "desc" }, include: { registradoPor: { select: { nome: true } } } },
      eventosAdversos: { orderBy: { data: "desc" }, include: { registradoPor: { select: { nome: true } } } },
    },
  });
  const alertas = alertasPaciente({
    fraturasFragilidade: ctx.fraturasFragilidade,
    risco: ctx.risco,
    prescricoesAtivas: ctx.prescricoesAtivas,
    medicamentosEmUso: p.medicamentosEmUso,
    exames: ctx.exames,
    hoje: new Date(),
  });
  const ordem = { AGUARDANDO_CONSENTIMENTO: 0, ATIVA: 1, SUSPENSA: 2, ENCERRADA: 3 } as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="muted"><Link href={`/pacientes/${p.id}`} className="hover:underline">{p.nome}</Link></p>
          <h1 className="h1">Prescrições</h1>
        </div>
        {pode(user.role, "prescrever") && ctx.plano && <Link href={`/pacientes/${p.id}/prescricoes/nova`} className="btn-primary">+ Nova prescrição</Link>}
      </div>
      {alertas.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="mb-1 font-semibold">Alertas clínicos</p>
          <ul className="list-inside list-disc space-y-1">{alertas.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      )}
      {!ctx.plano && <div className="card"><p className="muted">Sem plano terapêutico ativo.</p></div>}
      {prescricoes.length === 0 && ctx.plano && <div className="card"><p className="muted">Nenhuma prescrição registrada.</p></div>}
      {[...prescricoes].sort((a, b) => ordem[a.status] - ordem[b.status]).map((x) => {
        const mon = x.monitoramentoExigido as { valores?: { rotulo: string; valor: number; unidade: string; data: string }[] };
        return (
          <CartaoPrescricao
            key={x.id}
            podePrescrever={pode(user.role, "prescrever")}
            podeEvento={pode(user.role, "registrarEventoAdverso")}
            p={{
              id: x.id,
              patientId: p.id,
              via: x.via as Via,
              classe: x.classe as Classe,
              principioAtivo: x.principioAtivo,
              dose: x.dose,
              periodicidade: x.periodicidade,
              duracao: x.duracao,
              indicacao: x.indicacao,
              status: x.status,
              motivoStatus: x.motivoStatus,
              prescritor: x.prescritor.nome,
              criadoEm: x.criadoEm.toISOString(),
              termoConsentimentoEm: x.termoConsentimentoEm?.toISOString() ?? null,
              justificativaTfge: x.justificativaTfge,
              detalhes: x.detalhes as Record<string, string | number> | null,
              valores: mon.valores ?? [],
              administracoes: x.administracoes.map((a) => ({ id: a.id, data: a.data.toISOString(), lote: a.lote, localAplicacao: a.localAplicacao, por: a.registradoPor.nome })),
              eventos: x.eventosAdversos.map((e) => ({ id: e.id, data: e.data.toISOString(), descricao: e.descricao, gravidade: e.gravidade, conduta: e.conduta, por: e.registradoPor.nome })),
            }}
          />
        );
      })}
    </div>
  );
}
