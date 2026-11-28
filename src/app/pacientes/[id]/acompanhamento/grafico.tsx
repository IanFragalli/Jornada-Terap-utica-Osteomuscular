"use client";

import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Paleta categórica validada (claro, superfície branca): azul, laranja, verde-água. */
const CORES = ["#257de0", "#f47230", "#00b894"];
const ROTULO_ORIGEM: Record<string, string> = { TRIAGEM: "Triagem", RETORNO: "Retorno", EXAME: "Exame" };

export interface SerieGrafico {
  nome: string;
  pontos: { data: string; valor: number; origem: string }[];
}
export interface GraficoProps {
  titulo: string;
  unidade: string;
  series: SerieGrafico[];
  referencia: { valor: number; texto: string } | null;
  resumo: string | null;
  tendencia: "MELHORA" | "PIORA" | "SEM_MUDANCA" | "SEM_DADOS";
}

const fmtNum = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const fmtData = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "2-digit" });

const SELO: Record<GraficoProps["tendencia"], { texto: string; classe: string; icone: string } | null> = {
  MELHORA: { texto: "Melhora", classe: "bg-emerald-50 text-emerald-800", icone: "▲" },
  PIORA: { texto: "Piora", classe: "bg-red-50 text-red-800", icone: "▼" },
  SEM_MUDANCA: { texto: "Sem mudança", classe: "bg-slate-100 text-slate-700", icone: "■" },
  SEM_DADOS: null,
};

/** Eixo com passos "redondos" (1, 2, 2,5 ou 5 × 10ⁿ) e folga acima e abaixo dos dados. */
function escalaLimpa(min: number, max: number): { dominio: [number, number]; ticks: number[] } {
  const amplitude = max - min || Math.abs(max) * 0.2 || 1;
  const bruto = amplitude / 3;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((v) => v >= bruto)!;
  const ini = Math.floor((min - amplitude * 0.1) / passo) * passo;
  const fim = Math.ceil((max + amplitude * 0.1) / passo) * passo;
  const ticks: number[] = [];
  for (let v = ini; v <= fim + passo / 2; v += passo) ticks.push(Math.round(v * 1e6) / 1e6);
  return { dominio: [ticks[0], ticks[ticks.length - 1]], ticks };
}

export function GraficoEvolucao({ titulo, unidade, series, referencia, resumo, tendencia }: GraficoProps) {
  const [tabela, setTabela] = useState(false);
  const datas = Array.from(new Set(series.flatMap((s) => s.pontos.map((p) => p.data.slice(0, 10))))).sort();
  const linhas = datas.map((d) => {
    const row: Record<string, number | string | null> = { data: d };
    for (const s of series) {
      const p = s.pontos.find((x) => x.data.slice(0, 10) === d);
      row[s.nome] = p ? p.valor : null;
      row[`${s.nome}__origem`] = p ? p.origem : null;
    }
    return row;
  });
  const valores = series.flatMap((s) => s.pontos.map((p) => p.valor)).concat(referencia ? [referencia.valor] : []);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const { dominio, ticks } = escalaLimpa(min, max);
  const selo = SELO[tendencia];
  const multi = series.length > 1;

  return (
    <figure className="card space-y-2" aria-label={titulo}>
      <figcaption className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{titulo} <span className="text-xs font-normal text-slate-500">({unidade})</span></p>
          {resumo && <p className="text-xs text-slate-600">{resumo}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {selo && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${selo.classe}`}><span aria-hidden>{selo.icone}</span> {selo.texto}</span>}
          <button type="button" className="text-xs text-teal-800 hover:underline" onClick={() => setTabela(!tabela)}>{tabela ? "Ver gráfico" : "Ver tabela"}</button>
        </div>
      </figcaption>
      {tabela ? (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="py-1">Data</th>{series.map((s) => <th key={s.nome}>{multi ? s.nome : "Valor"}</th>)}<th>Origem</th></tr></thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={String(l.data)} className="border-t border-slate-100">
                <td className="py-1">{fmtData(String(l.data))}</td>
                {series.map((s) => <td key={s.nome}>{l[s.nome] == null ? "—" : fmtNum(Number(l[s.nome]))}</td>)}
                <td className="text-xs text-slate-500">{series.map((s) => l[`${s.nome}__origem`]).filter(Boolean).map((o) => ROTULO_ORIGEM[String(o)]).filter((v, i, a) => a.indexOf(v) === i).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={linhas} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="#e2e8f0" strokeDasharray="0" vertical={false} />
              <XAxis dataKey="data" tickFormatter={fmtData} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={{ stroke: "#cbd5e1" }} tickLine={false} />
              <YAxis domain={dominio} ticks={ticks} tickFormatter={fmtNum} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} width={44} />
              {referencia && (
                <ReferenceLine y={referencia.valor} stroke="#64748b" strokeDasharray="4 4" label={{ value: referencia.texto, position: "insideTopRight", fontSize: 10, fill: "#475569" }} />
              )}
              <Tooltip
                cursor={{ stroke: "#94a3b8", strokeWidth: 1 }}
                labelFormatter={(l) => fmtData(String(l))}
                formatter={(v: number, nome: string, item) => {
                  const origem = (item.payload as Record<string, string>)[`${nome}__origem`];
                  return [`${fmtNum(v)} ${unidade}${origem ? ` · ${ROTULO_ORIGEM[origem]}` : ""}`, multi ? nome : titulo];
                }}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#e2e8f0" }}
              />
              {multi && <Legend wrapperStyle={{ fontSize: 11 }} iconType="plainline" formatter={(v: string) => <span style={{ color: "#475569" }}>{v}</span>} />}
              {series.map((s, i) => (
                <Line key={s.nome} type="linear" dataKey={s.nome} stroke={CORES[i % CORES.length]} strokeWidth={2} connectNulls isAnimationActive={false}
                  dot={{ r: 4, strokeWidth: 2, stroke: "#ffffff", fill: CORES[i % CORES.length] }} activeDot={{ r: 6, strokeWidth: 2, stroke: "#ffffff" }} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}
