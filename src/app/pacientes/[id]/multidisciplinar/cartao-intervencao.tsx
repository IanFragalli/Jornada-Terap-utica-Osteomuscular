"use client";

import { useState, useTransition } from "react";
import { encerrarIntervencao, registrarMedicao } from "./actions";
import { descreverAlvo, situacaoMeta, ultimaMedicao, type Meta } from "@/lib/clinical/multidisciplinar";

export type IntervencaoView = {
  id: string;
  descricao: string;
  frequencia: string;
  duracao: string;
  criterioProgressao: string;
  responsavel: string | null;
  metas: Meta[];
  ativa: boolean;
  motivoEncerramento: string | null;
};

const COR = { ATINGIDA: "bg-emerald-100 text-emerald-800", NAO_ATINGIDA: "bg-amber-100 text-amber-800", SEM_MEDICAO: "bg-slate-100 text-slate-600" } as const;
const ROTULO = { ATINGIDA: "Meta atingida", NAO_ATINGIDA: "Abaixo da meta", SEM_MEDICAO: "Sem medição" } as const;

export function CartaoIntervencao({ i, podeEditar }: { i: IntervencaoView; podeEditar: boolean }) {
  const [medindo, setMedindo] = useState<number | null>(null);
  const [valor, setValor] = useState("");
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [erro, setErro] = useState<string | null>(null);
  const [alerta, setAlerta] = useState<string | null>(null);
  const [encerrando, setEncerrando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [pendente, startTransition] = useTransition();

  function salvarMedicao(idx: number) {
    setErro(null);
    const v = Number(valor.replace(",", "."));
    if (valor.trim() === "" || Number.isNaN(v)) return setErro("Informe um valor numérico");
    startTransition(async () => {
      const r = await registrarMedicao(i.id, { metaIndice: idx, valor: v, data: `${data}T12:00:00Z` });
      if (!r.ok) return setErro(r.erro);
      setAlerta(r.data.alerta);
      setMedindo(null);
      setValor("");
    });
  }

  return (
    <div className={`rounded-lg border p-4 ${i.ativa ? "border-slate-200 bg-white" : "border-dashed border-slate-300 bg-slate-50 opacity-75"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{i.descricao}</p>
          <p className="text-xs text-slate-500">{i.frequencia} · {i.duracao} · Responsável: {i.responsavel ?? "a definir"}</p>
          <p className="text-xs text-slate-500">Progressão: {i.criterioProgressao}</p>
          {!i.ativa && <p className="text-xs text-slate-500">Encerrada: {i.motivoEncerramento}</p>}
        </div>
        {podeEditar && i.ativa && !encerrando && <button className="text-xs text-slate-500 hover:underline" onClick={() => setEncerrando(true)}>Encerrar</button>}
      </div>

      {encerrando && (
        <div className="mt-2 flex gap-2">
          <input aria-label="Motivo do encerramento" className="input" placeholder="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <button className="btn-secondary" onClick={() => setEncerrando(false)}>Cancelar</button>
          <button className="btn-primary" disabled={pendente} onClick={() => startTransition(async () => { const r = await encerrarIntervencao(i.id, motivo); if (!r.ok) setErro(r.erro); else setEncerrando(false); })}>Encerrar</button>
        </div>
      )}

      <table className="mt-3 w-full text-sm">
        <tbody>
          {i.metas.map((m, idx) => {
            const s = situacaoMeta(m);
            const u = ultimaMedicao(m);
            return (
              <tr key={idx} className="border-t align-top">
                <td className="py-2 pr-2">{m.indicador}</td>
                <td className="py-2 pr-2 text-slate-600">Meta: {descreverAlvo(m)}</td>
                <td className="py-2 pr-2">{u ? `${u.valor.toLocaleString("pt-BR")} ${m.unidade} em ${new Date(u.data).toLocaleDateString("pt-BR", { timeZone: "UTC" })}` : "—"}</td>
                <td className="py-2 pr-2"><span className={`badge ${COR[s]}`}>{ROTULO[s]}</span></td>
                <td className="py-2 text-right">
                  {podeEditar && i.ativa && medindo !== idx && <button className="btn-secondary px-2 py-1 text-xs" onClick={() => { setMedindo(idx); setErro(null); }}>Registrar medição</button>}
                  {medindo === idx && (
                    <div className="flex justify-end gap-1">
                      <input aria-label={`Valor de ${m.indicador}`} className="input w-24 py-1" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
                      <input aria-label="Data da medição" className="input w-36 py-1" type="date" value={data} onChange={(e) => setData(e.target.value)} />
                      <button className="btn-primary px-2 py-1 text-xs" disabled={pendente} onClick={() => salvarMedicao(idx)}>Salvar</button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {erro && <p className="mt-2 text-sm text-red-700">{erro}</p>}
      {alerta && <p className="mt-2 rounded-md bg-red-50 p-2 text-sm text-red-800">Alerta clínico: {alerta}</p>}
    </div>
  );
}
