"use client";

import { useState, useTransition } from "react";
import { atualizarExame } from "./actions";
import { CAMPOS_RESULTADO, diasDeAtraso, situacaoPrazo, type ResultadoExame, type StatusExame } from "@/lib/clinical/jornada-exames";

export type ExameView = {
  id: string;
  nome: string;
  codigo: string;
  justificativaClinica: string;
  status: StatusExame;
  dataSolicitacao: string;
  dataPrevista: string | null;
  dataResultado: string | null;
  resultado: ResultadoExame | null;
};

const ROTULO_STATUS: Record<StatusExame, string> = { PENDENTE: "Pendente", COLETADO: "Coletado", LAUDADO: "Laudado" };
const COR_STATUS: Record<StatusExame, string> = { PENDENTE: "bg-slate-100 text-slate-700", COLETADO: "bg-sky-100 text-sky-800", LAUDADO: "bg-emerald-100 text-emerald-800" };
const dia = (iso: string | null) => (iso ? iso.slice(0, 10) : "");
const fmtData = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : "—");

export function PrazoBadge({ status, dataPrevista }: { status: StatusExame; dataPrevista: string | null }) {
  const prev = dataPrevista ? new Date(dataPrevista) : null;
  const s = situacaoPrazo({ status, dataPrevista: prev }, new Date());
  if (s === "VENCIDO") return <span className="badge bg-red-100 text-red-800">Vencido há {diasDeAtraso(prev!, new Date())} dia(s)</span>;
  if (s === "PROXIMO") return <span className="badge bg-amber-100 text-amber-800">Vence em breve</span>;
  return null;
}

export function ExameLinha({ exame, podeEditar }: { exame: ExameView; podeEditar: boolean }) {
  const [editando, setEditando] = useState(false);
  const [pendente, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const campos = CAMPOS_RESULTADO[exame.codigo] ?? [];

  const [status, setStatus] = useState<StatusExame>(exame.status);
  const [dataPrevista, setDataPrevista] = useState(dia(exame.dataPrevista));
  const [dataResultado, setDataResultado] = useState(dia(exame.dataResultado));
  const [just, setJust] = useState(exame.justificativaClinica);
  const [valores, setValores] = useState<Record<string, string>>(
    Object.fromEntries(campos.map((c) => [c.chave, exame.resultado?.valores?.[c.chave]?.toString().replace(".", ",") ?? ""])),
  );
  const [laudo, setLaudo] = useState(exame.resultado?.laudo ?? "");
  const [motivo, setMotivo] = useState("");

  function salvar() {
    setErro(null);
    const nums = Object.fromEntries(
      Object.entries(valores).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, Number(v.replace(",", "."))]),
    );
    if (Object.values(nums).some((n) => Number.isNaN(n))) return setErro("Valores numéricos inválidos");
    startTransition(async () => {
      const res = await atualizarExame(exame.id, {
        status,
        dataPrevista: dataPrevista ? `${dataPrevista}T12:00:00Z` : null,
        dataResultado: dataResultado ? `${dataResultado}T12:00:00Z` : null,
        justificativaClinica: just,
        valores: nums,
        laudo,
        motivo,
      });
      if (!res.ok) return setErro(res.erro);
      setEditando(false);
      setMotivo("");
    });
  }

  const resumo = exame.resultado
    ? [
        ...campos.filter((c) => exame.resultado!.valores?.[c.chave] != null).map((c) => `${c.rotulo}: ${exame.resultado!.valores[c.chave].toLocaleString("pt-BR")} ${c.unidade}`),
        ...(exame.resultado.laudo ? [exame.resultado.laudo] : []),
      ].join(" · ")
    : null;

  return (
    <div className="border-t py-3 first:border-t-0">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{exame.nome}</p>
          <p className="text-xs text-slate-500">{exame.justificativaClinica}</p>
          {resumo && <p className="mt-1 text-sm text-slate-700">{resumo}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Previsto: {fmtData(exame.dataPrevista)}</span>
          {exame.dataResultado && <span className="text-slate-500">Resultado: {fmtData(exame.dataResultado)}</span>}
          <PrazoBadge status={exame.status} dataPrevista={exame.dataPrevista} />
          <span className={`badge ${COR_STATUS[exame.status]}`}>{ROTULO_STATUS[exame.status]}</span>
          {podeEditar && !editando && <button className="btn-secondary px-2 py-1 text-xs" onClick={() => setEditando(true)}>{exame.status === "LAUDADO" ? "Editar" : "Registrar"}</button>}
        </div>
      </div>

      {editando && (
        <div className="mt-3 space-y-3 rounded-md bg-slate-50 p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="label" htmlFor={`${exame.id}-status`}>Status</label>
              <select id={`${exame.id}-status`} className="input" value={status} onChange={(e) => setStatus(e.target.value as StatusExame)}>
                <option value="PENDENTE">Pendente</option><option value="COLETADO">Coletado</option><option value="LAUDADO">Laudado</option>
              </select></div>
            <div><label className="label" htmlFor={`${exame.id}-prev`}>Data prevista</label><input id={`${exame.id}-prev`} className="input" type="date" value={dataPrevista} onChange={(e) => setDataPrevista(e.target.value)} /></div>
            <div><label className="label" htmlFor={`${exame.id}-res`}>Data do resultado</label><input id={`${exame.id}-res`} className="input" type="date" value={dataResultado} onChange={(e) => setDataResultado(e.target.value)} /></div>
          </div>
          {campos.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {campos.map((c) => (
                <div key={c.chave}><label className="label" htmlFor={`${exame.id}-${c.chave}`}>{c.rotulo} ({c.unidade})</label>
                  <input id={`${exame.id}-${c.chave}`} className="input" inputMode="decimal" value={valores[c.chave]} onChange={(e) => setValores({ ...valores, [c.chave]: e.target.value })} /></div>
              ))}
            </div>
          )}
          <div><label className="label" htmlFor={`${exame.id}-laudo`}>Laudo / observações</label><textarea id={`${exame.id}-laudo`} className="input min-h-16" value={laudo} onChange={(e) => setLaudo(e.target.value)} /></div>
          <div><label className="label" htmlFor={`${exame.id}-just`}>Justificativa clínica</label><input id={`${exame.id}-just`} className="input" value={just} onChange={(e) => setJust(e.target.value)} /></div>
          {exame.status === "LAUDADO" && <div><label className="label" htmlFor={`${exame.id}-motivo`}>Motivo da alteração (obrigatório para exame já laudado)</label><input id={`${exame.id}-motivo`} className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></div>}
          {erro && <p className="text-sm text-red-700">{erro}</p>}
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setEditando(false)}>Cancelar</button>
            <button className="btn-primary" disabled={pendente} onClick={salvar}>{pendente ? "Salvando…" : "Salvar"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
