"use client";

import { useState, useTransition } from "react";
import { adicionarIntervencao } from "./actions";
import { ROTULO_FRENTE, ROTULO_OPERADOR, type Frente, type ModeloIntervencao, type Operador } from "@/lib/clinical/multidisciplinar";
import { SugestaoTag } from "@/components/badges";

type MetaForm = { indicador: string; unidade: string; operador: Operador; valorAlvo: string; valorAlvoMax: string };
type Profissional = { id: string; nome: string; role: string };

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
const str = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));

export function NovaIntervencao({
  planoId,
  modelos,
  frentesPermitidas,
  profissionais,
  jaUsados,
}: {
  planoId: string;
  modelos: ModeloIntervencao[];
  frentesPermitidas: Frente[];
  profissionais: Profissional[];
  jaUsados: string[];
}) {
  const [aberto, setAberto] = useState(false);
  const [modelo, setModelo] = useState<ModeloIntervencao | null>(null);
  const [f, setF] = useState({ descricao: "", frequencia: "", duracao: "", criterioProgressao: "", responsavelId: "" });
  const [metas, setMetas] = useState<MetaForm[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();

  const disponiveis = modelos.filter((m) => frentesPermitidas.includes(m.frente));

  function escolher(m: ModeloIntervencao) {
    setModelo(m);
    setErro(null);
    setF({ descricao: m.descricao, frequencia: m.frequencia, duracao: m.duracao, criterioProgressao: m.criterioProgressao, responsavelId: "" });
    setMetas(m.metas.map((x) => ({ indicador: x.indicador, unidade: x.unidade, operador: x.operador, valorAlvo: str(x.valorAlvo), valorAlvoMax: str(x.valorAlvoMax) })));
  }

  function salvar() {
    if (!modelo) return;
    setErro(null);
    startTransition(async () => {
      const res = await adicionarIntervencao(planoId, {
        codigoModelo: modelo.codigo,
        frente: modelo.frente,
        categoria: modelo.categoria,
        responsavelId: f.responsavelId || null,
        descricao: f.descricao,
        frequencia: f.frequencia,
        duracao: f.duracao,
        criterioProgressao: f.criterioProgressao,
        metas: metas.map((m) => ({ indicador: m.indicador, unidade: m.unidade, operador: m.operador, valorAlvo: num(m.valorAlvo), valorAlvoMax: num(m.valorAlvoMax) })),
      });
      if (!res.ok) return setErro(res.erro);
      setModelo(null);
      setAberto(false);
    });
  }

  if (!disponiveis.length) return null;
  if (!aberto) return <button className="btn-primary" onClick={() => setAberto(true)}>+ Adicionar intervenção</button>;

  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3"><h2 className="h2">Nova intervenção</h2><SugestaoTag /></div>
        <button className="btn-secondary" onClick={() => { setAberto(false); setModelo(null); }}>Fechar</button>
      </div>
      {!modelo ? (
        <div className="space-y-4">
          {frentesPermitidas.map((fr) => (
            <div key={fr}>
              <p className="mb-1 text-sm font-semibold">{ROTULO_FRENTE[fr]}</p>
              <div className="grid gap-2 md:grid-cols-2">
                {disponiveis.filter((m) => m.frente === fr).map((m) => (
                  <button key={m.codigo} onClick={() => escolher(m)} className="rounded-md border border-slate-200 p-3 text-left text-sm hover:border-teal-600 hover:bg-teal-50">
                    <span className="font-medium">{m.descricao}</span>
                    <span className="block text-xs text-slate-500">{m.frequencia}{m.condicao ? ` · ${m.condicao}` : ""}{jaUsados.includes(m.codigo) ? " · já no plano" : ""}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-500">{ROTULO_FRENTE[modelo.frente]}</p>
          <div><label className="label" htmlFor="int-desc">Descrição</label><input id="int-desc" className="input" value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="label" htmlFor="int-freq">Frequência</label><input id="int-freq" className="input" value={f.frequencia} onChange={(e) => setF({ ...f, frequencia: e.target.value })} /></div>
            <div><label className="label" htmlFor="int-dur">Duração</label><input id="int-dur" className="input" value={f.duracao} onChange={(e) => setF({ ...f, duracao: e.target.value })} /></div>
            <div><label className="label" htmlFor="int-resp">Responsável</label>
              <select id="int-resp" className="input" value={f.responsavelId} onChange={(e) => setF({ ...f, responsavelId: e.target.value })}>
                <option value="">A definir</option>
                {profissionais.filter((p) => p.role === modelo.frente).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select></div>
          </div>
          <div><label className="label" htmlFor="int-prog">Critério de progressão</label><input id="int-prog" className="input" value={f.criterioProgressao} onChange={(e) => setF({ ...f, criterioProgressao: e.target.value })} /></div>
          <div className="space-y-2">
            <p className="label">Metas mensuráveis</p>
            {metas.map((m, i) => (
              <div key={i} className="grid items-end gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
                <div><label className="text-xs text-slate-500" htmlFor={`m${i}-ind`}>Indicador</label><input id={`m${i}-ind`} className="input" value={m.indicador} onChange={(e) => setMetas(metas.map((x, j) => (j === i ? { ...x, indicador: e.target.value } : x)))} /></div>
                <div><label className="text-xs text-slate-500" htmlFor={`m${i}-op`}>Operador</label>
                  <select id={`m${i}-op`} className="input" value={m.operador} onChange={(e) => setMetas(metas.map((x, j) => (j === i ? { ...x, operador: e.target.value as Operador } : x)))}>
                    {(Object.keys(ROTULO_OPERADOR) as Operador[]).map((o) => <option key={o} value={o}>{ROTULO_OPERADOR[o]}</option>)}
                  </select></div>
                <div><label className="text-xs text-slate-500" htmlFor={`m${i}-alvo`}>{m.operador === "ENTRE" ? "Mínimo" : "Valor-alvo"}</label>
                  <input id={`m${i}-alvo`} className={`input ${m.valorAlvo.trim() === "" ? "border-red-400" : ""}`} inputMode="decimal" placeholder="definir" value={m.valorAlvo} onChange={(e) => setMetas(metas.map((x, j) => (j === i ? { ...x, valorAlvo: e.target.value } : x)))} /></div>
                <div>{m.operador === "ENTRE" && <><label className="text-xs text-slate-500" htmlFor={`m${i}-max`}>Máximo</label><input id={`m${i}-max`} className="input" inputMode="decimal" value={m.valorAlvoMax} onChange={(e) => setMetas(metas.map((x, j) => (j === i ? { ...x, valorAlvoMax: e.target.value } : x)))} /></>}</div>
                <div><label className="text-xs text-slate-500" htmlFor={`m${i}-un`}>Unidade</label><input id={`m${i}-un`} className="input" value={m.unidade} onChange={(e) => setMetas(metas.map((x, j) => (j === i ? { ...x, unidade: e.target.value } : x)))} /></div>
              </div>
            ))}
          </div>
          {erro && <p className="text-sm text-red-700">{erro}</p>}
          <div className="flex justify-between">
            <button className="btn-secondary" onClick={() => setModelo(null)}>Outro modelo</button>
            <button className="btn-primary" disabled={pendente} onClick={salvar}>{pendente ? "Salvando…" : "Salvar intervenção"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
