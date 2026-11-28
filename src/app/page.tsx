import Link from "next/link";
import { prisma } from "@/lib/db";
import { exigirSessao } from "@/lib/auth/session";

export default async function Dashboard() {
  await exigirSessao();
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const fimMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);
  const [total, semTriagem, porRisco, examesPendentes, vencidos, retornosMes] = await Promise.all([
    prisma.patient.count(),
    prisma.patient.count({ where: { assessments: { none: {} } } }),
    prisma.assessment.groupBy({ by: ["classificacaoRisco"], _count: true }),
    prisma.examOrder.count({ where: { status: "PENDENTE" } }),
    prisma.examOrder.findMany({
      where: { status: { not: "LAUDADO" }, dataPrevista: { lt: hoje } },
      include: { patient: { select: { id: true, nome: true } } },
      orderBy: { dataPrevista: "asc" },
      take: 50,
    }),
    prisma.appointment.count({ where: { dataPrevista: { gte: inicioMes, lt: fimMes }, status: "AGENDADO", carePlan: { status: "ATIVO" } } }),
  ]);
  const contagem = Object.fromEntries(porRisco.map((r) => [r.classificacaoRisco, r._count]));
  const cards = [
    { label: "Pacientes", valor: total },
    { label: "Triagem pendente", valor: semTriagem },
    { label: "Exames pendentes", valor: examesPendentes },
    { label: "Exames vencidos", valor: vencidos.length },
    { label: "Retornos do mês", valor: retornosMes },
    { label: "Alto / muito alto risco", valor: (contagem.ALTO ?? 0) + (contagem.MUITO_ALTO ?? 0) },
  ];
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="h1">Dashboard</h1>
        <Link href="/pacientes/novo" className="btn-primary">+ Novo paciente</Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => (
          <div key={c.label} className="card"><p className="muted">{c.label}</p><p className="text-3xl font-semibold">{c.valor}</p></div>
        ))}
      </div>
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
                  <td className="text-red-700">{e.dataPrevista!.toLocaleDateString("pt-BR", { timeZone: "UTC" })}</td>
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
