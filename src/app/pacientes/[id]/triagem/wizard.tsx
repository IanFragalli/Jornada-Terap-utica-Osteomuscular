"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { registrarTriagem } from "../../actions";
import { avaliarTriagem, ABORDAGENS_POR_RISCO, ROTULO_ABORDAGEM, ROTULO_RISCO, type Abordagem, type RiskLevel } from "@/lib/triage/engine";
import { DOENCAS_OSSEAS, SARC_F_ITENS, type PacienteTriagem, type TriagemInput } from "@/lib/triage/schema";
import { sugerirExamesBaseline } from "@/lib/clinical/exames";
import { RiscoBadge, SugestaoTag } from "@/components/badges";

export type PacienteWizard = Omit<PacienteTriagem, "dataNascimento" | "fraturas"> & {
  id: string;
  nome: string;
  dataNascimento: string;
  quedasUltimos12m: number;
  fraturas: { local: string; data: string; mecanismo: PacienteTriagem["fraturas"][number]["mecanismo"] }[];
};

const ETAPAS = ["Anamnese dirigida", "Questionário funcional", "Avaliação física", "Classificação de risco", "Abordagem e exames"];
const NUM_FUNCIONAL = ["fraxMaiorSemDmo", "fraxQuadrilSemDmo", "fraxMaiorComDmo", "fraxQuadrilComDmo", "fraxLimiarMaior", "fraxLimiarQuadril", "tScoreMinimo"] as const;
const NUM_FISICO = ["preensaoKg", "sentarLevantar5xSeg", "tugSeg", "velocidadeMarchaMs", "circPanturrilhaCm", "apoioUnipodalSeg"] as const;
type CampoFuncional = (typeof NUM_FUNCIONAL)[number];
type CampoFisico = (typeof NUM_FISICO)[number];

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

function CampoNum({ valor, onChange, label, dica }: { valor: string; onChange: (v: string) => void; label: string; dica?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input className="input" inputMode="decimal" value={valor} onChange={(e) => onChange(e.target.value)} />
      {dica && <p className="mt-1 text-xs text-slate-500">{dica}</p>}
    </div>
  );
}

