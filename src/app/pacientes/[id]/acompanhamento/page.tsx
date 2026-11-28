import Link from "next/link";
import { valoresResultado } from "@/lib/clinical/jornada-exames";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { registrarAcesso } from "@/lib/audit";
import { exigirPermissao } from "@/lib/auth/session";
import { pode } from "@/lib/auth/roles";
import {
  ADESAO_MINIMA,
  alertasEvolucao,
  avaliarCriterios,
  montarSeries,
  ROTULO_GRUPO,
  type Grupo,
  type RetornoEvolucao,
  type Serie,
} from "@/lib/clinical/evolucao";
import type { Classe } from "@/lib/clinical/seguranca";
import { GraficoEvolucao, type GraficoProps } from "./grafico";
import { NovoRetorno } from "./novo-retorno";

const fmt = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const dataBr = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
const sinal = (v: number) => (v > 0 ? `+${fmt(v)}` : fmt(v));

function resumo(s: Serie): string | null {
  if (!s.atual) return null;
  if (!s.baseline || s.pontos.length < 2) return `Única medida: ${fmt(s.atual.valor)} ${s.indicador.unidade} em ${dataBr(new Date(s.atual.data))}`;
  return `${fmt(s.baseline.valor)} → ${fmt(s.atual.valor)} ${s.indicador.unidade} (${sinal(s.variacao!)}${s.variacaoPct != null ? `; ${sinal(s.variacaoPct)}%` : ""}) desde ${dataBr(new Date(s.baseline.data))}`;
}

const grafico = (s: Serie): GraficoProps => ({
  titulo: s.indicador.rotulo,
  unidade: s.indicador.unidade,
  series: [{ nome: s.indicador.rotulo, pontos: s.pontos }],
  referencia: s.referencia ? { valor: s.referencia.valor, texto: s.referencia.texto } : null,
  resumo: resumo(s),
  tendencia: s.tendencia,
});

const COR_STATUS = {
  ATINGIDO: { classe: "bg-emerald-50 text-emerald-800", texto: "Atingido", icone: "✓" },
  NAO_ATINGIDO: { classe: "bg-red-50 text-red-800", texto: "Não atingido", icone: "✕" },
  SEM_DADOS: { classe: "bg-slate-100 text-slate-600", texto: "Sem dados", icone: "…" },
} as const;

const ORDEM_GRUPOS: Grupo[] = ["FUNCAO", "MUSCULO", "OSSO", "MARCADOR", "ADESAO"];

