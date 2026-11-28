"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { criarPrescricao, previaSeguranca, type PreviaSeguranca } from "../actions";
import { ROTULO_CLASSE, ROTULO_VIA, type Bloqueio, type Classe, type Via } from "@/lib/clinical/seguranca";

type ExameOpcao = { id: string; nome: string; momento: string; status: string };

export function PrescricaoForm({ patientId, exames }: { patientId: string; exames: ExameOpcao[] }) {
  const router = useRouter();
  const [via, setVia] = useState<Via>("INJETAVEL");
  const [classe, setClasse] = useState<Classe>("ANTIRREABSORTIVA");
  const [f, setF] = useState({ principioAtivo: "", dose: "", periodicidade: "", duracao: "", indicacao: "", riscos: "", orientacoes: "", justificativaTfge: "" });
  const [det, setDet] = useState({ aplicacao: "SUBCUTANEA", formula: "", concentracao: "", posologia: "", farmacia: "", tempoInfusaoMin: "", diluicao: "", monitoramento: "" });
  const [contra, setContra] = useState<string[]>([]);
  const [vinculos, setVinculos] = useState<string[]>([]);
  const [ciente, setCiente] = useState(false);
  const [previa, setPrevia] = useState<PreviaSeguranca | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [bloqueios, setBloqueios] = useState<Bloqueio[]>([]);
  const [pendente, startTransition] = useTransition();
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    const t = setTimeout(() => {
      previaSeguranca(patientId, via, classe, f.principioAtivo, f.justificativaTfge).then(setPrevia);
    }, 300);
    return () => clearTimeout(t);
  }, [patientId, via, classe, f.principioAtivo, f.justificativaTfge]);

  const tfgeBloqueio = previa?.bloqueios.find((b) => b.codigo === "TFGE_BAIXA");
  const temTfgeBaixa = !!tfgeBloqueio || !!previa?.alertas.some((a) => a.startsWith("TFGe"));
  const bloqueado = !!previa?.bloqueios.length;

  function detalhes() {
    if (via === "INJETAVEL") return { via, aplicacao: det.aplicacao };
    if (via === "ORAL_MANIPULADO") return { via, formula: det.formula, concentracao: det.concentracao, posologia: det.posologia, farmacia: det.farmacia };
    if (via === "VENOSA") return { via, tempoInfusaoMin: det.tempoInfusaoMin ? Number(det.tempoInfusaoMin) : undefined, diluicao: det.diluicao, monitoramentoSinaisVitais: det.monitoramento };
    return { via };
  }

  function salvar() {
    setErro(null);
    setBloqueios([]);
    startTransition(async () => {
      const r = await criarPrescricao(patientId, {
        classe,
        principioAtivo: f.principioAtivo,
        dose: f.dose,
        periodicidade: f.periodicidade,
        duracao: f.duracao,
        indicacao: f.indicacao,
        detalhes: detalhes(),
        contraindicacoesVerificadas: contra,
        examesControleVinculados: vinculos,
        justificativaTfge: f.justificativaTfge,
        riscosInformados: f.riscos,
        orientacoesPaciente: f.orientacoes,
        alertasCiente: ciente,
      });
      if (!r.ok) {
        setErro(r.erro);
        setBloqueios(r.bloqueios ?? []);
        return;
      }
      router.push(`/pacientes/${patientId}/prescricoes`);
      router.refresh();
    });
  }

  const campo = (k: keyof typeof f, label: string, ph = "") => (
    <div><label className="label" htmlFor={`p-${k}`}>{label}</label><input id={`p-${k}`} className="input" placeholder={ph} value={f[k]} onChange={(e) => set(k, e.target.value)} /></div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <section className="card space-y-4">
          <h2 className="h2">Terapia</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="p-via">Via</label>
              <select id="p-via" className="input" value={via} onChange={(e) => { setVia(e.target.value as Via); setContra([]); }}>
                {(Object.keys(ROTULO_VIA) as Via[]).map((v) => <option key={v} value={v}>{ROTULO_VIA[v]}</option>)}
              </select></div>
            <div><label className="label" htmlFor="p-classe">Classe</label>
              <select id="p-classe" className="input" value={classe} onChange={(e) => setClasse(e.target.value as Classe)}>
                {(Object.keys(ROTULO_CLASSE) as Classe[]).map((c) => <option key={c} value={c}>{ROTULO_CLASSE[c]}</option>)}
              </select></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {campo("principioAtivo", "Princípio ativo")}
            {campo("dose", "Dose")}
            {campo("periodicidade", "Periodicidade / intervalo")}
            {campo("duracao", "Duração")}
          </div>
          <div><label className="label" htmlFor="p-indicacao">Indicação</label><textarea id="p-indicacao" className="input min-h-16" value={f.indicacao} onChange={(e) => set("indicacao", e.target.value)} /></div>

          {via === "INJETAVEL" && (
            <div><label className="label" htmlFor="p-aplic">Aplicação</label>
              <select id="p-aplic" className="input" value={det.aplicacao} onChange={(e) => setDet({ ...det, aplicacao: e.target.value })}><option value="SUBCUTANEA">Subcutânea</option><option value="INTRAMUSCULAR">Intramuscular</option></select>
              <p className="mt-1 text-xs text-slate-500">Lote e local de aplicação são registrados a cada aplicação.</p></div>
          )}
          {via === "ORAL_MANIPULADO" && (
            <div className="grid gap-4 sm:grid-cols-2">
              {(["formula", "concentracao", "posologia", "farmacia"] as const).map((k) => (
                <div key={k}><label className="label" htmlFor={`d-${k}`}>{{ formula: "Fórmula", concentracao: "Concentração", posologia: "Posologia", farmacia: "Farmácia responsável" }[k]}</label>
                  <input id={`d-${k}`} className="input" value={det[k]} onChange={(e) => setDet({ ...det, [k]: e.target.value })} /></div>
              ))}
            </div>
          )}
          {via === "VENOSA" && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div><label className="label" htmlFor="d-tempo">Tempo de infusão (min)</label><input id="d-tempo" className="input" inputMode="numeric" value={det.tempoInfusaoMin} onChange={(e) => setDet({ ...det, tempoInfusaoMin: e.target.value })} /></div>
              <div><label className="label" htmlFor="d-dil">Diluição</label><input id="d-dil" className="input" value={det.diluicao} onChange={(e) => setDet({ ...det, diluicao: e.target.value })} /></div>
              <div><label className="label" htmlFor="d-mon">Monitoramento de sinais vitais</label><input id="d-mon" className="input" value={det.monitoramento} onChange={(e) => setDet({ ...det, monitoramento: e.target.value })} /></div>
            </div>
          )}
        </section>

        <section className="card space-y-2">
          <h2 className="h2">Contraindicações verificadas</h2>
          {previa?.contraindicacoes.map((c) => (
            <label key={c.codigo} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={contra.includes(c.codigo)} onChange={(e) => setContra(e.target.checked ? [...contra, c.codigo] : contra.filter((x) => x !== c.codigo))} /> {c.texto}
            </label>
          ))}
        </section>

        <section className="card space-y-2">
          <h2 className="h2">Exames de controle vinculados</h2>
          <p className="text-xs text-slate-500">Os resultados usados na verificação de segurança são vinculados automaticamente.</p>
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {exames.map((e) => (
              <label key={e.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={vinculos.includes(e.id)} onChange={(ev) => setVinculos(ev.target.checked ? [...vinculos, e.id] : vinculos.filter((x) => x !== e.id))} />
                {e.nome} <span className="text-xs text-slate-500">({e.momento} · {e.status.toLowerCase()})</span>
              </label>
            ))}
          </div>
        </section>

        {previa?.exigeConsentimento && (
          <section className="card space-y-2">
            <h2 className="h2">Termo de consentimento</h2>
            <p className="text-xs text-slate-500">Obrigatório antes de terapia injetável ou venosa. A prescrição fica aguardando o termo assinado; a primeira aplicação só é liberada depois do registro.</p>
            <label className="label" htmlFor="p-riscos">Riscos e possíveis eventos adversos informados ao paciente</label>
            <textarea id="p-riscos" className="input min-h-20" value={f.riscos} onChange={(e) => set("riscos", e.target.value)} />
          </section>
        )}
        <section className="card space-y-2">
          <label className="label" htmlFor="p-orient">Orientações ao paciente (vão no PDF)</label>
          <textarea id="p-orient" className="input min-h-20" value={f.orientacoes} onChange={(e) => set("orientacoes", e.target.value)} />
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:h-fit">
        <div className="card space-y-3">
          <h3 className="font-semibold">Verificação de segurança</h3>
          {!previa ? <p className="muted">Verificando…</p> : (
            <>
              {previa.valores.length > 0 && (
                <ul className="text-sm">{previa.valores.map((v) => <li key={v.rotulo}>{v.rotulo}: <strong>{v.valor.toLocaleString("pt-BR")}</strong> {v.unidade} <span className="text-xs text-slate-500">({new Date(v.data).toLocaleDateString("pt-BR", { timeZone: "UTC" })})</span></li>)}</ul>
              )}
              {previa.bloqueios.length === 0 ? <p className="rounded-md bg-emerald-50 p-2 text-sm text-emerald-800">Nenhum bloqueio pelas regras de segurança.</p> : (
                <div className="rounded-md bg-red-50 p-3 text-sm text-red-800">
                  <p className="mb-1 font-semibold">Prescrição bloqueada</p>
                  <ul className="list-inside list-disc space-y-1">{previa.bloqueios.map((b) => <li key={b.mensagem}>{b.mensagem}</li>)}</ul>
                </div>
              )}
              {temTfgeBaixa && (
                <div><label className="label" htmlFor="p-tfge">Indicação específica (TFGe &lt; 30)</label>
                  <textarea id="p-tfge" className="input min-h-16 text-sm" value={f.justificativaTfge} onChange={(e) => set("justificativaTfge", e.target.value)} /></div>
              )}
              {previa.alertas.length > 0 && (
                <div className="space-y-2 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                  <p className="font-semibold">Alertas clínicos</p>
                  <ul className="list-inside list-disc space-y-1">{previa.alertas.map((a) => <li key={a}>{a}</li>)}</ul>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.target.checked)} /> Li os alertas</label>
                </div>
              )}
            </>
          )}
        </div>
        {erro && (
          <div className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            <p>{erro}</p>
            {bloqueios.length > 0 && <ul className="mt-1 list-inside list-disc">{bloqueios.map((b) => <li key={b.mensagem}>{b.mensagem}</li>)}</ul>}
          </div>
        )}
        <button className="btn-primary w-full" disabled={pendente || bloqueado} onClick={salvar}>{pendente ? "Salvando…" : bloqueado ? "Bloqueada pelas regras de segurança" : "Registrar prescrição"}</button>
        <p className="text-xs text-slate-500">O sistema organiza e registra. A decisão terapêutica é do médico.</p>
      </aside>
    </div>
  );
}
