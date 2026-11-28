"use client";

import { useState, useTransition } from "react";
import { alterarStatusPrescricao, registrarAdministracao, registrarConsentimento, registrarEventoAdverso } from "./actions";
import { CHECKLIST_PRE_INFUSAO, ROTULO_CLASSE, ROTULO_VIA, type Bloqueio, type Classe, type Via } from "@/lib/clinical/seguranca";

export type PrescricaoView = {
  id: string;
  patientId: string;
  via: Via;
  classe: Classe;
  principioAtivo: string;
  dose: string;
  periodicidade: string;
  duracao: string;
  indicacao: string;
  status: "AGUARDANDO_CONSENTIMENTO" | "ATIVA" | "SUSPENSA" | "ENCERRADA";
  motivoStatus: string | null;
  prescritor: string;
  criadoEm: string;
  termoConsentimentoEm: string | null;
  justificativaTfge: string | null;
  detalhes: Record<string, string | number> | null;
  valores: { rotulo: string; valor: number; unidade: string; data: string }[];
  administracoes: { id: string; data: string; lote: string | null; localAplicacao: string | null; por: string }[];
  eventos: { id: string; data: string; descricao: string; gravidade: "LEVE" | "MODERADO" | "GRAVE"; conduta: string; por: string }[];
};

const ROTULO_STATUS = { AGUARDANDO_CONSENTIMENTO: "Aguardando termo", ATIVA: "Ativa", SUSPENSA: "Suspensa", ENCERRADA: "Encerrada" } as const;
const COR_STATUS = { AGUARDANDO_CONSENTIMENTO: "bg-amber-100 text-amber-800", ATIVA: "bg-emerald-100 text-emerald-800", SUSPENSA: "bg-slate-200 text-slate-700", ENCERRADA: "bg-slate-100 text-slate-500" } as const;
const COR_GRAV = { LEVE: "bg-slate-100 text-slate-700", MODERADO: "bg-amber-100 text-amber-800", GRAVE: "bg-red-100 text-red-800" } as const;
const dataBr = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" });
const hoje = () => new Date().toISOString().slice(0, 10);

const ROTULO_DETALHE: Record<string, string> = {
  aplicacao: "Aplicação", formula: "Fórmula", concentracao: "Concentração", posologia: "Posologia", farmacia: "Farmácia",
  tempoInfusaoMin: "Tempo de infusão (min)", diluicao: "Diluição", monitoramentoSinaisVitais: "Monitoramento",
};

const ROTULO_VALOR: Record<string, string> = { SUBCUTANEA: "Subcutânea", INTRAMUSCULAR: "Intramuscular" };

