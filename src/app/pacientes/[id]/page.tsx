import Link from "next/link";
import { ROTULO_STATUS_JORNADA, statusEfetivo } from "@/lib/clinical/renovacao";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { pode } from "@/lib/auth/roles";
import { registrarAcesso } from "@/lib/audit";
import { contextoSeguranca } from "@/lib/clinical/contexto-paciente";
import { alertasPaciente } from "@/lib/clinical/seguranca";
import { RiscoBadge, SugestaoTag } from "@/components/badges";
import { calcularIdade, ROTULO_ABORDAGEM, type ResultadoTriagem } from "@/lib/triage/engine";

const STATUS_EXAME = { PENDENTE: "Pendente", COLETADO: "Coletado", LAUDADO: "Laudado" } as const;

export default async function PacientePage({ params }: { params: { id: string } }) {
  const user = await exigirPermissao("verPaciente");
  const p = await prisma.patient.findUnique({
    where: { id: params.id },
    include: {
      fraturas: { orderBy: { data: "desc" } },
      assessments: { orderBy: { dataAvaliacao: "desc" }, include: { avaliador: { select: { nome: true } } } },
      examOrders: { where: { momento: "BASELINE" }, orderBy: [{ tipo: "asc" }, { nome: "asc" }] },
      carePlans: { where: { status: "ATIVO" }, take: 1 },
    },
  });
  const ultimoPlano = await prisma.carePlan.findFirst({ where: { patientId: params.id }, orderBy: { dataInicio: "desc" }, select: { id: true, versao: true, status: true, dataInicio: true } });
  if (!p) notFound();
  await registrarAcesso(user.id, p.id, "resumo");

  const a = p.assessments[0];
  // Alertas da seção 11 também na ficha (antes só apareciam na tela de prescrições)
  const ctx = await contextoSeguranca(p.id);
  const alertasSeguranca = ctx && a
    ? alertasPaciente({ fraturasFragilidade: ctx.fraturasFragilidade, risco: ctx.risco, prescricoesAtivas: ctx.prescricoesAtivas, medicamentosEmUso: p.medicamentosEmUso, exames: ctx.exames, hoje: new Date() })
    : [];
  const podeExportar = pode(user.role, "exportarRelatorio");
  const anoAtual = new Date().getUTCFullYear();
  const anoInicial = Math.min(anoAtual, p.assessments.at(-1)?.dataAvaliacao.getUTCFullYear() ?? anoAtual, ultimoPlano?.dataInicio.getUTCFullYear() ?? anoAtual);
  const anos = Array.from({ length: anoAtual - anoInicial + 1 }, (_, i) => anoAtual - i);
  const motor = a?.justificativaMotor as unknown as ResultadoTriagem | undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="h1">{p.nome}</h1>
          <p className="muted">{calcularIdade(p.dataNascimento, new Date())} anos · {p.sexo === "FEMININO" ? "Feminino" : "Masculino"} · IMC {p.imc} · <span className="font-medium text-slate-700">{ROTULO_STATUS_JORNADA[statusEfetivo({ statusJornada: p.statusJornada, fimPlanoAtivo: p.carePlans[0]?.dataFimPrevista ?? null, hoje: new Date() })]}</span></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {a && (p.carePlans[0] || pode(user.role, "gerenciarPlano")) && (
            <Link href={p.carePlans[0] ? `/pacientes/${p.id}/plano` : `/pacientes/${p.id}/plano/novo`} className={p.carePlans[0] ? "btn-secondary" : "btn-primary"}>
              {p.carePlans[0] ? `Plano ativo · Abordagem ${p.carePlans[0].tipoAbordagem}` : "Criar plano terapêutico"}
            </Link>
          )}
          {p.carePlans[0] && <Link href={`/pacientes/${p.id}/multidisciplinar`} className="btn-secondary">Equipe multidisciplinar</Link>}
          <Link href={`/pacientes/${p.id}/prescricoes`} className="btn-secondary">Prescrições</Link>
          {p.carePlans[0] && <Link href={`/pacientes/${p.id}/acompanhamento`} className="btn-secondary">Acompanhamento</Link>}
          {(p.carePlans[0] || p.statusJornada === "PREVENTIVO" || p.statusJornada === "ALTA") && <Link href={`/pacientes/${p.id}/renovacao`} className="btn-secondary">Renovação</Link>}
          <Link href={`/pacientes/${p.id}/exames`} className="btn-secondary">Exames</Link>
          {pode(user.role, "registrarTriagem") && (
            <Link href={`/pacientes/${p.id}/triagem`} className={a ? "btn-secondary" : "btn-primary"}>{a ? "Nova triagem" : "Iniciar triagem"}</Link>
          )}
        </div>
      </div>

      {alertasSeguranca.length > 0 && (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" aria-label="Alertas clínicos de segurança">
          <p className="mb-1 font-semibold">Alertas clínicos de segurança</p>
          <ul className="list-inside list-disc space-y-1">{alertasSeguranca.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
      )}

      {!a ? (
        <div className="card"><p className="muted">Triagem ainda não realizada.</p></div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <section className="card space-y-3">
            <h2 className="h2">Última triagem · {a.dataAvaliacao.toLocaleDateString("pt-BR")}</h2>
            <div className="flex items-center gap-2"><RiscoBadge nivel={a.classificacaoRisco} /><span className="text-sm">{ROTULO_ABORDAGEM[a.abordagemDefinida]}</span></div>
            <p className="text-xs text-slate-500">Registrada por {a.avaliador.nome}</p>
            {(a.riscoSugerido !== a.classificacaoRisco || a.abordagemSugerida !== a.abordagemDefinida) && (
              <div className="rounded-md bg-sky-50 p-3 text-sm">
                <p><SugestaoTag /> risco {a.riscoSugerido.toLowerCase().replace("_", " ")}, abordagem {a.abordagemSugerida}</p>
                <p className="mt-1">Decisão do profissional: {a.justificativaDecisao}</p>
              </div>
            )}
            {motor && (
              <div className="text-sm">
                <p className="font-medium">Critérios:</p>
                <ul className="list-inside list-disc">{motor.risco.criterios.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
          </section>
          <section className="card space-y-2">
            <h2 className="h2">Avaliação funcional</h2>
            <table className="w-full text-sm"><tbody>
              {motor?.achadosFisicos.map((x) => (
                <tr key={x.codigo} className="border-b last:border-0">
                  <td className="py-1.5">{x.teste}</td><td className="py-1.5 text-right">{x.valor ?? "—"}</td>
                  <td className={`py-1.5 pl-3 ${x.alterado ? "text-red-700" : "text-slate-500"}`}>{x.interpretacao}</td>
                </tr>
              ))}
              <tr><td className="py-1.5">SARC-F</td><td className="py-1.5 text-right">{a.sarcF}</td><td className="py-1.5 pl-3 text-slate-500">{motor?.sarcF.positivo ? "Rastreio positivo" : "Negativo"}</td></tr>
            </tbody></table>
          </section>
        </div>
      )}

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="h2">Exames baseline</h2>
          <Link href={`/pacientes/${p.id}/exames`} className="text-sm font-medium text-teal-800 hover:underline">Todos os exames e resultados →</Link>
        </div>
        {p.examOrders.length === 0 ? <p className="muted">Nenhum exame solicitado.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-2">Exame</th><th>Justificativa clínica</th><th>Status</th></tr></thead>
            <tbody>
              {p.examOrders.map((e) => (
                <tr key={e.id} className="border-t"><td className="py-2 pr-3">{e.nome}</td><td className="pr-3 text-slate-600">{e.justificativaClinica}</td><td>{STATUS_EXAME[e.status]}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {podeExportar && (
        <section className="card space-y-3">
          <h2 className="h2">Documentos e relatórios</h2>
          <div className="flex flex-wrap items-end gap-3">
            {ultimoPlano ? (
              <>
                <a className="btn-secondary" target="_blank" rel="noopener" href={`/pacientes/${p.id}/plano/pdf?publico=paciente&plano=${ultimoPlano.id}`}>PDF do plano · versão paciente</a>
                <a className="btn-secondary" target="_blank" rel="noopener" href={`/pacientes/${p.id}/plano/pdf?publico=equipe&plano=${ultimoPlano.id}`}>PDF do plano · versão equipe</a>
              </>
            ) : (
              <p className="muted">O PDF do plano fica disponível depois que o plano terapêutico é criado.</p>
            )}
            <form action={`/pacientes/${p.id}/relatorio-anual/pdf`} method="get" target="_blank" className="flex items-end gap-2">
              <label className="text-sm">
                <span className="block text-slate-600">Relatório anual</span>
                <select name="ano" className="input w-28" defaultValue={anoAtual} aria-label="Ano do relatório">
                  {anos.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </label>
              <button className="btn-secondary" type="submit">Gerar relatório anual</button>
            </form>
          </div>
          {ultimoPlano && <p className="text-xs text-slate-500">Plano v{ultimoPlano.versao}{ultimoPlano.status === "ATIVO" ? " (ativo)" : ""}. Cada exportação fica registrada na auditoria.</p>}
        </section>
      )}

      <section className="card space-y-2">
        <h2 className="h2">Histórico</h2>
        <div className="grid gap-4 text-sm md:grid-cols-2">
          <div><p className="font-medium">Comorbidades</p><p className="text-slate-600">{p.comorbidades.join(", ") || "—"}</p></div>
          <div><p className="font-medium">Medicamentos</p><p className="text-slate-600">{p.medicamentosEmUso.join(", ") || "—"}</p></div>
          <div><p className="font-medium">Fraturas prévias</p>
            {p.fraturas.length === 0 ? <p className="text-slate-600">—</p> : <ul className="text-slate-600">{p.fraturas.map((f) => <li key={f.id}>{f.local} · {f.data.toLocaleDateString("pt-BR")} · {f.mecanismo === "FRAGILIDADE" ? "fragilidade" : f.mecanismo === "TRAUMA_ALTA_ENERGIA" ? "alta energia" : "desconhecido"}</li>)}</ul>}
          </div>
          <div><p className="font-medium">Corticosteroide</p><p className="text-slate-600">{p.corticoideUso ? `${p.corticoideDoseMgDia ?? "?"} mg/dia por ${p.corticoideMeses ?? "?"} meses` : "Não"}</p></div>
        </div>
      </section>
    </div>
  );
}
