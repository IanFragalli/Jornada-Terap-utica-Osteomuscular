"use client";

import { useState, useTransition } from "react";
import { alterarStatusPlano, avaliarCriterio } from "./actions";
import type { StatusCriterio } from "@/lib/clinical/abordagens";

const ROTULO_CRITERIO: Record<StatusCriterio, string> = { NAO_AVALIADO: "Não avaliado", ATINGIDO: "Atingido", PARCIAL: "Parcial", NAO_ATINGIDO: "Não atingido" };
const COR_CRITERIO: Record<StatusCriterio, string> = { NAO_AVALIADO: "", ATINGIDO: "text-emerald-700", PARCIAL: "text-amber-700", NAO_ATINGIDO: "text-red-700" };

export function CriterioSelect({ planoId, indice, status, podeEditar }: { planoId: string; indice: number; status: StatusCriterio; podeEditar: boolean }) {
  const [pendente, startTransition] = useTransition();
  const [valor, setValor] = useState(status);
  if (!podeEditar) return <span className={`text-sm ${COR_CRITERIO[status]}`}>{ROTULO_CRITERIO[status]}</span>;
  return (
    <select
      aria-label="Avaliação do critério"
      className={`input w-auto py-1 text-sm ${COR_CRITERIO[valor]}`}
      value={valor}
      disabled={pendente}
      onChange={(e) => {
        const novo = e.target.value as StatusCriterio;
        setValor(novo);
        startTransition(async () => {
          const r = await avaliarCriterio(planoId, { indice, status: novo });
          if (!r.ok) setValor(status);
        });
      }}
    >
      {(Object.keys(ROTULO_CRITERIO) as StatusCriterio[]).map((s) => <option key={s} value={s}>{ROTULO_CRITERIO[s]}</option>)}
    </select>
  );
}

export function StatusPlanoControle({ planoId, status }: { planoId: string; status: string }) {
  const [acao, setAcao] = useState<"CONCLUIDO" | "SUSPENSO" | "ATIVO" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();

  const opcoes = status === "ATIVO" ? ([["SUSPENSO", "Suspender"], ["CONCLUIDO", "Concluir"]] as const) : status === "SUSPENSO" ? ([["ATIVO", "Reativar"], ["CONCLUIDO", "Concluir"]] as const) : [];
  if (!opcoes.length) return null;

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {opcoes.map(([s, rotulo]) => (
          <button key={s} className="btn-secondary" onClick={() => { setAcao(s); setErro(null); }}>{rotulo}</button>
        ))}
      </div>
      {acao && (
        <div className="space-y-2 rounded-md bg-slate-50 p-3">
          <label className="label" htmlFor="motivo-status">Motivo</label>
          <input id="motivo-status" className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          {erro && <p className="text-sm text-red-700">{erro}</p>}
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setAcao(null)}>Cancelar</button>
            <button
              className="btn-primary"
              disabled={pendente}
              onClick={() =>
                startTransition(async () => {
                  const r = await alterarStatusPlano(planoId, { status: acao, motivo });
                  if (!r.ok) return setErro(r.erro);
                  setAcao(null);
                  setMotivo("");
                })
              }
            >
              Confirmar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
