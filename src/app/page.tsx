import Link from "next/link";
import { prisma } from "@/lib/db";
import { exigirSessao } from "@/lib/auth/session";

export default async function Dashboard() {
  await exigirSessao();
  const [total, semTriagem, porRisco, examesPendentes] = await Promise.all([
    prisma.patient.count(),
    prisma.patient.count({ where: { assessments: { none: {} } } }),
    prisma.assessment.groupBy({ by: ["classificacaoRisco"], _count: true }),
    prisma.examOrder.count({ where: { status: "PENDENTE" } }),
  ]);
  const contagem = Object.fromEntries(porRisco.map((r) => [r.classificacaoRisco, r._count]));
  const cards = [
    { label: "Pacientes", valor: total },
    { label: "Triagem pendente", valor: semTriagem },
    { label: "Exames pendentes", valor: examesPendentes },
    { label: "Alto / muito alto risco", valor: (contagem.ALTO ?? 0) + (contagem.MUITO_ALTO ?? 0) },
  ];
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="h1">Dashboard</h1>
        <Link href="/pacientes/novo" className="btn-primary">+ Novo paciente</Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card"><p className="muted">{c.label}</p><p className="text-3xl font-semibold">{c.valor}</p></div>
        ))}
      </div>
      <p className="muted">Alertas de exames vencidos e retornos do mês entram com os módulos de exames e acompanhamento.</p>
    </div>
  );
}