export function CartaoPrescricao({ p, podePrescrever, podeEvento }: { p: PrescricaoView; podePrescrever: boolean; podeEvento: boolean }) {
  const [painel, setPainel] = useState<"termo" | "aplicacao" | "evento" | "status" | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [bloqueios, setBloqueios] = useState<Bloqueio[]>([]);
  const [pendente, startTransition] = useTransition();

  const [dataTermo, setDataTermo] = useState(hoje());
  const [ap, setAp] = useState({ data: hoje(), lote: "", local: "", pa: "", fc: "", temperatura: "", spo2: "", obs: "" });
  const [check, setCheck] = useState<string[]>([]);
  const [ev, setEv] = useState({ data: hoje(), descricao: "", gravidade: "LEVE", conduta: "" });
  const [novoStatus, setNovoStatus] = useState<"SUSPENSA" | "ENCERRADA" | "ATIVA">("SUSPENSA");
  const [motivo, setMotivo] = useState("");

  function abrir(x: typeof painel) {
    setPainel(painel === x ? null : x);
    setErro(null);
    setBloqueios([]);
  }
  function rodar(fn: () => Promise<{ ok: boolean; erro?: string; bloqueios?: Bloqueio[] }>) {
    setErro(null);
    setBloqueios([]);
    startTransition(async () => {
      const r = await fn();
      if (!r.ok) {
        setErro(r.erro ?? "Erro");
        setBloqueios(r.bloqueios ?? []);
        return;
      }
      setPainel(null);
    });
  }

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg font-semibold">{p.principioAtivo} <span className="text-sm font-normal text-slate-500">· {p.dose} · {p.periodicidade}</span></p>
          <p className="text-sm text-slate-600">{ROTULO_VIA[p.via]} · {ROTULO_CLASSE[p.classe]} · {p.duracao}</p>
          <p className="text-xs text-slate-500">Prescrita por {p.prescritor} em {dataBr(p.criadoEm)}{p.termoConsentimentoEm ? ` · termo assinado em ${dataBr(p.termoConsentimentoEm)}` : ""}</p>
        </div>
        <span className={`badge ${COR_STATUS[p.status]}`}>{ROTULO_STATUS[p.status]}</span>
      </div>
      <p className="text-sm"><span className="font-medium">Indicação:</span> {p.indicacao}</p>
      {p.detalhes && Object.keys(p.detalhes).filter((k) => k !== "via").length > 0 && (
        <p className="text-sm text-slate-600">{Object.entries(p.detalhes).filter(([k]) => k !== "via").map(([k, v]) => `${ROTULO_DETALHE[k] ?? k}: ${ROTULO_VALOR[String(v)] ?? v}`).join(" · ")}</p>
      )}
      {p.valores.length > 0 && <p className="text-xs text-slate-500">Verificado ao prescrever: {p.valores.map((v) => `${v.rotulo} ${v.valor.toLocaleString("pt-BR")} ${v.unidade} (${dataBr(v.data)})`).join(" · ")}</p>}
      {p.justificativaTfge && <p className="text-xs text-amber-800">Indicação específica com TFGe &lt; 30: {p.justificativaTfge}</p>}
      {p.motivoStatus && p.status !== "ATIVA" && <p className="text-xs text-slate-500">Motivo: {p.motivoStatus}</p>}

      <div className="flex flex-wrap gap-2">
        {(p.via === "INJETAVEL" || p.via === "VENOSA") && <a className="btn-secondary px-3 py-1 text-xs" target="_blank" href={`/pacientes/${p.patientId}/prescricoes/${p.id}/pdf?doc=termo`}>Termo de consentimento (PDF)</a>}
        <a className="btn-secondary px-3 py-1 text-xs" target="_blank" href={`/pacientes/${p.patientId}/prescricoes/${p.id}/pdf?doc=orientacoes`}>Orientações ao paciente (PDF)</a>
        {podePrescrever && p.status === "AGUARDANDO_CONSENTIMENTO" && <button className="btn-primary px-3 py-1 text-xs" onClick={() => abrir("termo")}>Registrar termo assinado</button>}
        {podePrescrever && p.status === "ATIVA" && (p.via !== "ORAL_MANIPULADO") && <button className="btn-primary px-3 py-1 text-xs" onClick={() => abrir("aplicacao")}>{p.via === "VENOSA" ? "Registrar infusão" : "Registrar aplicação"}</button>}
        {podeEvento && p.status !== "ENCERRADA" && <button className="btn-secondary px-3 py-1 text-xs" onClick={() => abrir("evento")}>Evento adverso</button>}
        {podePrescrever && p.status !== "ENCERRADA" && <button className="btn-secondary px-3 py-1 text-xs" onClick={() => abrir("status")}>Suspender / encerrar</button>}
      </div>

      {painel === "termo" && (
        <div className="flex flex-wrap items-end gap-2 rounded-md bg-slate-50 p-3">
          <div><label className="label" htmlFor={`t-${p.id}`}>Data da assinatura</label><input id={`t-${p.id}`} className="input" type="date" value={dataTermo} onChange={(e) => setDataTermo(e.target.value)} /></div>
          <button className="btn-primary" disabled={pendente} onClick={() => rodar(() => registrarConsentimento(p.id, `${dataTermo}T12:00:00Z`))}>Confirmar termo assinado</button>
        </div>
      )}

      {painel === "aplicacao" && (
        <div className="space-y-3 rounded-md bg-slate-50 p-3">
          <p className="text-xs text-slate-500">As regras de segurança são verificadas de novo com os exames atuais antes de cada {p.via === "VENOSA" ? "infusão" : "aplicação"}.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="label" htmlFor={`a-data-${p.id}`}>Data</label><input id={`a-data-${p.id}`} className="input" type="date" value={ap.data} onChange={(e) => setAp({ ...ap, data: e.target.value })} /></div>
            <div><label className="label" htmlFor={`a-lote-${p.id}`}>Lote</label><input id={`a-lote-${p.id}`} className="input" value={ap.lote} onChange={(e) => setAp({ ...ap, lote: e.target.value })} /></div>
            {p.via === "INJETAVEL" && <div><label className="label" htmlFor={`a-local-${p.id}`}>Local de aplicação</label><input id={`a-local-${p.id}`} className="input" value={ap.local} onChange={(e) => setAp({ ...ap, local: e.target.value })} /></div>}
          </div>
          {p.via === "VENOSA" && (
            <>
              <div className="space-y-1">
                <p className="label">Checklist pré-infusão</p>
                {CHECKLIST_PRE_INFUSAO.map((c) => (
                  <label key={c.codigo} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={check.includes(c.codigo)} onChange={(e) => setCheck(e.target.checked ? [...check, c.codigo] : check.filter((x) => x !== c.codigo))} /> {c.texto}</label>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                {(["pa", "fc", "temperatura", "spo2"] as const).map((k) => (
                  <div key={k}><label className="label" htmlFor={`a-${k}-${p.id}`}>{{ pa: "PA", fc: "FC", temperatura: "Temperatura", spo2: "SpO₂" }[k]}</label><input id={`a-${k}-${p.id}`} className="input" value={ap[k]} onChange={(e) => setAp({ ...ap, [k]: e.target.value })} /></div>
                ))}
              </div>
            </>
          )}
          <div><label className="label" htmlFor={`a-obs-${p.id}`}>Observações</label><input id={`a-obs-${p.id}`} className="input" value={ap.obs} onChange={(e) => setAp({ ...ap, obs: e.target.value })} /></div>
          <button className="btn-primary" disabled={pendente} onClick={() => rodar(() => registrarAdministracao(p.id, {
            data: `${ap.data}T12:00:00Z`, lote: ap.lote, localAplicacao: ap.local, checklist: check,
            sinaisVitais: p.via === "VENOSA" ? { pa: ap.pa, fc: ap.fc, temperatura: ap.temperatura, spo2: ap.spo2 } : undefined, observacoes: ap.obs,
          }))}>Registrar</button>
        </div>
      )}

      {painel === "evento" && (
        <div className="space-y-3 rounded-md bg-slate-50 p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="label" htmlFor={`e-data-${p.id}`}>Data</label><input id={`e-data-${p.id}`} className="input" type="date" value={ev.data} onChange={(e) => setEv({ ...ev, data: e.target.value })} /></div>
            <div><label className="label" htmlFor={`e-grav-${p.id}`}>Gravidade</label>
              <select id={`e-grav-${p.id}`} className="input" value={ev.gravidade} onChange={(e) => setEv({ ...ev, gravidade: e.target.value })}><option value="LEVE">Leve</option><option value="MODERADO">Moderado</option><option value="GRAVE">Grave</option></select></div>
          </div>
          <div><label className="label" htmlFor={`e-desc-${p.id}`}>Descrição do evento</label><input id={`e-desc-${p.id}`} className="input" value={ev.descricao} onChange={(e) => setEv({ ...ev, descricao: e.target.value })} /></div>
          <div><label className="label" htmlFor={`e-cond-${p.id}`}>Conduta</label><input id={`e-cond-${p.id}`} className="input" value={ev.conduta} onChange={(e) => setEv({ ...ev, conduta: e.target.value })} /></div>
          <button className="btn-primary" disabled={pendente} onClick={() => rodar(() => registrarEventoAdverso(p.id, { ...ev, data: `${ev.data}T12:00:00Z` }))}>Registrar evento</button>
        </div>
      )}

      {painel === "status" && (
        <div className="flex flex-wrap items-end gap-2 rounded-md bg-slate-50 p-3">
          <div><label className="label" htmlFor={`s-${p.id}`}>Ação</label>
            <select id={`s-${p.id}`} className="input" value={novoStatus} onChange={(e) => setNovoStatus(e.target.value as typeof novoStatus)}>
              {p.status !== "SUSPENSA" && <option value="SUSPENSA">Suspender</option>}
              {p.status === "SUSPENSA" && <option value="ATIVA">Reativar</option>}
              <option value="ENCERRADA">Encerrar</option>
            </select></div>
          <div className="min-w-64 flex-1"><label className="label" htmlFor={`sm-${p.id}`}>Motivo</label><input id={`sm-${p.id}`} className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></div>
          <button className="btn-primary" disabled={pendente} onClick={() => rodar(() => alterarStatusPrescricao(p.id, novoStatus, motivo))}>Confirmar</button>
        </div>
      )}

      {erro && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          <p>{erro}</p>
          {bloqueios.length > 0 && <ul className="mt-1 list-inside list-disc">{bloqueios.map((b) => <li key={b.mensagem}>{b.mensagem}</li>)}</ul>}
        </div>
      )}

      {p.administracoes.length > 0 && (
        <div>
          <p className="text-sm font-medium">{p.via === "VENOSA" ? "Infusões" : "Aplicações"}</p>
          <ul className="text-sm text-slate-600">{p.administracoes.map((a) => <li key={a.id}>{dataBr(a.data)}{a.lote ? ` · lote ${a.lote}` : ""}{a.localAplicacao ? ` · ${a.localAplicacao}` : ""} · {a.por}</li>)}</ul>
        </div>
      )}
      {p.eventos.length > 0 && (
        <div>
          <p className="text-sm font-medium">Eventos adversos</p>
          <ul className="space-y-1 text-sm">{p.eventos.map((e) => <li key={e.id}><span className={`badge mr-2 ${COR_GRAV[e.gravidade]}`}>{e.gravidade.toLowerCase()}</span>{dataBr(e.data)} · {e.descricao} · Conduta: {e.conduta} <span className="text-xs text-slate-500">({e.por})</span></li>)}</ul>
        </div>
      )}
    </div>
  );
}
