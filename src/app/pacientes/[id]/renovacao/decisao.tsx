"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PlanoForm } from "../plano/novo/plano-form";
import { darAlta, iniciarPreventivo } from "./actions";
import type { Abordagem, RiskLevel } from "@/lib/triage/engine";

type Escolha = "RENOVAR" | "PREVENTIVO" | "ALTA";

export function Decisao(props: {
  patientId: string;
  planoId: string;
  decisaoSugerida: "RENOVAR" | "PREVENTIVO";
  abordagemSugerida: Abordagem;
  motivoRenovacao: string;
  inicioNovo: string;
  hoje: string;
  risco: RiskLevel | null;
  preventivo: { intervaloConsultaMeses: number; intervaloDxaMeses: number; justificativa: string[]; orientacoes: string };
  prescricoesEmCurso: string[];
}) {
  const router = useRouter();
  const [escolha, setEscolha] = useState<Escolha>(props.decisaoSugerida);
  const [pendente, start] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [prev, setPrev] = useState({ consulta: String(props.preventivo.intervaloConsultaMeses), dxa: String(props.preventivo.intervaloDxaMeses), inicio: props.inicioNovo, orientacoes: props.preventivo.orientacoes, motivo: "" });
  const [motivoAlta, setMotivoAlta] = useState("");
  const baixo = props.risco === "BAIXO";
  const opcoesDxa = baixo ? [24, 30, 36] : [12, 18, 24];

  const opcoes: { v: Escolha; titulo: string; texto: string }[] = [
    { v: "RENOVAR", titulo: "Renovar: novo ciclo terapêutico", texto: "Cria novo plano vinculado ao atual, com nova abordagem e duração. O histórico é mantido." },
    { v: "PREVENTIVO", titulo: "Plano preventivo contínuo", texto: "Encerra o ciclo e agenda consultas, DXA, laboratório e reavaliação funcional conforme o risco." },
    { v: "ALTA", titulo: "Alta", texto: "Encerra o ciclo sem plano preventivo. Exige motivo." },
  ];

  function salvarPreventivo() {
    setErro(null);
    start(async () => {
      const r = await iniciarPreventivo(props.patientId, {
        intervaloConsultaMeses: Number(prev.consulta),
        intervaloDxaMeses: Number(prev.dxa),
        dataInicio: `${prev.inicio}T12:00:00Z`,
        orientacoes: prev.orientacoes,
        motivo: prev.motivo,
      });
      if (!r.ok) return setErro(r.erro);
      router.refresh();
    });
  }

  function salvarAlta() {
    setErro(null);
    start(async () => {
      const r = await darAlta(props.patientId, { motivo: motivoAlta });
      if (!r.ok) return setErro(r.erro);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <section className="card space-y-2">
        <h2 className="h2">Decisão de manutenção</h2>
        <div role="radiogroup" aria-label="Decisão de manutenção" className="grid gap-2 md:grid-cols-3">
          {opcoes.map((o) => (
            <label key={o.v} className={`cursor-pointer rounded-lg border p-3 text-sm ${escolha === o.v ? "border-teal-600 bg-teal-50" : "border-slate-200"}`}>
              <span className="flex items-center gap-2 font-medium">
                <input type="radio" name="decisao" checked={escolha === o.v} onChange={() => { setEscolha(o.v); setErro(null); }} />
                {o.titulo}
              </span>
              <span className="mt-1 block text-xs text-slate-600">{o.texto}</span>
              {o.v === props.decisaoSugerida && <span className="mt-1 inline-block rounded-full bg-sky-50 px-2 py-0.5 text-xs text-sky-800">Sugestão do sistema</span>}
            </label>
          ))}
        </div>
      </section>

      {escolha === "RENOVAR" && (
        <PlanoForm
          key="renovar"
          patientId={props.patientId}
          abordagemTriagem={props.abordagemSugerida}
          hoje={props.hoje}
          renovacao={{ planoId: props.planoId, motivoSugerido: props.motivoRenovacao, inicioPadrao: props.inicioNovo }}
        />
      )}

      {escolha === "PREVENTIVO" && (
        <section className="card space-y-4">
          <h2 className="h2">Plano preventivo contínuo</h2>
          <ul className="list-inside list-disc text-xs text-slate-600">{props.preventivo.justificativa.map((j) => <li key={j}>{j}</li>)}</ul>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><label className="label" htmlFor="pv-inicio">Início</label><input id="pv-inicio" type="date" className="input" value={prev.inicio} onChange={(e) => setPrev({ ...prev, inicio: e.target.value })} /></div>
            <div><label className="label" htmlFor="pv-consulta">Consultas</label>
              <select id="pv-consulta" className="input" value={prev.consulta} onChange={(e) => setPrev({ ...prev, consulta: e.target.value })}><option value="6">Semestrais</option><option value="12">Anuais</option></select></div>
            <div><label className="label" htmlFor="pv-dxa">DXA a cada</label>
              <select id="pv-dxa" className="input" value={prev.dxa} onChange={(e) => setPrev({ ...prev, dxa: e.target.value })}>{opcoesDxa.map((m) => <option key={m} value={m}>{m} meses</option>)}</select></div>
          </div>
          <p className="text-xs text-slate-500">Laboratório de controle e reavaliação funcional anuais. São agendados os próximos 24 meses e os exames entram na tela de exames como &quot;Plano preventivo&quot;.</p>
          <div><label className="label" htmlFor="pv-orient">Orientações</label><textarea id="pv-orient" className="input min-h-20 text-sm" value={prev.orientacoes} onChange={(e) => setPrev({ ...prev, orientacoes: e.target.value })} /></div>
          <div><label className="label" htmlFor="pv-motivo">Motivo da decisão</label><textarea id="pv-motivo" className="input min-h-16 text-sm" value={prev.motivo} onChange={(e) => setPrev({ ...prev, motivo: e.target.value })} /></div>
          {props.prescricoesEmCurso.length > 0 && <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900"><span aria-hidden>⚠ </span>Prescrições em curso: {props.prescricoesEmCurso.join(", ")}. Elas continuam registradas no ciclo encerrado; revise antes de migrar para o preventivo.</p>}
          {erro && <p className="text-sm text-red-700">{erro}</p>}
          <div className="flex justify-end"><button className="btn-primary" disabled={pendente} onClick={salvarPreventivo}>{pendente ? "Salvando…" : "Encerrar ciclo e iniciar plano preventivo"}</button></div>
        </section>
      )}

      {escolha === "ALTA" && (
        <section className="card space-y-3">
          <h2 className="h2">Alta</h2>
          <div><label className="label" htmlFor="alta-motivo">Motivo da alta</label><textarea id="alta-motivo" className="input min-h-16 text-sm" value={motivoAlta} onChange={(e) => setMotivoAlta(e.target.value)} /></div>
          {erro && <p className="text-sm text-red-700">{erro}</p>}
          <div className="flex justify-end"><button className="btn-primary" disabled={pendente} onClick={salvarAlta}>{pendente ? "Salvando…" : "Confirmar alta"}</button></div>
        </section>
      )}
    </div>
  );
}

/** Alta a partir do plano preventivo (sem ciclo ativo). */
export function AltaPreventivo({ patientId }: { patientId: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, start] = useTransition();
  if (!aberto) return <button className="btn-secondary" onClick={() => setAberto(true)}>Dar alta</button>;
  return (
    <section className="card space-y-3">
      <h2 className="h2">Alta</h2>
      <div><label className="label" htmlFor="alta-motivo">Motivo da alta</label><textarea id="alta-motivo" className="input min-h-16 text-sm" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></div>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      <div className="flex justify-end gap-2">
        <button className="btn-secondary" onClick={() => setAberto(false)}>Cancelar</button>
        <button className="btn-primary" disabled={pendente} onClick={() => start(async () => { setErro(null); const r = await darAlta(patientId, { motivo }); if (!r.ok) return setErro(r.erro); setAberto(false); router.refresh(); })}>{pendente ? "Salvando…" : "Confirmar alta"}</button>
      </div>
    </section>
  );
}
