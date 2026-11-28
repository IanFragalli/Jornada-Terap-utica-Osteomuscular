import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { registrarAcesso } from "@/lib/audit";
import { exigirPermissao } from "@/lib/auth/session";
import { pode } from "@/lib/auth/roles";
import { PROTOCOLOS, faseAtual, mesDoPlano, type CriterioPlano, type FasePlano } from "@/lib/clinical/abordagens";
import { MOMENTOS, ROTULO_MOMENTO, situacaoPrazo } from "@/lib/clinical/jornada-exames";
import { ROTULO_ABORDAGEM } from "@/lib/triage/engine";
import { CriterioSelect, StatusPlanoControle } from "./controles";

const ROTULO_STATUS = { ATIVO: "Ativo", CONCLUIDO: "Concluído", RENOVADO: "Renovado", SUSPENSO: "Suspenso" } as const;
const COR_STATUS = { ATIVO: "bg-emerald-100 text-emerald-800", CONCLUIDO: "bg-slate-200 text-slate-700", RENOVADO: "bg-sky-100 text-sky-800", SUSPENSO: "bg-amber-100 text-amber-800" } as const;
const fmt = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });

export default async function PlanoPage({ params, searchParams }: { params: { id: string }; searchParams: { v?: string } }) {
  const user = await exigirPermissao("verPaciente");
  await registrarAcesso(user.id, params.id, "plano");
  const p = await prisma.patient.findUnique({
    where: { id: params.id },
    include: {
      carePlans: {
        orderBy: { criadoEm: "desc" },
        include: { examOrders: true, criadoPor: { select: { nome: true } } },
      },
      assessments: { take: 1 },
    },
  });
  if (!p) notFound();
  const podeGerenciar = pode(user.role, "gerenciarPlano");

  const plano = (searchParams.v && p.carePlans.find((c) => c.id === searchParams.v)) || p.carePlans.find((c) => c.status === "ATIVO") || p.carePlans[0];

  if (!plano)
    return (
      <div className="space-y-6">
        <div>
          <p className="muted"><Link href={`/pacientes/${p.id}`} className="hover:underline">{p.nome}</Link></p>
          <h1 className="h1">Plano terapêutico</h1>
        </div>
        <div className="card space-y-3">
          <p className="muted">Nenhum plano criado.</p>
          {podeGerenciar && p.assessments.length > 0 && <Link className="btn-primary" href={`/pacientes/${p.id}/plano/novo`}>Criar plano a partir da triagem</Link>}
        </div>
      </div>
    );

  const fases = plano.objetivosPorFase as unknown as FasePlano[];
  const criterios = plano.criteriosEvolucao as unknown as CriterioPlano[];
  const hoje = new Date();
  const mes = mesDoPlano(plano.dataInicio, hoje);
  const atual = plano.status === "ATIVO" ? faseAtual(fases, mes) : null;
  const vencidos = plano.examOrders.filter((e) => situacaoPrazo(e, hoje) === "VENCIDO").length;
  const temAtivo = p.carePlans.some((c) => c.status === "ATIVO");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="muted"><Link href={`/pacientes/${p.id}`} className="hover:underline">{p.nome}</Link></p>
          <h1 className="h1">{ROTULO_ABORDAGEM[plano.tipoAbordagem]}</h1>
          <p className="muted">
            Versão {plano.versao} · {fmt(plano.dataInicio)} a {fmt(plano.dataFimPrevista)} · {plano.duracaoMeses} meses · criado por {plano.criadoPor?.nome ?? "—"}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={`badge ${COR_STATUS[plano.status]}`}>{ROTULO_STATUS[plano.status]}</span>
          {podeGerenciar && <StatusPlanoControle planoId={plano.id} status={plano.status} />}
          {plano.status === "ATIVO" && <Link className="btn-secondary" href={`/pacientes/${p.id}/renovacao`}>Renovação e continuidade</Link>}
          {pode(user.role, "exportarRelatorio") && (
            <div className="flex gap-2 text-sm">
              <a className="font-medium text-teal-800 hover:underline" target="_blank" rel="noopener" href={`/pacientes/${p.id}/plano/pdf?publico=paciente&plano=${plano.id}`}>PDF paciente</a>
              <span className="text-slate-300">|</span>
              <a className="font-medium text-teal-800 hover:underline" target="_blank" rel="noopener" href={`/pacientes/${p.id}/plano/pdf?publico=equipe&plano=${plano.id}`}>PDF equipe</a>
            </div>
          )}
          {podeGerenciar && !temAtivo && <Link className="btn-primary" href={`/pacientes/${p.id}/plano/novo`}>Novo plano</Link>}
        </div>
      </div>

      {plano.motivoStatus && plano.status !== "ATIVO" && <p className="text-sm text-slate-600">Motivo: {plano.motivoStatus}</p>}
      {plano.justificativaAbordagem && <p className="rounded-md bg-sky-50 p-3 text-sm">Abordagem diferente da triagem: {plano.justificativaAbordagem}</p>}

      {plano.status === "ATIVO" && (
        <div className="card flex flex-wrap items-center gap-6">
          <div><p className="muted">Mês do plano</p><p className="text-2xl font-semibold">{mes === 0 ? "Não iniciado" : mes > plano.duracaoMeses ? "Encerrado" : `${mes} de ${plano.duracaoMeses}`}</p></div>
          <div><p className="muted">Fase atual</p><p className="text-lg font-semibold">{atual ? `Fase ${atual.numero} · ${atual.nome}` : "—"}</p></div>
          {mes > plano.duracaoMeses && <Link href={`/pacientes/${p.id}/renovacao`} className="rounded-md bg-amber-50 p-2 text-sm text-amber-900 hover:underline">O período do plano terminou: avalie os critérios e decida entre renovar, plano preventivo ou alta →</Link>}
          {vencidos > 0 && <Link href={`/pacientes/${p.id}/exames`} className="badge bg-red-100 text-red-800">{vencidos} exame(s) vencido(s)</Link>}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="h2">Fases</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {fases.map((f) => (
            <div key={f.numero} className={`card ${atual?.numero === f.numero ? "border-teal-600 ring-2 ring-teal-600/20" : ""}`}>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Fase {f.numero} · {f.mesInicio === f.mesFim ? `mês ${f.mesInicio}` : `meses ${f.mesInicio}–${f.mesFim}`}
                {atual?.numero === f.numero && <span className="ml-2 text-teal-700">fase atual</span>}
              </p>
              <p className="mb-2 font-semibold">{f.nome}</p>
              <ul className="list-inside list-disc space-y-1 text-sm">{f.acoes.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      <section className="card space-y-2">
        <h2 className="h2">Critérios de evolução</h2>
        <table className="w-full text-sm"><tbody>
          {criterios.map((c, i) => (
            <tr key={c.texto} className="border-t first:border-t-0">
              <td className="py-2">{c.texto}</td>
              <td className="py-2 text-right"><CriterioSelect planoId={plano.id} indice={i} status={c.status} podeEditar={podeGerenciar && plano.status !== "RENOVADO"} /></td>
            </tr>
          ))}
        </tbody></table>
      </section>

      <section className="card space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="h2">Exames do plano</h2>
          <Link href={`/pacientes/${p.id}/exames`} className="text-sm font-medium text-teal-800 hover:underline">Abrir exames →</Link>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500"><tr><th className="py-2">Momento</th><th>Previsto</th><th>Laudados</th><th>Situação</th></tr></thead>
          <tbody>
            {MOMENTOS.map((m) => {
              const ex = plano.examOrders.filter((e) => e.momento === m);
              if (!ex.length) return null;
              const laudados = ex.filter((e) => e.status === "LAUDADO").length;
              const venc = ex.filter((e) => situacaoPrazo(e, hoje) === "VENCIDO").length;
              const prev = ex.find((e) => e.dataPrevista)?.dataPrevista;
              return (
                <tr key={m} className="border-t">
                  <td className="py-2">{ROTULO_MOMENTO[m]}</td>
                  <td>{prev ? fmt(prev) : "—"}</td>
                  <td>{laudados}/{ex.length}</td>
                  <td>{venc ? <span className="text-red-700">{venc} vencido(s)</span> : laudados === ex.length ? <span className="text-emerald-700">Completo</span> : "Em andamento"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {p.carePlans.length > 1 && (
        <section className="card space-y-2">
          <h2 className="h2">Histórico de planos</h2>
          <ul className="text-sm">
            {p.carePlans.map((c) => (
              <li key={c.id} className="flex items-center gap-2 border-t py-2 first:border-t-0">
                <Link href={`/pacientes/${p.id}/plano?v=${c.id}`} className={`hover:underline ${c.id === plano.id ? "font-semibold" : "text-teal-800"}`}>
                  Abordagem {c.tipoAbordagem} · {fmt(c.dataInicio)} · {c.duracaoMeses} meses
                </Link>
                <span className={`badge ${COR_STATUS[c.status]}`}>{ROTULO_STATUS[c.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs text-slate-500">Indicação da abordagem: {PROTOCOLOS[plano.tipoAbordagem].indicacao}</p>
    </div>
  );
}
