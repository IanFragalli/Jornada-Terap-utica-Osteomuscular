import Link from "next/link";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirPermissao } from "@/lib/auth/session";
import { podeAtuarNaFrente } from "@/lib/auth/roles";
import { ROTULO_FRENTE, type Frente } from "@/lib/clinical/multidisciplinar";
import { agendaView } from "@/lib/clinical/serializar";
import { AgendaItem } from "@/app/pacientes/[id]/multidisciplinar/agenda-item";

const FRENTES: Frente[] = ["MEDICO", "NUTRICIONISTA", "FISIOTERAPEUTA", "EDUCADOR_FISICO"];

export default async function AgendaPage({ searchParams }: { searchParams: { frente?: string; mes?: string } }) {
  const user = await exigirPermissao("verPaciente");
  const frente = FRENTES.includes(searchParams.frente as Frente) ? (searchParams.frente as Frente) : FRENTES.includes(user.role as Frente) && user.role !== "MEDICO" ? (user.role as Frente) : undefined;

  const hoje = new Date();
  const [ano, mes] = (searchParams.mes ?? `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`).split("-").map(Number);
  const inicio = new Date(Date.UTC(ano, mes - 1, 1));
  const fim = new Date(Date.UTC(ano, mes, 1));
  const mesAnterior = new Date(Date.UTC(ano, mes - 2, 1)).toISOString().slice(0, 7);
  const mesSeguinte = fim.toISOString().slice(0, 7);

  const [itens, atrasados, profissionais] = await Promise.all([
    prisma.appointment.findMany({
      where: { dataPrevista: { gte: inicio, lt: fim }, ...(frente ? { frente: frente as Role } : {}), OR: [{ carePlan: { status: "ATIVO" } }, { preventivePlan: { ativo: true } }] },
      include: { patient: { select: { id: true, nome: true } }, responsavel: { select: { nome: true } } },
      orderBy: [{ dataPrevista: "asc" }, { frente: "asc" }],
    }),
    prisma.appointment.count({ where: { status: "AGENDADO", dataPrevista: { lt: new Date(hoje.toDateString()) }, ...(frente ? { frente: frente as Role } : {}), OR: [{ carePlan: { status: "ATIVO" } }, { preventivePlan: { ativo: true } }] } }),
    prisma.user.findMany({ where: { ativo: true, role: { in: FRENTES } }, select: { id: true, nome: true, role: true } }),
  ]);
  const q = (f?: string, m?: string) => `/agenda?${new URLSearchParams({ ...(f ? { frente: f } : {}), mes: m ?? `${ano}-${String(mes).padStart(2, "0")}` })}`;

  return (
    <div className="space-y-6">
      <h1 className="h1">Agenda compartilhada</h1>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={q(undefined)} className={`rounded-md border px-3 py-1.5 text-sm ${!frente ? "border-teal-700 bg-teal-50 font-semibold" : "border-slate-300 bg-white"}`}>Todas as frentes</Link>
        {FRENTES.map((f) => (
          <Link key={f} href={q(f)} className={`rounded-md border px-3 py-1.5 text-sm ${frente === f ? "border-teal-700 bg-teal-50 font-semibold" : "border-slate-300 bg-white"}`}>{ROTULO_FRENTE[f]}</Link>
        ))}
      </div>
      <div className="flex items-center gap-4">
        <Link href={q(frente, mesAnterior)} className="btn-secondary px-3 py-1">←</Link>
        <p className="font-semibold">{inicio.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
        <Link href={q(frente, mesSeguinte)} className="btn-secondary px-3 py-1">→</Link>
        {atrasados > 0 && <span className="badge bg-red-100 text-red-800">{atrasados} reavaliação(ões) atrasada(s)</span>}
      </div>
      <div className="card overflow-x-auto">
        {itens.length === 0 ? <p className="muted">Nenhuma reavaliação neste mês.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-2">Data</th><th>Paciente</th><th>Frente</th><th>Responsável</th><th>Status</th></tr></thead>
            <tbody>{itens.map((a) => <AgendaItem key={a.id} a={agendaView(a)} mostrarPaciente podeEditar={podeAtuarNaFrente(user.role, a.frente)} profissionais={profissionais} />)}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
