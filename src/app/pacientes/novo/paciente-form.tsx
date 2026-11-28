"use client";

import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useState, useTransition } from "react";
import { criarPaciente } from "../actions";
import { calcularImc } from "@/lib/triage/engine";

type Fratura = { local: string; data: string; mecanismo: "FRAGILIDADE" | "TRAUMA_ALTA_ENERGIA" | "DESCONHECIDO" };

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
const linhas = (v: string) => v.split("\n").map((s) => s.trim()).filter(Boolean);

export function PacienteForm() {
  const router = useRouter();
  const { data: session } = useSession();
  const [pendente, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [campos, setCampos] = useState<Record<string, string[]>>({});

  const [f, setF] = useState({
    nome: "", dataNascimento: "", sexo: "FEMININO" as "FEMININO" | "MASCULINO", peso: "", altura: "",
    historicoFamiliarFratura: false, comorbidades: "", medicamentos: "", tabagismo: false, etilismo: false,
    nivelAtividade: "SEDENTARIO" as const as string, corticoideUso: false, corticoideDose: "", corticoideMeses: "",
    menopausa: false, idadeMenopausa: "", quedas: "0", ultimaQueda: "", consentimento: false,
  });
  const [fraturas, setFraturas] = useState<Fratura[]>([]);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  const peso = num(f.peso), altura = num(f.altura);
  const imc = peso && altura ? calcularImc(peso, altura) : null;

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setCampos({});
    startTransition(async () => {
      const res = await criarPaciente({
        nome: f.nome,
        dataNascimento: f.dataNascimento,
        sexo: f.sexo,
        pesoKg: peso,
        alturaCm: altura,
        historicoFamiliarFratura: f.historicoFamiliarFratura,
        comorbidades: linhas(f.comorbidades),
        medicamentosEmUso: linhas(f.medicamentos),
        tabagismo: f.tabagismo,
        etilismo: f.etilismo,
        nivelAtividade: f.nivelAtividade,
        corticoideUso: f.corticoideUso,
        corticoideDoseMgDia: f.corticoideUso ? num(f.corticoideDose) : null,
        corticoideMeses: f.corticoideUso ? num(f.corticoideMeses) : null,
        menopausa: f.sexo === "FEMININO" && f.menopausa,
        idadeMenopausa: f.menopausa ? num(f.idadeMenopausa) : null,
        quedasUltimos12m: num(f.quedas) ?? 0,
        ultimaQueda: f.ultimaQueda || null,
        fraturas,
        consentimentoLgpd: f.consentimento,
      });
      if (!res.ok) {
        setErro(res.erro);
        setCampos(res.campos ?? {});
        return;
      }
      // Administrador cadastra e volta à lista; a triagem é do médico
      router.push(session?.user.role === "ADMIN" ? "/pacientes?cadastrado=1" : `/pacientes/${res.data.id}/triagem`);
    });
  }

  const Erro = ({ c }: { c: string }) => (campos[c] ? <p className="mt-1 text-xs text-red-700">{campos[c][0]}</p> : null);
  const Check = ({ k, label }: { k: "historicoFamiliarFratura" | "tabagismo" | "etilismo" | "corticoideUso" | "menopausa"; label: string }) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} /> {label}</label>
  );

  return (
    <form onSubmit={enviar} className="space-y-6">
      <section className="card grid gap-4 md:grid-cols-3">
        <h2 className="h2 md:col-span-3">Identificação e antropometria</h2>
        <div className="md:col-span-2"><label className="label">Nome</label><input className="input" value={f.nome} onChange={(e) => set("nome", e.target.value)} required /><Erro c="nome" /></div>
        <div><label className="label">Data de nascimento</label><input className="input" type="date" value={f.dataNascimento} onChange={(e) => set("dataNascimento", e.target.value)} required /><Erro c="dataNascimento" /></div>
        <div><label className="label">Sexo</label>
          <select className="input" value={f.sexo} onChange={(e) => set("sexo", e.target.value as "FEMININO" | "MASCULINO")}><option value="FEMININO">Feminino</option><option value="MASCULINO">Masculino</option></select></div>
        <div><label className="label">Peso (kg)</label><input className="input" inputMode="decimal" value={f.peso} onChange={(e) => set("peso", e.target.value)} required /><Erro c="pesoKg" /></div>
        <div><label className="label">Altura (cm)</label><input className="input" inputMode="decimal" value={f.altura} onChange={(e) => set("altura", e.target.value)} required /><Erro c="alturaCm" /></div>
        <p className="muted md:col-span-3">IMC calculado: <strong>{imc ?? "—"}</strong>{imc !== null && imc < 19 && <span className="ml-2 text-amber-700">(baixo peso: IMC &lt; 19)</span>}</p>
      </section>

      <section className="card grid gap-4 md:grid-cols-2">
        <h2 className="h2 md:col-span-2">Histórico clínico</h2>
        <div><label className="label">Comorbidades (uma por linha)</label><textarea className="input min-h-24" value={f.comorbidades} onChange={(e) => set("comorbidades", e.target.value)} /></div>
        <div><label className="label">Medicamentos em uso (um por linha)</label><textarea className="input min-h-24" value={f.medicamentos} onChange={(e) => set("medicamentos", e.target.value)} /></div>
        <div className="space-y-2">
          <Check k="historicoFamiliarFratura" label="Histórico familiar de fratura por fragilidade" />
          <Check k="tabagismo" label="Tabagismo" />
          <Check k="etilismo" label="Etilismo" />
        </div>
        <div><label className="label">Nível de atividade física</label>
          <select className="input" value={f.nivelAtividade} onChange={(e) => set("nivelAtividade", e.target.value)}>
            <option value="SEDENTARIO">Sedentário</option><option value="LEVE">Leve</option><option value="MODERADO">Moderado</option><option value="INTENSO">Intenso</option>
          </select></div>
        <div className="space-y-2">
          <Check k="corticoideUso" label="Uso prévio/atual de corticosteroide" />
          {f.corticoideUso && (
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label">Dose (mg/dia, prednisona-eq.)</label><input className="input" inputMode="decimal" value={f.corticoideDose} onChange={(e) => set("corticoideDose", e.target.value)} /></div>
              <div><label className="label">Tempo de uso (meses)</label><input className="input" inputMode="numeric" value={f.corticoideMeses} onChange={(e) => set("corticoideMeses", e.target.value)} /><Erro c="corticoideMeses" /></div>
            </div>
          )}
        </div>
        {f.sexo === "FEMININO" && (
          <div className="space-y-2">
            <Check k="menopausa" label="Menopausa" />
            {f.menopausa && <div><label className="label">Idade na menopausa</label><input className="input" inputMode="numeric" value={f.idadeMenopausa} onChange={(e) => set("idadeMenopausa", e.target.value)} /></div>}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label">Quedas nos últimos 12 meses</label><input className="input" inputMode="numeric" value={f.quedas} onChange={(e) => set("quedas", e.target.value)} /></div>
          <div><label className="label">Último episódio</label><input className="input" type="date" value={f.ultimaQueda} onChange={(e) => set("ultimaQueda", e.target.value)} /></div>
        </div>
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="h2">Fraturas prévias</h2>
          <button type="button" className="btn-secondary" onClick={() => setFraturas((x) => [...x, { local: "", data: "", mecanismo: "FRAGILIDADE" }])}>+ Adicionar fratura</button>
        </div>
        {fraturas.length === 0 && <p className="muted">Nenhuma fratura registrada.</p>}
        {fraturas.map((fr, i) => (
          <div key={i} className="grid items-end gap-2 md:grid-cols-[2fr_1fr_1.5fr_auto]">
            <div><label className="label">Local</label><input className="input" value={fr.local} onChange={(e) => setFraturas((x) => x.map((y, j) => (j === i ? { ...y, local: e.target.value } : y)))} placeholder="Ex.: rádio distal, vértebra T12" required /></div>
            <div><label className="label">Data</label><input className="input" type="date" value={fr.data} onChange={(e) => setFraturas((x) => x.map((y, j) => (j === i ? { ...y, data: e.target.value } : y)))} required /></div>
            <div><label className="label">Mecanismo</label>
              <select className="input" value={fr.mecanismo} onChange={(e) => setFraturas((x) => x.map((y, j) => (j === i ? { ...y, mecanismo: e.target.value as Fratura["mecanismo"] } : y)))}>
                <option value="FRAGILIDADE">Fragilidade (queda da própria altura)</option><option value="TRAUMA_ALTA_ENERGIA">Trauma de alta energia</option><option value="DESCONHECIDO">Desconhecido</option>
              </select></div>
            <button type="button" className="btn-secondary" onClick={() => setFraturas((x) => x.filter((_, j) => j !== i))}>Remover</button>
          </div>
        ))}
      </section>

      <section className="card space-y-2">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={f.consentimento} onChange={(e) => set("consentimento", e.target.checked)} />
          <span>O paciente consentiu de forma explícita com o tratamento de seus dados pessoais sensíveis de saúde para fins de cuidado, conforme a LGPD (art. 11).</span>
        </label>
        <Erro c="consentimentoLgpd" />
      </section>

      {erro && <p className="text-sm text-red-700">{erro}</p>}
      <div className="flex justify-end"><button className="btn-primary" disabled={pendente}>{pendente ? "Salvando…" : "Salvar e iniciar triagem"}</button></div>
    </form>
  );
}
