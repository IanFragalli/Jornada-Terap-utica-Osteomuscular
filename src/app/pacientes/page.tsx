import Link from "next/link";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { pode } from "@/lib/auth/roles";
import { RiscoBadge } from "@/components/badges";
import { calcularIdade } from "@/lib/triage/engine";
import { ROTULO_STATUS_JORNADA, statusEfetivo, type StatusJornada } from "@/lib/clinical/renovacao";

const STATUS: StatusJornada[] = ["TRIAGEM", "ATIVO", "EM_RENOVACAO", "PREVENTIVO", "ALTA"];

export default async function PacientesPage({ searchParams }: { searchParams: { status?: string; cadastrado?: string } }) {
  const user = await exigirPermissao("listarPacientes");
  // Sem acesso ao prontuário (administrador): só identificação e status, sem link para a ficha
  const clinico = pode(user.role, "verPaciente");
  const filtro = STATUS.includes(searchParams.status as StatusJornada) ? (searchParams.status as StatusJornada) : null;
  const hoje = new Date();
  const todos = (
    await prisma.patient.findMany({
      orderBy: { criadoEm: "desc" },
      include: { assessments: { orderBy: { dataAvaliacao: "desc" }, take: 1 }, carePlans: { where: { status: "ATIVO" }, take: 1, select: { dataFimPrevista: true, tipoAbordagem: true } } },
    })
  ).map((p) => ({ ...p, status: statusEfetivo({ statusJornada: p.statusJornada, fimPlanoAtivo: p.carePlans[0]?.dataFimPrevista ?? null, hoje }) }));
  const pacientes = filtro ? todos.filter((p) => p.status === filtro) : todos;
  const contagem = Object.fromEntries(STATUS.map((s) => [s, todos.filter((p) => p.status === s).length]));
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="h1">Pacientes</h1>
        <Link href="/pacientes/novo" className="btn-primary">+ Novo paciente</Link>
      </div>
      {searchParams.cadastrado && <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">Paciente cadastrado. A triagem será feita pelo médico.</div>}
      <nav aria-label="Filtrar por status" className="flex flex-wrap gap-2">
        <Link href="/pacientes" className={`rounded-md border px-3 py-1.5 text-sm ${!filtro ? "border-teal-700 bg-teal-50 font-semibold" : "border-slate-300 bg-white"}`}>Todos ({todos.length})</Link>
        {STATUS.map((s) => (
          <Link key={s} href={`/pacientes?status=${s}`} className={`rounded-md border px-3 py-1.5 text-sm ${filtro === s ? "border-teal-700 bg-teal-50 font-semibold" : "border-slate-300 bg-white"}`}>{ROTULO_STATUS_JORNADA[s]} ({contagem[s]})</Link>
        ))}
      </nav>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b bg-slate-50 text-left text-slate-600">
            <tr><th className="px-4 py-3">Nome</th><th className="px-4 py-3">Idade</th>{clinico && <th className="px-4 py-3">Risco</th>}<th className="px-4 py-3">Status</th>{clinico && <><th className="px-4 py-3">Abordagem</th><th className="px-4 py-3">Última avaliação</th></>}</tr>
          </thead>
          <tbody>
            {pacientes.length === 0 && <tr><td colSpan={clinico ? 6 : 3} className="px-4 py-6 text-center text-slate-500">Nenhum paciente {filtro ? "neste status" : "cadastrado"}.</td></tr>}
            {pacientes.map((p) => {
              const a = p.assessments[0];
              return (
                <tr key={p.id} className="border-b last:border-0 hover:bg-slate-50">
                  <td className="px-4 py-3">{clinico ? <Link href={`/pacientes/${p.id}`} className="font-medium text-teal-800 hover:underline">{p.nome}</Link> : <span className="font-medium">{p.nome}</span>}</td>
                  <td className="px-4 py-3">{calcularIdade(p.dataNascimento, new Date())}</td>
                  {clinico && <td className="px-4 py-3">{a ? <RiscoBadge nivel={a.classificacaoRisco} /> : <span className="muted">Triagem pendente</span>}</td>}
                  <td className="px-4 py-3">{ROTULO_STATUS_JORNADA[p.status]}</td>
                  {clinico && <td className="px-4 py-3">{p.carePlans[0]?.tipoAbordagem ?? a?.abordagemDefinida ?? "—"}</td>}
                  {clinico && <td className="px-4 py-3">{a ? a.dataAvaliacao.toLocaleDateString("pt-BR") : "—"}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
