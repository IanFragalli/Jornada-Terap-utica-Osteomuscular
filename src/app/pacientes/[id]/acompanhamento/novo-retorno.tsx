"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { registrarRetorno } from "./actions";

interface ExameOpcao { id: string; nome: string; momento: string; status: string }

const MEDIDAS = [
  { k: "preensaoKg", rotulo: "Preensão palmar (kg)" },
  { k: "sentarLevantar5xSeg", rotulo: "Sentar-levantar 5x (s)" },
  { k: "tugSeg", rotulo: "TUG (s)" },
  { k: "velocidadeMarchaMs", rotulo: "Velocidade de marcha (m/s)" },
  { k: "circPanturrilhaCm", rotulo: "Panturrilha (cm)" },
  { k: "pesoKg", rotulo: "Peso (kg)" },
] as const;
type ChaveMedida = (typeof MEDIDAS)[number]["k"];

const numero = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));

export function NovoRetorno({ patientId, hoje, proximoSugerido, exames, adesaoMinima }: { patientId: string; hoje: string; proximoSugerido: string; exames: ExameOpcao[]; adesaoMinima: number }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [pendente, start] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string[] | null>(null);
  const vazio = { data: hoje, adesao: "", quedas: "0", novaFratura: false, local: "", mecanismo: "FRAGILIDADE", evolucao: "", ajuste: "", proximo: proximoSugerido };
  const [f, setF] = useState(vazio);
  const [med, setMed] = useState<Record<ChaveMedida, string>>({ preensaoKg: "", sentarLevantar5xSeg: "", tugSeg: "", velocidadeMarchaMs: "", circPanturrilhaCm: "", pesoKg: "" });
  const [evento, setEvento] = useState<{ ativo: boolean; descricao: string; gravidade: "LEVE" | "MODERADO" | "GRAVE"; conduta: string }>({ ativo: false, descricao: "", gravidade: "LEVE", conduta: "" });
  const [vinc, setVinc] = useState<string[]>([]);
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  const adesaoNum = numero(f.adesao);

  function salvar() {
    setErro(null);
    setOk(null);
    start(async () => {
      const r = await registrarRetorno(patientId, {
        data: f.data,
        adesaoPercent: adesaoNum ?? undefined,
        quedasNoPeriodo: numero(f.quedas) ?? undefined,
        novaFratura: f.novaFratura,
        novaFraturaLocal: f.local,
        novaFraturaMecanismo: f.mecanismo,
        ...Object.fromEntries(MEDIDAS.map((m) => [m.k, numero(med[m.k])])),
        eventos: evento.ativo ? [{ descricao: evento.descricao, gravidade: evento.gravidade, conduta: evento.conduta }] : [],
        examesMomento: vinc,
        evolucaoClinica: f.evolucao,
        ajusteConduta: f.ajuste,
        proximoRetorno: f.proximo || undefined,
      });
      if (!r.ok) return setErro(r.erro);
      setOk(r.data.alertas);
      setF(vazio);
      setMed({ preensaoKg: "", sentarLevantar5xSeg: "", tugSeg: "", velocidadeMarchaMs: "", circPanturrilhaCm: "", pesoKg: "" });
      setEvento({ ativo: false, descricao: "", gravidade: "LEVE", conduta: "" });
      setVinc([]);
      setAberto(false);
      router.refresh();
    });
  }

  if (!aberto)
    return (
      <div className="space-y-2">
        {ok && (
          <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">
            Retorno registrado.{ok.length > 0 && <> Atenção: {ok.join("; ")}.</>}
          </div>
        )}
        <button className="btn-primary" onClick={() => setAberto(true)}>+ Registrar retorno</button>
      </div>
    );

  return (
    <section className="card space-y-4">
      <h2 className="h2">Novo retorno</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><label className="label" htmlFor="r-data">Data do retorno</label><input id="r-data" type="date" className="input" value={f.data} max={hoje} onChange={(e) => set("data", e.target.value)} /></div>
        <div>
          <label className="label" htmlFor="r-adesao">Adesão ao plano (%)</label>
          <input id="r-adesao" className="input" inputMode="numeric" value={f.adesao} onChange={(e) => set("adesao", e.target.value)} />
          {adesaoNum != null && adesaoNum < adesaoMinima && <p className="mt-1 text-xs text-amber-800">Abaixo da meta de {adesaoMinima}%</p>}
        </div>
        <div><label className="label" htmlFor="r-quedas">Quedas no período</label><input id="r-quedas" className="input" inputMode="numeric" value={f.quedas} onChange={(e) => set("quedas", e.target.value)} /></div>
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.novaFratura} onChange={(e) => set("novaFratura", e.target.checked)} /> Nova fratura no período</label>
        {f.novaFratura && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="r-local">Local da fratura</label><input id="r-local" className="input" value={f.local} onChange={(e) => set("local", e.target.value)} /></div>
            <div><label className="label" htmlFor="r-mec">Mecanismo</label>
              <select id="r-mec" className="input" value={f.mecanismo} onChange={(e) => set("mecanismo", e.target.value)}>
                <option value="FRAGILIDADE">Fragilidade (queda da própria altura ou menor)</option>
                <option value="TRAUMA_ALTA_ENERGIA">Trauma de alta energia</option>
              </select></div>
            <p className="text-xs text-slate-500 sm:col-span-2">A fratura entra no histórico do paciente e é considerada na próxima triagem.</p>
          </div>
        )}
      </div>

      <div>
        <p className="label">Medidas funcionais (opcional)</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {MEDIDAS.map((m) => (
            <div key={m.k}><label className="label text-xs" htmlFor={`r-${m.k}`}>{m.rotulo}</label><input id={`r-${m.k}`} className="input" inputMode="decimal" value={med[m.k]} onChange={(e) => setMed({ ...med, [m.k]: e.target.value })} /></div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={evento.ativo} onChange={(e) => setEvento({ ...evento, ativo: e.target.checked })} /> Evento adverso no período</label>
        {evento.ativo && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2"><label className="label" htmlFor="r-ev-desc">Descrição do evento</label><input id="r-ev-desc" className="input" value={evento.descricao} onChange={(e) => setEvento({ ...evento, descricao: e.target.value })} /></div>
            <div><label className="label" htmlFor="r-ev-grav">Gravidade</label>
              <select id="r-ev-grav" className="input" value={evento.gravidade} onChange={(e) => setEvento({ ...evento, gravidade: e.target.value as "LEVE" })}><option value="LEVE">Leve</option><option value="MODERADO">Moderado</option><option value="GRAVE">Grave</option></select></div>
            <div className="sm:col-span-3"><label className="label" htmlFor="r-ev-cond">Conduta do evento</label><input id="r-ev-cond" className="input" value={evento.conduta} onChange={(e) => setEvento({ ...evento, conduta: e.target.value })} /></div>
          </div>
        )}
      </div>

      {exames.length > 0 && (
        <div>
          <p className="label">Exames do momento</p>
          <div className="max-h-40 space-y-1 overflow-y-auto">
            {exames.map((e) => (
              <label key={e.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={vinc.includes(e.id)} onChange={(ev) => setVinc(ev.target.checked ? [...vinc, e.id] : vinc.filter((x) => x !== e.id))} />
                {e.nome} <span className="text-xs text-slate-500">({e.momento} · {e.status.toLowerCase()})</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <div><label className="label" htmlFor="r-evol">Evolução clínica</label><textarea id="r-evol" className="input min-h-16" value={f.evolucao} onChange={(e) => set("evolucao", e.target.value)} /></div>
      <div><label className="label" htmlFor="r-ajuste">Ajuste de conduta</label><textarea id="r-ajuste" className="input min-h-16" value={f.ajuste} onChange={(e) => set("ajuste", e.target.value)} /></div>
      <div className="max-w-xs">
        <label className="label" htmlFor="r-prox">Próximo retorno</label>
        <input id="r-prox" type="date" className="input" value={f.proximo} onChange={(e) => set("proximo", e.target.value)} />
        {proximoSugerido && <p className="mt-1 text-xs text-slate-500">Sugestão do sistema: próxima reavaliação médica da agenda.</p>}
      </div>

      {erro && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
      <div className="flex gap-2">
        <button className="btn-secondary" onClick={() => setAberto(false)}>Cancelar</button>
        <button className="btn-primary" disabled={pendente} onClick={salvar}>{pendente ? "Salvando…" : "Registrar retorno"}</button>
      </div>
    </section>
  );
}
