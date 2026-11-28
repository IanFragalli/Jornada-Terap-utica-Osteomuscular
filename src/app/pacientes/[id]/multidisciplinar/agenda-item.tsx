"use client";

import { useState, useTransition } from "react";
import { atualizarAgenda } from "./actions";

export type AgendaView = {
  id: string;
  paciente?: { id: string; nome: string };
  frente: string;
  frenteRotulo: string;
  descricao: string;
  diaDoPlano: number;
  dataPrevista: string;
  status: "AGENDADO" | "REALIZADO" | "FALTOU" | "CANCELADO";
  responsavelId: string | null;
  responsavel: string | null;
  observacoes: string | null;
};

const ROTULO = { AGENDADO: "Agendado", REALIZADO: "Realizado", FALTOU: "Faltou", CANCELADO: "Cancelado" } as const;
const COR = { AGENDADO: "bg-sky-100 text-sky-800", REALIZADO: "bg-emerald-100 text-emerald-800", FALTOU: "bg-red-100 text-red-800", CANCELADO: "bg-slate-200 text-slate-600" } as const;

export function AgendaItem({ a, podeEditar, profissionais, mostrarPaciente }: { a: AgendaView; podeEditar: boolean; profissionais: { id: string; nome: string; role: string }[]; mostrarPaciente?: boolean }) {
  const [editando, setEditando] = useState(false);
  const [status, setStatus] = useState(a.status);
  const [data, setData] = useState(a.dataPrevista.slice(0, 10));
  const [resp, setResp] = useState(a.responsavelId ?? "");
  const [obs, setObs] = useState(a.observacoes ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();
  const atrasado = a.status === "AGENDADO" && new Date(a.dataPrevista) < new Date(new Date().toDateString());

  return (
    <tr className="border-t align-top">
      <td className={`py-2 pr-2 ${atrasado ? "text-red-700" : ""}`}>{new Date(a.dataPrevista).toLocaleDateString("pt-BR", { timeZone: "UTC" })}<span className="block text-xs text-slate-500">dia {a.diaDoPlano}</span></td>
      {mostrarPaciente && a.paciente && <td className="py-2 pr-2"><a className="font-medium text-teal-800 hover:underline" href={`/pacientes/${a.paciente.id}/multidisciplinar`}>{a.paciente.nome}</a></td>}
      <td className="py-2 pr-2">{a.frenteRotulo}<span className="block text-xs text-slate-500">{a.descricao}</span></td>
      <td className="py-2 pr-2">{a.responsavel ?? <span className="text-slate-400">a definir</span>}</td>
      <td className="py-2 pr-2">
        {!editando ? (
          <div className="flex items-center gap-2">
            <span className={`badge ${COR[a.status]}`}>{ROTULO[a.status]}</span>
            {atrasado && <span className="badge bg-red-100 text-red-800">Atrasado</span>}
            {podeEditar && <button className="text-xs text-teal-800 hover:underline" onClick={() => setEditando(true)}>Atualizar</button>}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <select aria-label="Status do agendamento" className="input w-auto py-1" value={status} onChange={(e) => setStatus(e.target.value as AgendaView["status"])}>
                {(Object.keys(ROTULO) as AgendaView["status"][]).map((s) => <option key={s} value={s}>{ROTULO[s]}</option>)}
              </select>
              <input aria-label="Data do agendamento" className="input w-auto py-1" type="date" value={data} onChange={(e) => setData(e.target.value)} />
              <select aria-label="Responsável" className="input w-auto py-1" value={resp} onChange={(e) => setResp(e.target.value)}>
                <option value="">A definir</option>
                {profissionais.filter((p) => p.role === a.frente).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </div>
            <input aria-label="Observações" className="input py-1" placeholder="Observações" value={obs} onChange={(e) => setObs(e.target.value)} />
            {erro && <p className="text-xs text-red-700">{erro}</p>}
            <div className="flex gap-2">
              <button className="btn-secondary px-2 py-1 text-xs" onClick={() => setEditando(false)}>Cancelar</button>
              <button className="btn-primary px-2 py-1 text-xs" disabled={pendente} onClick={() => startTransition(async () => {
                const r = await atualizarAgenda(a.id, { status, dataPrevista: `${data}T12:00:00Z`, responsavelId: resp || null, observacoes: obs });
                if (!r.ok) return setErro(r.erro);
                setEditando(false);
              })}>Salvar</button>
            </div>
          </div>
        )}
      </td>
    </tr>
  );
}