export function TriagemWizard({ paciente }: { paciente: PacienteWizard }) {
  const router = useRouter();
  const [etapa, setEtapa] = useState(0);
  const [pendente, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  const [anamnese, setAnamnese] = useState<TriagemInput["anamnese"]>({
    doencasOsseas: [], perdaPesoInvoluntaria: false, fraquezaPercebida: false, dificuldadeEscadas: false, quedasRecorrentes: false,
  });
  const [sarcF, setSarcF] = useState<TriagemInput["funcional"]["sarcF"]>({ forca: 0, ajudaCaminhar: 0, levantarCadeira: 0, subirEscadas: 0, quedas: 0 });
  const [funcional, setFuncional] = useState<Record<CampoFuncional, string>>(Object.fromEntries(NUM_FUNCIONAL.map((k) => [k, ""])) as Record<CampoFuncional, string>);
  const [quedas, setQuedas] = useState(String(paciente.quedasUltimos12m));
  const [fisico, setFisico] = useState<Record<CampoFisico, string>>(Object.fromEntries(NUM_FISICO.map((k) => [k, ""])) as Record<CampoFisico, string>);

  const triagem: TriagemInput = useMemo(
    () => ({
      dataAvaliacao: new Date(),
      anamnese,
      funcional: { sarcF, quedasUltimos12m: num(quedas) ?? 0, ...(Object.fromEntries(NUM_FUNCIONAL.map((k) => [k, num(funcional[k])])) as Record<CampoFuncional, number | null>) },
      fisico: Object.fromEntries(NUM_FISICO.map((k) => [k, num(fisico[k])])) as TriagemInput["fisico"],
    }),
    [anamnese, sarcF, funcional, quedas, fisico],
  );

  const pacienteTriagem: PacienteTriagem = useMemo(
    () => ({ ...paciente, dataNascimento: new Date(paciente.dataNascimento), fraturas: paciente.fraturas.map((f) => ({ ...f, data: new Date(f.data) })) }),
    [paciente],
  );
  const resultado = useMemo(() => avaliarTriagem(pacienteTriagem, triagem), [pacienteTriagem, triagem]);
  const examesSugeridos = useMemo(
    () => sugerirExamesBaseline({ sexo: paciente.sexo, imc: resultado.imc, doencasOsseas: anamnese.doencasOsseas, resultado }),
    [paciente.sexo, resultado, anamnese.doencasOsseas],
  );

  // Decisão do profissional (etapas 4 e 5)
  const [risco, setRisco] = useState<RiskLevel | null>(null);
  const [abordagem, setAbordagem] = useState<Abordagem | null>(null);
  const [justificativa, setJustificativa] = useState("");
  const [examesSel, setExamesSel] = useState<Record<string, { sel: boolean; just: string }> | null>(null);

  const riscoFinal = risco ?? resultado.risco.nivel;
  const abordagemFinal = abordagem ?? resultado.abordagem.sugerida;
  const exames = examesSel ?? Object.fromEntries(examesSugeridos.map((e) => [e.codigo, { sel: e.preSelecionado, just: e.justificativaPadrao }]));
  const diverge = riscoFinal !== resultado.risco.nivel || abordagemFinal !== resultado.abordagem.sugerida;
  const foraDoMapa = !ABORDAGENS_POR_RISCO[riscoFinal].includes(abordagemFinal);

  function salvar() {
    setErro(null);
    startTransition(async () => {
      const res = await registrarTriagem(paciente.id, triagem, {
        classificacaoRisco: riscoFinal,
        abordagemDefinida: abordagemFinal,
        justificativaDecisao: justificativa,
        exames: examesSugeridos
          .map((e) => ({ codigo: e.codigo, v: exames[e.codigo] ?? { sel: e.preSelecionado, just: e.justificativaPadrao } }))
          .filter(({ v }) => v.sel)
          .map(({ codigo, v }) => ({ codigo, justificativaClinica: v.just })),
      });
      if (!res.ok) return setErro(res.erro);
      router.push(`/pacientes/${paciente.id}`);
      router.refresh();
    });
  }

  const Bool = ({ k, label }: { k: Exclude<keyof TriagemInput["anamnese"], "doencasOsseas">; label: string }) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={anamnese[k]} onChange={(e) => setAnamnese((a) => ({ ...a, [k]: e.target.checked }))} /> {label}</label>
  );

  return (
    <div className="space-y-6">
      <ol className="grid grid-cols-5 gap-2 text-xs">
        {ETAPAS.map((nome, i) => (
          <li key={nome}>
            <button type="button" onClick={() => setEtapa(i)} className={`w-full rounded-md border px-2 py-2 text-left ${i === etapa ? "border-teal-700 bg-teal-50 font-semibold text-teal-900" : i < etapa ? "border-slate-300 bg-white text-slate-700" : "border-slate-200 bg-slate-50 text-slate-400"}`}>
              <span className="block">Etapa {i + 1}</span>{nome}
            </button>
          </li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="card space-y-5">
          {etapa === 0 && (
            <>
              <h2 className="h2">Etapa 1 — Anamnese dirigida</h2>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Fatores de risco já registrados no cadastro</h3>
                {resultado.fatoresMaiores.filter((f) => f.codigo !== "DOENCA_OSSEA").length === 0 ? <p className="muted">Nenhum.</p> : (
                  <ul className="list-inside list-disc text-sm">{resultado.fatoresMaiores.filter((f) => f.codigo !== "DOENCA_OSSEA").map((f) => <li key={f.codigo}>{f.descricao}</li>)}</ul>
                )}
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Doenças que afetam o osso</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {DOENCAS_OSSEAS.map((d) => (
                    <label key={d.codigo} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={anamnese.doencasOsseas.includes(d.codigo)} onChange={(e) => setAnamnese((a) => ({ ...a, doencasOsseas: e.target.checked ? [...a.doencasOsseas, d.codigo] : a.doencasOsseas.filter((x) => x !== d.codigo) }))} />
                      {d.nome}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Fatores de risco para sarcopenia</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Bool k="perdaPesoInvoluntaria" label="Perda de peso involuntária" />
                  <Bool k="fraquezaPercebida" label="Fraqueza percebida" />
                  <Bool k="dificuldadeEscadas" label="Dificuldade para subir escadas" />
                  <Bool k="quedasRecorrentes" label="Quedas recorrentes" />
                </div>
              </div>
            </>
          )}

          {etapa === 1 && (
            <>
              <h2 className="h2">Etapa 2 — Questionário funcional</h2>
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-700">SARC-F <span className="font-normal text-slate-500">(0–10; ≥ 4 = rastreio positivo)</span></h3>
                {SARC_F_ITENS.map((item) => (
                  <div key={item.codigo}>
                    <p className="text-sm">{item.pergunta}</p>
                    <div className="mt-1 flex flex-wrap gap-3">
                      {item.opcoes.map((op, pts) => (
                        <label key={op} className="flex items-center gap-1 text-sm">
                          <input type="radio" name={item.codigo} checked={sarcF[item.codigo] === pts} onChange={() => setSarcF((s) => ({ ...s, [item.codigo]: pts }))} /> {op} <span className="text-slate-400">({pts})</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="text-sm">Total: <strong>{resultado.sarcF.score}</strong> {resultado.sarcF.positivo && <span className="badge ml-2 bg-amber-100 text-amber-800">Rastreio positivo</span>}</p>
              </div>
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-700">FRAX (probabilidade em 10 anos, %)</h3>
                <p className="text-xs text-slate-500">
                  Calcule na ferramenta oficial (<a className="underline" href="https://frax.shef.ac.uk/FRAX/tool.aspx?country=55" target="_blank" rel="noreferrer">FRAX Brasil</a>) e lance aqui os resultados com e sem DMO e o limiar de intervenção aplicável à idade do paciente.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {([
                    ["fraxMaiorSemDmo", "Fratura maior — sem DMO"], ["fraxQuadrilSemDmo", "Quadril — sem DMO"],
                    ["fraxMaiorComDmo", "Fratura maior — com DMO"], ["fraxQuadrilComDmo", "Quadril — com DMO"],
                    ["fraxLimiarMaior", "Limiar de intervenção — fratura maior"], ["fraxLimiarQuadril", "Limiar de intervenção — quadril"],
                  ] as const).map(([k, label]) => <CampoNum key={k} label={label} valor={funcional[k]} onChange={(v) => setFuncional((s) => ({ ...s, [k]: v }))} />)}
                </div>
                <p className="text-sm">{resultado.frax.detalhe}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <CampoNum label="Menor T-score na DXA (se disponível)" valor={funcional.tScoreMinimo} onChange={(v) => setFuncional((s) => ({ ...s, tScoreMinimo: v }))} dica="Ex.: -2,7" />
                <CampoNum label="Quedas nos últimos 12 meses" valor={quedas} onChange={setQuedas} />
              </div>
            </>
          )}

          {etapa === 2 && (
            <>
              <h2 className="h2">Etapa 3 — Avaliação física objetiva</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ["preensaoKg", "Força de preensão palmar (kg)", `Corte: < ${paciente.sexo === "MASCULINO" ? 27 : 16} kg`],
                  ["sentarLevantar5xSeg", "Sentar-levantar 5x (s)", "Alterado: > 15 s"],
                  ["tugSeg", "TUG (s)", "Alto risco de queda: > 20 s"],
                  ["velocidadeMarchaMs", "Velocidade de marcha (m/s)", "Desempenho baixo: < 0,8 m/s"],
                  ["circPanturrilhaCm", "Circunferência de panturrilha (cm)", "Massa reduzida: < 31 cm"],
                  ["apoioUnipodalSeg", "Apoio unipodal (s)", "Registro do equilíbrio"],
                ] as const).map(([k, label, dica]) => <CampoNum key={k} label={label} dica={dica} valor={fisico[k]} onChange={(v) => setFisico((s) => ({ ...s, [k]: v }))} />)}
              </div>
              <table className="w-full text-sm">
                <tbody>
                  {resultado.achadosFisicos.map((a) => (
                    <tr key={a.codigo} className="border-b last:border-0">
                      <td className="py-1.5">{a.teste}</td>
                      <td className="py-1.5 text-right">{a.valor ?? "—"}</td>
                      <td className={`py-1.5 pl-3 ${a.alterado ? "font-medium text-red-700" : "text-slate-500"}`}>{a.interpretacao}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-sm">Sarcopenia: <strong>{resultado.sarcopenia.status.replace("_", " ").toLowerCase()}</strong> · {resultado.sarcopenia.justificativa}</p>
            </>
          )}

          {etapa === 3 && (
            <>
              <div className="flex items-center gap-3"><h2 className="h2">Etapa 4 — Classificação de risco</h2><SugestaoTag /></div>
              <div className="rounded-lg bg-slate-50 p-4">
                <div className="mb-2"><RiscoBadge nivel={resultado.risco.nivel} /></div>
                <p className="mb-1 text-sm font-medium">Critérios que levaram à sugestão:</p>
                <ul className="list-inside list-disc text-sm">{resultado.risco.criterios.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
              <div>
                <label className="label">Classificação definida pelo profissional</label>
                <div className="flex flex-wrap gap-3">
                  {(Object.keys(ROTULO_RISCO) as RiskLevel[]).map((r) => (
                    <label key={r} className="flex items-center gap-1 text-sm">
                      <input type="radio" name="risco" checked={riscoFinal === r} onChange={() => { setRisco(r); setAbordagem(null); }} /> {ROTULO_RISCO[r]}{r === resultado.risco.nivel && " (sugerido)"}
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}

          {etapa === 4 && (
            <>
              <div className="flex items-center gap-3"><h2 className="h2">Etapa 5 — Definição da abordagem</h2><SugestaoTag /></div>
              <div className="rounded-lg bg-slate-50 p-4 text-sm">
                <p className="font-medium">{ROTULO_ABORDAGEM[resultado.abordagem.sugerida]}</p>
                <ul className="mt-1 list-inside list-disc">{resultado.abordagem.justificativa.map((j) => <li key={j}>{j}</li>)}</ul>
              </div>
              <div className="space-y-1">
                <label className="label">Abordagem definida pelo profissional</label>
                {(["A", "B", "C"] as Abordagem[]).map((a) => (
                  <label key={a} className="flex items-center gap-2 text-sm">
                    <input type="radio" name="abordagem" checked={abordagemFinal === a} onChange={() => setAbordagem(a)} />
                    {ROTULO_ABORDAGEM[a]}
                    {a === resultado.abordagem.sugerida && riscoFinal === resultado.risco.nivel && <span className="text-sky-700">(sugerida)</span>}
                    {!ABORDAGENS_POR_RISCO[riscoFinal].includes(a) && <span className="text-xs text-slate-400">fora do mapeamento para risco {ROTULO_RISCO[riscoFinal].toLowerCase()}</span>}
                  </label>
                ))}
              </div>
              {(diverge || foraDoMapa) && (
                <div>
                  <label className="label">Justificativa da decisão (obrigatória quando difere da sugestão)</label>
                  <textarea className="input min-h-20" value={justificativa} onChange={(e) => setJustificativa(e.target.value)} />
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-700">Exames baseline gerados</h3>
                <p className="text-xs text-slate-500">Pré-selecionados conforme o protocolo. Cada exame exige justificativa clínica, editável.</p>
                {(["DENSITOMETRIA", "LABORATORIAL", "IMAGEM", "FUNCIONAL"] as const).map((tipo) => (
                  <div key={tipo} className="space-y-2">
                    <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{tipo.toLowerCase()}</p>
                    {examesSugeridos.filter((e) => e.tipo === tipo).map((e) => {
                      const v = exames[e.codigo] ?? { sel: e.preSelecionado, just: e.justificativaPadrao };
                      return (
                        <div key={e.codigo} className="rounded-md border border-slate-200 p-2">
                          <label className="flex items-start gap-2 text-sm">
                            <input type="checkbox" className="mt-1" checked={v.sel} onChange={(ev) => setExamesSel({ ...exames, [e.codigo]: { ...v, sel: ev.target.checked } })} />
                            <span><span className="font-medium">{e.nome}</span>{e.condicao && <span className="block text-xs text-slate-500">{e.condicao}{e.preSelecionado && ` · selecionado: ${e.motivoSelecao}`}</span>}</span>
                          </label>
                          {v.sel && (
                            <input className={`input mt-2 text-xs ${v.just.trim().length < 3 ? "border-red-400" : ""}`} value={v.just} onChange={(ev) => setExamesSel({ ...exames, [e.codigo]: { ...v, just: ev.target.value } })} placeholder="Justificativa clínica" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
              {erro && <p className="text-sm text-red-700">{erro}</p>}
            </>
          )}

          <div className="flex justify-between border-t pt-4">
            <button type="button" className="btn-secondary" disabled={etapa === 0} onClick={() => setEtapa((e) => e - 1)}>Voltar</button>
            {etapa < 4 ? (
              <button type="button" className="btn-primary" onClick={() => setEtapa((e) => e + 1)}>Avançar</button>
            ) : (
              <button type="button" className="btn-primary" disabled={pendente} onClick={salvar}>{pendente ? "Registrando…" : "Registrar triagem e solicitar exames"}</button>
            )}
          </div>
        </div>

        <aside className="card h-fit space-y-3 lg:sticky lg:top-6">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Resumo ao vivo</h3><SugestaoTag /></div>
          <p className="text-sm">{paciente.nome} · {resultado.idade} anos · IMC {resultado.imc}</p>
          <RiscoBadge nivel={resultado.risco.nivel} />
          <p className="text-sm">Abordagem sugerida: <strong>{resultado.abordagem.sugerida}</strong></p>
          <p className="text-sm">Fatores maiores: {resultado.fatoresMaiores.length}</p>
          <p className="text-sm">SARC-F: {resultado.sarcF.score}</p>
          <p className="text-sm">Sarcopenia: {resultado.sarcopenia.status.replace("_", " ").toLowerCase()}</p>
          {resultado.alertas.length > 0 && (
            <div className="rounded-md bg-amber-50 p-3 text-xs text-amber-900">
              <p className="mb-1 font-semibold">Alertas</p>
              <ul className="list-inside list-disc space-y-1">{resultado.alertas.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
