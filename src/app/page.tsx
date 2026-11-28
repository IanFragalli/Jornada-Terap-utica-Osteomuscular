import Link from "next/link";
import { prisma } from "@/lib/db";
import { exigirSessao } from "@/lib/auth/session";
import { pode } from "@/lib/auth/roles";
import { ROTULO_STATUS_JORNADA, statusEfetivo, type StatusJornada } from "@/lib/clinical/renovacao";
import { ROTULO_FRENTE } from "@/lib/clinical/multidisciplinar";

const dataBr = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
/** Itens que ainda valem: ciclo ativo, plano preventivo ativo ou exame avulso (seção 9: alertas automáticos). */
const VIGENTE = { OR: [{ carePlan: { status: "ATIVO" as const } }, { preventivePlan: { ativo: true } }] };

export default async function Dashboard() {
  const user = await exigirSessao();
  // Administrador não vê indicadores clínicos (LGPD): painel só com cadastro
  if (!pode(user.role, "verPaciente")) {
    const total = await prisma.patient.count();
    return (
      <div className="space-y-6">
        <h1 className="h1">Dashboard</h1>
        <section className="card space-y-3">
          <p>{total} paciente(s) cadastrado(s).</p>
          <p className="muted">O perfil administrador cadastra pacientes e gerencia usuários. Os dados clínicos ficam restritos à equipe assistencial.</p>
          <div className="flex gap-2"><Link href="/pacientes/novo" className="btn-primary">+ Novo paciente</Link><Link href="/pacientes" className="btn-secondary">Lista de pacientes</Link></div>
        </section>
      </div>
    );
  }
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const fimMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);
  const [pacientes, porRisco, examesPendentes, vencidos, retornosMes, retornosAtrasados] = await Promise.all([
    prisma.patient.findMany({ select: { id: true, nome: true, statusJornada: true, assessments: { select: { id: true }, take: 1 }, carePlans: { where: { status: "ATIVO" }, take: 1, select: { dataFimPrevista: true, versao: true, tipoAbordagem: true } } } }),
    prisma.assessment.groupBy({ by: ["classificacaoRisco"], _count: true }),
    prisma.examOrder.count({ where: { status: "PENDENTE", OR: [...VIGENTE.OR, { carePlanId: null, preventivePlanId: null }] } }),
    prisma.examOrder.findMany({
      where: { status: { not: "LAUDADO" }, dataPrevista: { lt: hoje }, OR: [...VIGENTE.OR, { carePlanId: null, preventivePlanId: null }] },
      include: { patient: { select: { id: true, nome: true } } },
      orderBy: { dataPrevista: "asc" },
      take: 50,
    }),
    prisma.appointment.count({ where: { dataPrevista: { gte: inicioMes, lt: fimMes }, status: "AGENDADO", ...VIGENTE } }),
    prisma.appointment.findMany({
      where: { status: "AGENDADO", dataPrevista: { lt: hoje }, ...VIGENTE },
      include: { patient: { select: { id: true, nome: true } }, preventivePlan: { select: { id: true } } },
      orderBy: { dataPrevista: "asc" },
      take: 50,
    }),
  ]);

  const comStatus = pacientes.map((p) => ({ ...p, status: statusEfetivo({ statusJornada: p.statusJornada, fimPlanoAtivo: p.carePlans[0]?.dataFimPrevista ?? null, hoje }) }));
  const contar = (s: StatusJornada) => comStatus.filter((p) => p.status === s).length;
  const emRenovacao = comStatus.filter((p) => p.status === "EM_RENOVACAO").sort((a, b) => a.carePlans[0].dataFimPrevista.getTime() - b.carePlans[0].dataFimPrevista.getTime());
  const contagemRisco = Object.fromEntries(porRisco.map((r) => [r.classificacaoRisco, r._count]));
  const semTriagem = pacientes.filter((p) => p.assessments.length === 0).length;

  const status: { s: StatusJornada; valor: number }[] = (["ATIVO", "EM_RENOVACAO", "PREVENTIVO", "ALTA"] as StatusJornada[]).map((s) => ({ s, valor: contar(s) }));
  const cards = [
    { label: "Pacientes", valor: pacientes.length },
    { label: "Triagem pendente", valor: semTriagem },
    { label: "Exames pendentes", valor: examesPendentes },
    { label: "Exames vencidos", valor: vencidos.length },
    { label: "Retornos do mês", valor: retornosMes },
    { label: "Alto / muito alto risco", valor: (contagemRisco.ALTO ?? 0) + (contagemRisco.MUITO_ALTO ?? 0) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="h1">Dashboard</h1>
        <Link href="/pacientes/novo" className="btn-primary">+ Novo paciente</Link>
      </div>

      <section aria-label="Pacientes por status" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {status.map(({ s, valor }) => (
          <Link key={s} href={`/pacientes?status=${s}`} className="card block hover:border-teal-600">
            <p className="muted">{ROTULO_STATUS_JORNADA[s]}</p>
            <p className="text-3xl font-semibold">{valor}</p>
          </Link>
        ))}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => (
          <div key={c.label} className="card"><p className="muted">{c.label}</p><p className="text-3xl font-semibold">{c.valor}</p></div>
        ))}
      </div>

      {emRenovacao.length > 0 && (
        <section className="card">
          <h2 className="h2 mb-2">Ciclos a decidir: renovação, preventivo ou alta</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-2">Paciente</th><th>Ciclo</th><th>Término previsto</th></tr></thead>
            <tbody>
              {emRenovacao.map((p) => {
                const c = p.carePlans[0];
                return (
                  <tr key={p.id} className="border-t">
                    <td className="py-2"><Link href={`/pacientes/${p.id}/renovacao`} className="font-medium text-teal-800 hover:underline">{p.nome}</Link></td>
                    <td>Ciclo {c.versao} · Abordagem {c.tipoAbordagem}</td>
                    <td className={c.dataFimPrevista < hoje ? "text-red-700" : ""}>{dataBr(c.dataFimPrevista)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      <section className="card">
        <h2 className="h2 mb-2">Retornos atrasados</h2>
        {retornosAtrasados.length === 0 ? <p className="muted">Nenhum retorno atrasado.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-2">Paciente</th><th>Retorno</th><th>Frente</th><th>Previsto para</th></tr></thead>
            <tbody>
              {retornosAtrasados.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="py-2"><Link href={`/pacientes/${r.patient.id}`} className="font-medium text-teal-800 hover:underline">{r.patient.nome}</Link></td>
                  <td>{r.descricao}{r.preventivePlan && <span className="ml-1 text-xs text-slate-500">(preventivo)</span>}</td>
                  <td>{ROTULO_FRENTE[r.frente as keyof typeof ROTULO_FRENTE] ?? r.frente}</td>
                  <td className="text-red-700">{dataBr(r.dataPrevista)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <h2 className="h2 mb-2">Exames de controle vencidos</h2>
        {vencidos.length === 0 ? <p className="muted">Nenhum exame vencido.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-2">Paciente</th><th>Exame</th><th>Previsto para</th></tr></thead>
            <tbody>
              {vencidos.map((e) => (
                <tr key={e.id} className="border-t">
                  <td className="py-2"><Link href={`/pacientes/${e.patient.id}/exames`} className="font-medium text-teal-800 hover:underline">{e.patient.nome}</Link></td>
                  <td>{e.nome}</td>
                  <td className="text-red-700">{dataBr(e.dataPrevista!)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <Link href="/agenda" className="text-sm font-medium text-teal-800 hover:underline">Ver agenda compartilhada →</Link>
    </div>
  );
}