export default async function AcompanhamentoPage({ params }: { params: { id: string } }) {
  const user = await exigirPermissao("verPaciente");
  await registrarAcesso(user.id, params.id, "acompanhamento");
  const p = await prisma.patient.findUnique({
    where: { id: params.id },
    include: {
      assessments: { orderBy: { dataAvaliacao: "desc" }, take: 1 },
      examOrders: { orderBy: { nome: "asc" } },
      carePlans: {
        where: { status: "ATIVO" },
        take: 1,
        include: {
          assessment: true,
          followUps: { orderBy: { data: "asc" }, include: { registradoPor: { select: { nome: true, role: true } } } },
          prescriptions: { select: { classe: true, principioAtivo: true, eventosAdversos: { select: { gravidade: true, data: true, descricao: true, conduta: true } } } },
          appointments: { where: { frente: "MEDICO", status: "AGENDADO" }, orderBy: { dataPrevista: "asc" }, select: { dataPrevista: true } },
        },
      },
    },
  });
  if (!p) notFound();
  const plano = p.carePlans[0];

  const cabecalho = (
    <div>
      <p className="muted"><Link href={`/pacientes/${p.id}`} className="hover:underline">{p.nome}</Link></p>
      <h1 className="h1">Acompanhamento</h1>
    </div>
  );
  if (!plano)
    return (
      <div className="space-y-6">
        {cabecalho}
        <div className="card"><p className="muted">O paciente não tem plano terapêutico ativo. O acompanhamento registra os retornos de um plano.</p></div>
      </div>
    );

  const a = plano.assessment ?? p.assessments[0] ?? null;
  const triagem = a
    ? { data: a.dataAvaliacao, valores: { preensaoKg: a.preensaoKg, sentarLevantar5xSeg: a.sentarLevantar5xSeg, tugSeg: a.tugSeg, velocidadeMarchaMs: a.velocidadeMarchaMs, circPanturrilhaCm: a.circPanturrilhaCm } }
    : null;
  const retornos: RetornoEvolucao[] = plano.followUps.map((f) => ({
    id: f.id,
    data: f.data,
    adesaoPercent: f.adesaoPercent,
    quedasNoPeriodo: f.quedasNoPeriodo,
    novaFratura: f.novaFratura,
    novaFraturaLocal: f.novaFraturaLocal,
    valores: { preensaoKg: f.preensaoKg, sentarLevantar5xSeg: f.sentarLevantar5xSeg, tugSeg: f.tugSeg, velocidadeMarchaMs: f.velocidadeMarchaMs, circPanturrilhaCm: f.circPanturrilhaCm },
    eventosGraves: ((f.eventosAdversos as { gravidade: string }[] | null) ?? []).filter((e) => e.gravidade === "GRAVE").length,
    proximoRetorno: f.proximoRetorno,
  }));
  const exames = p.examOrders.map((e) => ({ codigo: e.codigo, status: e.status, dataResultado: e.dataResultado, valores: valoresResultado(e.resultado) }));
  const series = montarSeries({ sexo: p.sexo, triagem, retornos, exames });
  const eventosPresc = plano.prescriptions.flatMap((x) => x.eventosAdversos.map((e) => ({ ...e, principioAtivo: x.principioAtivo })));
  const criterios = avaliarCriterios({
    abordagem: plano.tipoAbordagem,
    series,
    retornos,
    classesTerapia: Array.from(new Set(plano.prescriptions.map((x) => x.classe as Classe))),
    eventosGravesPrescricoes: eventosPresc.filter((e) => e.gravidade === "GRAVE").length,
  });
  const alertas = alertasEvolucao({ retornos, series, hoje: new Date(), inicioPlano: plano.dataInicio });
  const atingidos = criterios.filter((c) => c.status === "ATINGIDO").length;

  const tScores = series.filter((s) => s.indicador.chave.startsWith("tScore") && s.pontos.length);
  const comPontos = series.filter((s) => s.pontos.length && !s.indicador.chave.startsWith("tScore"));
  const semDados = series.filter((s) => !s.pontos.length).map((s) => s.indicador.rotulo);
  const hojeIso = new Date().toISOString().slice(0, 10);
  const proximoMedico = plano.appointments.find((x) => x.dataPrevista.toISOString().slice(0, 10) > hojeIso)?.dataPrevista.toISOString().slice(0, 10) ?? "";
  const examesOpcoes = p.examOrders.filter((e) => e.status !== "PENDENTE").map((e) => ({ id: e.id, nome: e.nome, momento: e.momento, status: e.status }));
  const ultimo = retornos[retornos.length - 1];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {cabecalho}
        <div className="text-right text-sm text-slate-600">
          <p>Abordagem {plano.tipoAbordagem} · início {dataBr(plano.dataInicio)} · {plano.duracaoMeses} meses</p>
          <p>{retornos.length} retorno(s){ultimo?.proximoRetorno ? ` · próximo previsto ${dataBr(ultimo.proximoRetorno)}` : ""}</p>
        </div>
      </div>

      {alertas.length > 0 && (
        <section className="space-y-2" aria-label="Alertas do acompanhamento">
          {alertas.map((al, i) => (
            <div key={i} className={`rounded-md border p-3 text-sm ${al.gravidade === "ALTA" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
              <span aria-hidden>⚠ </span>{al.mensagem}
            </div>
          ))}
        </section>
      )}

      <section className="card space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="h2">Critérios de evolução da Abordagem {plano.tipoAbordagem}</h2>
          <p className="text-sm text-slate-600">{atingidos} de {criterios.length} atingidos</p>
        </div>
        <p className="text-xs text-slate-500">Sugestão do sistema, calculada a partir dos registros. A interpretação clínica é do médico.</p>
        <ul className="divide-y divide-slate-100">
          {criterios.map((c) => (
            <li key={c.codigo} className="flex flex-wrap items-start justify-between gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{c.texto}</p>
                <p className="text-xs text-slate-600">{c.justificativa}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${COR_STATUS[c.status].classe}`}><span aria-hidden>{COR_STATUS[c.status].icone}</span> {COR_STATUS[c.status].texto}</span>
            </li>
          ))}
        </ul>
      </section>

      {pode(user.role, "registrarAcompanhamento") && (
        <NovoRetorno patientId={p.id} hoje={hojeIso} proximoSugerido={proximoMedico} exames={examesOpcoes} adesaoMinima={ADESAO_MINIMA} />
      )}

      <section className="space-y-4">
        <h2 className="h2">Evolução</h2>
        {ORDEM_GRUPOS.map((g) => {
          const doGrupo = comPontos.filter((s) => s.indicador.grupo === g);
          const temT = g === "OSSO" && tScores.length > 0;
          if (!doGrupo.length && !temT) return null;
          return (
            <div key={g} className="space-y-2">
              <h3 className="font-semibold text-slate-700">{ROTULO_GRUPO[g]}</h3>
              <div className="grid gap-4 md:grid-cols-2">
                {temT && (
                  <GraficoEvolucao
                    titulo="T-score"
                    unidade="DP"
                    series={tScores.map((s) => ({ nome: s.indicador.rotulo.replace("T-score ", ""), pontos: s.pontos }))}
                    referencia={tScores[0].referencia ? { valor: tScores[0].referencia.valor, texto: tScores[0].referencia.texto } : null}
                    resumo={tScores.map((s) => (s.variacao != null ? `${s.indicador.rotulo.replace("T-score ", "")} ${sinal(s.variacao)}` : null)).filter(Boolean).join(" · ") || null}
                    tendencia={tScores.some((s) => s.tendencia === "PIORA") ? "PIORA" : tScores.some((s) => s.tendencia === "MELHORA") ? "MELHORA" : tScores.every((s) => s.tendencia === "SEM_DADOS") ? "SEM_DADOS" : "SEM_MUDANCA"}
                  />
                )}
                {doGrupo.map((s) => <GraficoEvolucao key={s.indicador.chave} {...grafico(s)} />)}
              </div>
            </div>
          );
        })}
        {semDados.length > 0 && <p className="text-xs text-slate-500">Ainda sem registros: {semDados.join(", ")}.</p>}
      </section>

      <section className="card space-y-3">
        <h2 className="h2">Retornos registrados</h2>
        {retornos.length === 0 && <p className="muted">Nenhum retorno registrado.</p>}
        <ul className="divide-y divide-slate-100">
          {[...plano.followUps].reverse().map((f) => {
            const eventos = (f.eventosAdversos as { descricao: string; gravidade: string; conduta: string }[] | null) ?? [];
            const medidas = [
              f.preensaoKg != null && `preensão ${fmt(f.preensaoKg)} kg`,
              f.sentarLevantar5xSeg != null && `sentar-levantar ${fmt(f.sentarLevantar5xSeg)} s`,
              f.tugSeg != null && `TUG ${fmt(f.tugSeg)} s`,
              f.velocidadeMarchaMs != null && `marcha ${fmt(f.velocidadeMarchaMs)} m/s`,
              f.circPanturrilhaCm != null && `panturrilha ${fmt(f.circPanturrilhaCm)} cm`,
              f.pesoKg != null && `peso ${fmt(f.pesoKg)} kg`,
            ].filter(Boolean);
            return (
              <li key={f.id} className="space-y-1 py-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{dataBr(f.data)} · adesão {f.adesaoPercent ?? "—"}% · {f.quedasNoPeriodo ?? 0} queda(s){f.novaFratura ? ` · nova fratura (${f.novaFraturaLocal})` : ""}</p>
                  <p className="text-xs text-slate-500">{f.registradoPor?.nome ?? "—"}</p>
                </div>
                {medidas.length > 0 && <p className="text-slate-600">{medidas.join(" · ")}</p>}
                {f.evolucaoClinica && <p><span className="text-slate-500">Evolução:</span> {f.evolucaoClinica}</p>}
                {f.ajusteConduta && <p><span className="text-slate-500">Ajuste de conduta:</span> {f.ajusteConduta}</p>}
                {eventos.map((e, i) => <p key={i} className="text-red-800">Evento adverso ({e.gravidade.toLowerCase()}): {e.descricao}. Conduta: {e.conduta}</p>)}
                {f.examesMomento.length > 0 && <p className="text-xs text-slate-500">{f.examesMomento.length} exame(s) do momento vinculado(s)</p>}
                {f.proximoRetorno && <p className="text-xs text-slate-500">Próximo retorno: {dataBr(f.proximoRetorno)}</p>}
              </li>
            );
          })}
        </ul>
      </section>

      {eventosPresc.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h2">Eventos adversos das prescrições</h2>
          <ul className="space-y-1 text-sm">
            {eventosPresc.map((e, i) => <li key={i}>{dataBr(e.data)} · {e.principioAtivo} · <strong>{e.gravidade.toLowerCase()}</strong>: {e.descricao}. Conduta: {e.conduta}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
