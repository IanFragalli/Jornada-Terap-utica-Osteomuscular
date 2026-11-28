"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { criarPlano } from "../actions";
import { PROTOCOLOS, distribuirFases, dataFimPlano } from "@/lib/clinical/abordagens";
import { momentosParaDuracao, ROTULO_MOMENTO } from "@/lib/clinical/jornada-exames";
import { ROTULO_ABORDAGEM, type Abordagem } from "@/lib/triage/engine";
import { SugestaoTag } from "@/components/badges";

const linhas = (v: string) => v.split("\n").map((s) => s.trim()).filter(Boolean);

export function PlanoForm({ patientId, abordagemTriagem, hoje }: { patientId: string; abordagemTriagem: Abordagem; hoje: string }) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  const [abordagem, setAbordagem] = useState<Abordagem>(abordagemTriagem);
  const [duracao, setDuracao] = useState(PROTOCOLOS[abordagemTriagem].duracaoMax);
  const [inicio, setInicio] = useState(hoje);
  const [justificativa, setJustificativa] = useState("");
  const [acoesEditadas, setAcoesEditadas] = useState<Record<number, string>>({});
  const [criterios, setCriterios] = useState<string | null>(null);

  const p = PROTOCOLOS[abordagem];
  const fases = useMemo(() => distribuirFases(abordagem, duracao), [abordagem, duracao]);
  const textoCriterios = criterios ?? p.criteriosEvolucao.join("\n");
  const momentos = momentosParaDuracao(duracao).filter((m) => m !== "BASELINE");
  const fim = inicio ? dataFimPlano(new Date(`${inicio}T12:00:00`), duracao) : null;

  function trocarAbordagem(a: Abordagem) {
    setAbordagem(a);
    setDuracao(PROTOCOLOS[a].duracaoMax);
    setAcoesEditadas({});
    setCriterios(null);
  }

  function salvar() {
    setErro(null);
    startTransition(async () => {
      const res = await criarPlano(patientId, {
        abordagem,
        dataInicio: `${inicio}T12:00:00`,
        duracaoMeses: duracao,
        acoesPorFase: fases.map((f, i) => (acoesEditadas[i] !== undefined ? linhas(acoesEditadas[i]) : f.acoes)),
        criterios: linhas(textoCriterios),
        justificativaAbordagem: justificativa,
      });
      if (!res.ok) return setErro(res.erro);
      router.push(`/pacientes/${patientId}/plano`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <section className="card space-y-4">
        <div className="flex items-center gap-3"><h2 className="h2">Abordagem e duração</h2><SugestaoTag /></div>
        <div className="space-y-1">
          {(["A", "B", "C"] as Abordagem[]).map((a) => (
            <label key={a} className="flex items-start gap-2 text-sm">
              <input type="radio" name="abordagem" className="mt-1" checked={abordagem === a} onChange={() => trocarAbordagem(a)} />
              <span>
                <span className="font-medium">{ROTULO_ABORDAGEM[a]}</span>
                {a === abordagemTriagem && <span className="ml-1 text-sky-700">(definida na triagem)</span>}
                <span className="block text-xs text-slate-500">{PROTOCOLOS[a].indicacao}</span>
              </span>
            </label>
          ))}
        </div>
        {abordagem !== abordagemTriagem && (
          <div>
            <label className="label" htmlFor="just-abordagem">Justificativa (a triagem definiu a Abordagem {abordagemTriagem})</label>
            <textarea id="just-abordagem" className="input min-h-16" value={justificativa} onChange={(e) => setJustificativa(e.target.value)} />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="inicio">Data de início</label>
            <input id="inicio" className="input" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="duracao">Duração ({p.duracaoMin} a {p.duracaoMax} meses)</label>
            <select id="duracao" className="input" value={duracao} onChange={(e) => { setDuracao(Number(e.target.value)); setAcoesEditadas({}); }}>
              {Array.from({ length: p.duracaoMax - p.duracaoMin + 1 }, (_, i) => p.duracaoMin + i).map((m) => <option key={m} value={m}>{m} meses</option>)}
            </select>
          </div>
          <div className="pt-6 text-sm">Término previsto: <strong>{fim?.toLocaleDateString("pt-BR") ?? "—"}</strong></div>
        </div>
        {duracao < p.duracaoMax && <p className="text-xs text-slate-500">Duração menor que a máxima: todas as fases são mantidas e as mais longas são encurtadas.</p>}
      </section>

      <section className="card space-y-4">
        <h2 className="h2">Fases e objetivos</h2>
        <p className="text-xs text-slate-500">Ações do protocolo da especificação. Edite livremente (uma por linha).</p>
        {fases.map((f, i) => (
          <div key={`${abordagem}-${duracao}-${i}`}>
            <p className="text-sm font-semibold">Fase {f.numero} · {f.nome} <span className="font-normal text-slate-500">({f.mesInicio === f.mesFim ? `mês ${f.mesInicio}` : `meses ${f.mesInicio}–${f.mesFim}`})</span></p>
            <textarea aria-label={`Ações da fase ${f.numero}`} className="input mt-1 min-h-24 text-sm" value={acoesEditadas[i] ?? f.acoes.join("\n")} onChange={(e) => setAcoesEditadas({ ...acoesEditadas, [i]: e.target.value })} />
          </div>
        ))}
      </section>

      <section className="card space-y-2">
        <h2 className="h2">Critérios de evolução</h2>
        <textarea aria-label="Critérios de evolução" className="input min-h-28 text-sm" value={textoCriterios} onChange={(e) => setCriterios(e.target.value)} />
      </section>

      <section className="card space-y-1 text-sm">
        <h2 className="h2">Exames de controle</h2>
        <p>Serão solicitados automaticamente os exames de {momentos.map((m) => ROTULO_MOMENTO[m]).join(", ")}, com data prevista a partir do início do plano. Momentos já solicitados são vinculados ao plano, sem duplicar.</p>
      </section>

      {erro && <p className="text-sm text-red-700">{erro}</p>}
      <div className="flex justify-end"><button className="btn-primary" disabled={pendente} onClick={salvar}>{pendente ? "Criando…" : "Criar plano terapêutico"}</button></div>
    </div>
  );
}
