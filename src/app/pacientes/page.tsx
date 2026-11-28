import Link from "next/link";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { RiscoBadge } from "@/components/badges";
import { calcularIdade } from "@/lib/triage/engine";

export default async function PacientesPage() {
  await exigirPermissao("verPaciente");
  const pacientes = await prisma.patient.findMany({
    orderBy: { criadoEm: "desc" },
    include: { assessments: { orderBy: { dataAvaliacao: "desc" }, take: 1 } },
  });
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="h1">Pacientes</h1>
        <Link href="/pacientes/novo" className="btn-primary">+ Novo paciente</Link>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b bg-slate-50 text-left text-slate-600">
            <tr><th className="px-4 py-3">Nome</th><th className="px-4 py-3">Idade</th><th className="px-4 py-3">Risco</th><th className="px-4 py-3">Abordagem</th><th className="px-4 py-3">Última avaliação</th></tr>
          </thead>
          <tbody>
            {pacientes.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">Nenhum paciente cadastrado.</td></tr>}
            {pacientes.map((p) => {
              const a = p.assessments[0];
              return (
                <tr key={p.id} className="border-b last:border-0 hover:bg-slate-50">
                  <td className="px-4 py-3"><Link href={`/pacientes/${p.id}`} className="font-medium text-teal-800 hover:underline">{p.nome}</Link></td>
                  <td className="px-4 py-3">{calcularIdade(p.dataNascimento, new Date())}</td>
                  <td className="px-4 py-3">{a ? <RiscoBadge nivel={a.classificacaoRisco} /> : <span className="muted">Triagem pendente</span>}</td>
                  <td className="px-4 py-3">{a?.abordagemDefinida ?? "—"}</td>
                  <td className="px-4 py-3">{a ? a.dataAvaliacao.toLocaleDateString("pt-BR") : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
