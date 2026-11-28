import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { pode } from "@/lib/auth/roles";
import { avaliarCriterios, INDICADORES, montarSeries, type ExameEvolucao, type RetornoEvolucao } from "@/lib/clinical/evolucao";
import { abordagemRenovacao, indicacaoRenovacao, INDICADORES_COMPARATIVO, ORIENTACOES_PREVENTIVO, parametrosPreventivo, ROTULO_STATUS_JORNADA, statusEfetivo } from "@/lib/clinical/renovacao";
import { CLASSES_FARMACOLOGICAS, type Classe } from "@/lib/clinical/seguranca";
import { ROTULO_ABORDAGEM, ROTULO_RISCO } from "@/lib/triage/engine";
import { AltaPreventivo, Decisao } from "./decisao";

const dataBr = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
const fmt = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
const ROTULO_STATUS_PLANO = { ATIVO: "Ativo", CONCLUIDO: "Concluído", RENOVADO: "Renovado", SUSPENSO: "Suspenso" } as const;

export default async function RenovacaoPage({ params }: { params: { id: string } }) {
  const user = await exigirPermissao("verPaciente");
  const p = await prisma.patient.findUnique({
    where: { id: params.id },
    include: {
      assessments: { orderBy: { dataAvaliacao: "desc" } },
      examOrders: true,
      carePlans: {
        orderBy: { dataInicio: "asc" },
        include: {
          assessment: true,
          followUps: { orderBy: { data: "asc" } },
          prescriptions: { select: { classe: true, principioAtivo: true, status: true, eventosAdversos: { select: { gravidade: true } } } },
        },
      },
      planosPreventivos: { orderBy: { dataInicio: "desc" }, take: 1 },
    },
  });
  if (!p) notFound();

  const hoje = new Date();
  const ultimaTriagem = p.assessments[0] ?? null;
  const ativo = p.carePlans.find((c) => c.status === "ATIVO") ?? null;
  const preventivo = p.planosPreventivos[0]?.ativo ? p.planosPreventivos[0] : null;
  const status = statusEfetivo({ statusJornada: p.statusJornada, fimPlanoAtivo: ativo?.dataFimPrevista ?? null, hoje });

  // Dados de evolução de um ciclo: exames do ciclo + último resultado anterior de cada exame (baseline)
  const exames: (ExameEvolucao & { carePlanId: string | null })[] = p.examOrders.map((e) => ({ codigo: e.codigo, status: e.status, dataResultado: e.dataResultado, valores: e.resultado as Record<string, number> | null, carePlanId: e.carePlanId }));
  const dadosCiclo = (c: (typeof p.carePlans)[number]) => {
    const fim = c.status === "ATIVO" ? hoje : new Date(Math.min(c.dataFimPrevista.getTime(), Date.now()));
    const anteriores = new Map<string, ExameEvolucao>();
    for (const x of exames.filter((x) => x.status === "LAUDADO" && x.dataResultado && x.dataResultado < c.dataInicio && x.carePlanId !== c.id).sort((a, b) => a.dataResultado!.getTime() - b.dataResultado!.getTime()))
      anteriores.set(x.codigo, x);
    const doCiclo = exames.filter((x) => x.carePlanId === c.id || (x.dataResultado && x.dataResultado >= c.dataInicio && x.dataResultado <= fim));
    const a = c.assessment;
    const triagem = a && (!c.planoAnteriorId || a.dataAvaliacao >= c.dataInicio)
      ? { data: a.dataAvaliacao, valores: { preensaoKg: a.preensaoKg, sentarLevantar5xSeg: a.sentarLevantar5xSeg, tugSeg: a.tugSeg, velocidadeMarchaMs: a.velocidadeMarchaMs, circPanturrilhaCm: a.circPanturrilhaCm } }
      : null;
    const retornos: RetornoEvolucao[] = c.followUps.map((f) => ({
      id: f.id, data: f.data, adesaoPercent: f.adesaoPercent, quedasNoPeriodo: f.quedasNoPeriodo, novaFratura: f.novaFratura, novaFraturaLocal: f.novaFraturaLocal,
      valores: { preensaoKg: f.preensaoKg, sentarLevantar5xSeg: f.sentarLevantar5xSeg, tugSeg: f.tugSeg, velocidadeMarchaMs: f.velocidadeMarchaMs, circPanturrilhaCm: f.circPanturrilhaCm },
      eventosGraves: ((f.eventosAdversos as { gravidade: string }[] | null) ?? []).filter((e) => e.gravidade === "GRAVE").length,
      proximoRetorno: f.proximoRetorno,
    }));
    const series = montarSeries({ sexo: p.sexo, triagem, retornos, exames: [...Array.from(anteriores.values()), ...doCiclo] });
    const criterios = avaliarCriterios({
      abordagem: c.tipoAbordagem,
      series,
      retornos,
      classesTerapia: Array.from(new Set(c.prescriptions.map((x) => x.classe as Classe))),
      eventosGravesPrescricoes: c.prescriptions.flatMap((x) => x.eventosAdversos).filter((e) => e.gravidade === "GRAVE").length,
    });
    return { series, criterios, retornos, fim };
  };
  const ciclos = p.carePlans.map((c) => ({ c, ...dadosCiclo(c) }));
  const cicloAtivo = ciclos.find((x) => x.c.status === "ATIVO");

  const cabecalho = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="muted"><Link href={`/pacientes/${p.id}`} className="hover:underline">{p.nome}</Link></p>
        <h1 className="h1">Renovação e continuidade</h1>
      </div>
      <span className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700">{ROTULO_STATUS_JORNADA[status]}</span>
    </div>
  );

  const comparativo = (
    <section className="card space-y-3 overflow-x-auto">
      <h2 className="h2">Comparativo de ciclos</h2>
      {ciclos.length === 0 ? <p className="muted">Nenhum ciclo terapêutico registrado.</p> : (
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="py-2 pr-3">Indicador</th>
              {ciclos.map(({ c }) => <th key={c.id} className="pr-3">Ciclo {c.versao} · Abordagem {c.tipoAbordagem}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-slate-100">
              <td className="py-2 pr-3 text-slate-600">Período</td>
              {ciclos.map(({ c }) => <td key={c.id} className="pr-3">{dataBr(c.dataInicio)} a {dataBr(c.dataFimPrevista)} ({c.duracaoMeses} meses)<br /><span className="text-xs text-slate-500">{ROTULO_STATUS_PLANO[c.status]}{c.motivoStatus ? `: ${c.motivoStatus}` : ""}</span></td>)}
            </tr>
            <tr className="border-t border-slate-100">
              <td className="py-2 pr-3 text-slate-600">Critérios de evolução</td>
              {ciclos.map(({ c, criterios }) => {
                const av = criterios.filter((x) => x.status !== "SEM_DADOS");
                return <td key={c.id} className="pr-3">{av.length ? `${av.filter((x) => x.status === "ATINGIDO").length} de ${av.length} atingidos` : "Sem dados"}</td>;
              })}
            </tr>
            <tr className="border-t border-slate-100">
              <td className="py-2 pr-3 text-slate-600">Retornos · nova fratura</td>
              {ciclos.map(({ c, retornos }) => <td key={c.id} className="pr-3">{retornos.length} · {retornos.some((r) => r.novaFratura) ? "sim" : "não"}</td>)}
            </tr>
            {INDICADORES_COMPARATIVO.map((chave) => {
              const ind = INDICADORES.find((i) => i.chave === chave)!;
              if (!ciclos.some(({ series }) => series.find((s) => s.indicador.chave === chave)?.atual)) return null;
              return (
                <tr key={chave} className="border-t border-slate-100">
                  <td className="py-2 pr-3 text-slate-600">{ind.rotulo} <span className="text-xs">({ind.unidade})</span></td>
                  {ciclos.map(({ c, series }) => {
                    const s = series.find((x) => x.indicador.chave === chave)!;
                    if (!s.atual) return <td key={c.id} className="pr-3 text-slate-400">—</td>;
                    const seta = s.tendencia === "MELHORA" ? "▲" : s.tendencia === "PIORA" ? "▼" : "";
                    return (
                      <td key={c.id} className="pr-3">
                        {s.pontos.length > 1 ? `${fmt(s.baseline!.valor)} → ${fmt(s.atual.valor)}` : fmt(s.atual.valor)}
                        {seta && <span className={`ml-1 text-xs ${s.tendencia === "MELHORA" ? "text-emerald-700" : "text-red-700"}`}>{seta} {s.tendencia === "MELHORA" ? "melhora" : "piora"}</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );

  if (!ativo || !cicloAtivo) {
    return (
      <div className="space-y-6">
        {cabecalho}
        {preventivo && (
          <section className="card space-y-1 text-sm">
            <h2 className="h2">Plano preventivo contínuo em curso</h2>
            <p>Desde {dataBr(preventivo.dataInicio)} · risco de referência {ROTULO_RISCO[preventivo.riscoReferencia].toLowerCase()}</p>
            <p>Consultas a cada {preventivo.intervaloConsultaMeses} meses · DXA a cada {preventivo.intervaloDxaMeses} meses · laboratório e reavaliação funcional a cada 12 meses</p>
            <p className="text-slate-600">{preventivo.orientacoes}</p>
            <p className="pt-2"><Link href="/agenda" className="text-teal-800 hover:underline">Agenda</Link> · <Link href={`/pacientes/${p.id}/exames`} className="text-teal-800 hover:underline">Exames do plano preventivo</Link></p>
          </section>
        )}
        {!preventivo && <div className="card"><p className="muted">{p.statusJornada === "ALTA" ? "Paciente com alta." : "Sem ciclo terapêutico ativo."} Para iniciar um novo ciclo, refaça a triagem e crie um plano.</p></div>}
        {pode(user.role, "gerenciarPlano") && (
          <div className="flex flex-wrap items-start gap-2">
            <Link href={`/pacientes/${p.id}/plano/novo`} className="btn-secondary">Iniciar novo ciclo</Link>
            {preventivo && <AltaPreventivo patientId={p.id} />}
          </div>
        )}
        {comparativo}
      </div>
    );
  }

  const terapias = ativo.prescriptions.filter((x) => x.status === "ATIVA" && (CLASSES_FARMACOLOGICAS as string[]).includes(x.classe)).map((x) => x.principioAtivo);
  const risco = ultimaTriagem?.classificacaoRisco ?? null;
  const indicacao = indicacaoRenovacao({ criterios: cicloAtivo.criterios, terapiasFarmacologicasAtivas: terapias, riscoAtual: risco });
  const abordagem = abordagemRenovacao({ atual: ativo.tipoAbordagem, riscoAtual: risco, criterios: cicloAtivo.criterios, novaFratura: cicloAtivo.retornos.some((r) => r.novaFratura) });
  const prev = parametrosPreventivo(risco ?? "MODERADO");
  const triagemAntiga = !ultimaTriagem || ultimaTriagem.dataAvaliacao < ativo.dataInicio;
  const diasParaFim = Math.round((ativo.dataFimPrevista.getTime() - hoje.getTime()) / 864e5);
  const fimIso = ativo.dataFimPrevista.toISOString().slice(0, 10);
  const hojeIso = hoje.toISOString().slice(0, 10);
  const inicioNovo = fimIso > hojeIso ? fimIso : hojeIso;
  const prescricoesEmCurso = ativo.prescriptions.filter((x) => x.status === "ATIVA" || x.status === "AGUARDANDO_CONSENTIMENTO").map((x) => x.principioAtivo);

  return (
    <div className="space-y-6">
      {cabecalho}

      <section className="card space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="h2">Ciclo {ativo.versao} · {ROTULO_ABORDAGEM[ativo.tipoAbordagem]}</h2>
          <p className="text-sm text-slate-600">{dataBr(ativo.dataInicio)} a {dataBr(ativo.dataFimPrevista)} · {diasParaFim >= 0 ? `faltam ${diasParaFim} dias` : `encerrado há ${-diasParaFim} dias`}</p>
        </div>
        <ul className="divide-y divide-slate-100">
          {cicloAtivo.criterios.map((c) => (
            <li key={c.codigo} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1"><p className="font-medium">{c.texto}</p><p className="text-xs text-slate-600">{c.justificativa}</p></div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${c.status === "ATINGIDO" ? "bg-emerald-50 text-emerald-800" : c.status === "NAO_ATINGIDO" ? "bg-red-50 text-red-800" : "bg-slate-100 text-slate-600"}`}>
                <span aria-hidden>{c.status === "ATINGIDO" ? "✓" : c.status === "NAO_ATINGIDO" ? "✕" : "…"}</span> {c.status === "ATINGIDO" ? "Atingido" : c.status === "NAO_ATINGIDO" ? "Não atingido" : "Sem dados"}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs"><Link href={`/pacientes/${p.id}/acompanhamento`} className="text-teal-800 hover:underline">Ver evolução detalhada →</Link></p>
      </section>

      <section className="card space-y-3">
        <div className="flex items-center gap-2"><h2 className="h2">Sugestão do sistema</h2><span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs text-sky-800">Sugestão do sistema</span></div>
        <div className="text-sm">
          <p className="font-medium">{indicacao.indicada ? "Renovação indicada" : "Renovação não indicada pelos critérios da seção 9"}</p>
          {indicacao.motivos.length > 0 && <ul className="mt-1 list-inside list-disc text-slate-700">{indicacao.motivos.map((m) => <li key={m}>{m}</li>)}</ul>}
          <p className="mt-1 text-slate-600">{indicacao.justificativa}</p>
        </div>
        {indicacao.indicada && (
          <div className="text-sm">
            <p className="font-medium">Abordagem sugerida para o novo ciclo: {ROTULO_ABORDAGEM[abordagem.sugerida]}</p>
            <ul className="mt-1 list-inside list-disc text-slate-700">{abordagem.justificativa.map((j) => <li key={j}>{j}</li>)}</ul>
          </div>
        )}
        {[...abordagem.alertas, ...(triagemAntiga ? ["A última triagem é anterior ao início deste ciclo. Reavalie o risco com uma nova triagem antes de decidir."] : [])].map((al) => (
          <p key={al} className="rounded-md bg-amber-50 p-2 text-sm text-amber-900"><span aria-hidden>⚠ </span>{al}</p>
        ))}
        {triagemAntiga && pode(user.role, "registrarTriagem") && <Link href={`/pacientes/${p.id}/triagem`} className="text-sm text-teal-800 hover:underline">Refazer triagem →</Link>}
      </section>

      {pode(user.role, "gerenciarPlano") && (
        <Decisao
          patientId={p.id}
          planoId={ativo.id}
          decisaoSugerida={indicacao.decisaoSugerida}
          abordagemSugerida={abordagem.sugerida}
          motivoRenovacao={indicacao.motivos.join("; ")}
          inicioNovo={inicioNovo}
          hoje={hojeIso}
          risco={risco}
          preventivo={{ intervaloConsultaMeses: prev.intervaloConsultaMeses, intervaloDxaMeses: prev.intervaloDxaMeses, justificativa: prev.justificativa, orientacoes: ORIENTACOES_PREVENTIVO }}
          prescricoesEmCurso={prescricoesEmCurso}
        />
      )}

      {comparativo}
    </div>
  );
}
