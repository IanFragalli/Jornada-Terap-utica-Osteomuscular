"use client";

import { useMemo, useState, useTransition } from "react";
import { gerarExamesMomento } from "./actions";
import { MOMENTOS, ROTULO_MOMENTO, dataPrevistaMomento, sugerirExamesMomento } from "@/lib/clinical/jornada-exames";
import type { ContextoSugestao, Momento } from "@/lib/clinical/exames";
import { SugestaoTag } from "@/components/badges";

export function GeradorExames({
  patientId,
  ctx,
  inicioPadrao,
  jaSolicitados,
}: {
  patientId: string;
  ctx: ContextoSugestao;
  inicioPadrao: string; // yyyy-mm-dd
  jaSolicitados: Partial<Record<Momento, number>>;
}) {
  const [aberto, setAberto] = useState(false);
  const [momento, setMomento] = useState<Momento>(MOMENTOS.find((m) => !jaSolicitados[m]) ?? "M3");
  const [inicio, setInicio] = useState(inicioPadrao);
  const [sel, setSel] = useState<Record<string, { sel: boolean; just: string }>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();

  const sugeridos = useMemo(() => sugerirExamesMomento(momento, ctx), [momento, ctx]);
  const estado = (codigo: string, padrao: { preSelecionado: boolean; justificativaPadrao: string }) =>
    sel[codigo] ?? { sel: padrao.preSelecionado, just: padrao.justificativaPadrao };
  const prevista = momento !== "BASELINE" && inicio ? dataPrevistaMomento(new Date(`${inicio}T12:00:00`), momento) : null;

  function trocarMomento(m: Momento) {
    setMomento(m);
    setSel({});
    setErro(null);
    setOk(null);
  }

  function enviar() {
    setErro(null);
    setOk(null);
    const exames = sugeridos
      .map((e) => ({ codigo: e.codigo, v: estado(e.codigo, e) }))
      .filter(({ v }) => v.sel)
      .map(({ codigo, v }) => ({ codigo, justificativaClinica: v.just }));
    startTransition(async () => {
      const res = await gerarExamesMomento(patientId, { momento, inicioJornada: `${inicio}T12:00:00`, exames });
      if (!res.ok) return setErro(res.erro);
      setOk(`${res.data.criados} exame(s) solicitados para ${ROTULO_MOMENTO[momento]}.`);
      setSel({});
    });
  }

  if (!aberto)
    return <button className="btn-primary" onClick={() => setAberto(true)}>+ Solicitar exames de um momento</button>;

  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3"><h2 className="h2">Solicitar exames por momento</h2><SugestaoTag /></div>
        <button className="btn-secondary" onClick={() => setAberto(false)}>Fechar</button>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label className="label">Momento da jornada</label>
          <div className="flex gap-1">
            {MOMENTOS.map((m) => (
              <button key={m} type="button" onClick={() => trocarMomento(m)} className={`rounded-md border px-3 py-1.5 text-sm ${m === momento ? "border-teal-700 bg-teal-50 font-semibold text-teal-900" : "border-slate-300 bg-white"}`}>
                {ROTULO_MOMENTO[m]}{jaSolicitados[m] ? " ✓" : ""}
              </button>
            ))}
          </div>
        </div>
        {momento !== "BASELINE" && (
          <div>
            <label className="label">Início da jornada</label>
            <input className="input" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          </div>
        )}
        {prevista && <p className="pb-2 text-sm">Data prevista: <strong>{prevista.toLocaleDateString("pt-BR")}</strong></p>}
      </div>
      {jaSolicitados[momento] ? (
        <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">Já existem {jaSolicitados[momento]} exame(s) solicitados para {ROTULO_MOMENTO[momento]}. Novos pedidos serão adicionados, sem substituir os anteriores.</p>
      ) : null}
      <div className="space-y-2">
        {sugeridos.map((e) => {
          const v = estado(e.codigo, e);
          return (
            <div key={e.codigo} className="rounded-md border border-slate-200 p-2">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={v.sel} onChange={(ev) => setSel({ ...sel, [e.codigo]: { ...v, sel: ev.target.checked } })} />
                <span><span className="font-medium">{e.nome}</span>{e.condicao && <span className="block text-xs text-slate-500">{e.condicao}</span>}</span>
              </label>
              {v.sel && (
                <input className={`input mt-2 text-xs ${v.just.trim().length < 3 ? "border-red-400" : ""}`} value={v.just} placeholder="Justificativa clínica" onChange={(ev) => setSel({ ...sel, [e.codigo]: { ...v, just: ev.target.value } })} />
              )}
            </div>
          );
        })}
      </div>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      {ok && <p className="text-sm text-emerald-700">{ok}</p>}
      <div className="flex justify-end"><button className="btn-primary" disabled={pendente} onClick={enviar}>{pendente ? "Solicitando…" : "Solicitar exames selecionados"}</button></div>
    </div>
  );
}
