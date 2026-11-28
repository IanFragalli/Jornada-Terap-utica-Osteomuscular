import { Document, Font, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Bloco, Documento } from "@/lib/relatorios/documento";
import { sanitizarPdf } from "@/lib/relatorios/texto";

// Sem hifenização automática (quebrava termos clínicos no meio)
Font.registerHyphenationCallback((palavra) => [palavra]);

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 56, paddingHorizontal: 40, fontSize: 9.5, fontFamily: "Helvetica", color: "#0f172a" },
  // lineHeight fica no conteúdo: na Page ele impede a renderização do número de página
  conteudo: { fontSize: 9.5, lineHeight: 1.35 },
  titulo: { fontSize: 16, fontFamily: "Helvetica-Bold", lineHeight: 1.2, marginBottom: 4 },
  sub: { color: "#475569", marginBottom: 10 },
  ident: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 4, padding: 8, marginBottom: 8, flexDirection: "row", flexWrap: "wrap" },
  identItem: { width: "50%", flexDirection: "row", marginBottom: 2 },
  rotulo: { width: 105, color: "#475569" },
  valor: { flex: 1 },
  secao: { fontSize: 11.5, fontFamily: "Helvetica-Bold", marginTop: 10, marginBottom: 3, color: "#115e59", borderBottomWidth: 1, borderBottomColor: "#99f6e4", paddingBottom: 2 },
  nota: { fontSize: 8.5, color: "#64748b", marginBottom: 3 },
  paragrafo: { marginBottom: 4 },
  campo: { flexDirection: "row", marginBottom: 2 },
  item: { flexDirection: "row", marginBottom: 2, paddingLeft: 4 },
  bullet: { width: 10 },
  tabela: { borderWidth: 1, borderColor: "#e2e8f0", marginBottom: 6 },
  thead: { flexDirection: "row", backgroundColor: "#f1f5f9", borderBottomWidth: 1, borderBottomColor: "#e2e8f0" },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#f1f5f9" },
  th: { padding: 3, fontFamily: "Helvetica-Bold", fontSize: 8.5 },
  td: { padding: 3, fontSize: 8.5 },
  vazio: { color: "#64748b", marginBottom: 4 },
  aviso: { borderRadius: 3, padding: 6, marginBottom: 5, borderLeftWidth: 3 },
  rodapeTexto: { position: "absolute", bottom: 22, left: 40, right: 80, fontSize: 7.5, color: "#64748b" },
  pagina: { position: "absolute", bottom: 22, right: 40, width: 70, textAlign: "right", fontSize: 7.5, color: "#64748b" },
});

const COR_AVISO = {
  info: { backgroundColor: "#f1f5f9", borderLeftColor: "#64748b" },
  alerta: { backgroundColor: "#fef2f2", borderLeftColor: "#b91c1c" },
  sugestao: { backgroundColor: "#f0f9ff", borderLeftColor: "#0369a1" },
};

function BlocoPdf({ b }: { b: Bloco }) {
  switch (b.tipo) {
    case "secao":
      return (
        <View minPresenceAhead={40}>
          <Text style={s.secao}>{b.titulo}</Text>
          {b.nota && <Text style={s.nota}>{b.nota}</Text>}
        </View>
      );
    case "paragrafo":
      return <Text style={s.paragrafo}>{b.texto}</Text>;
    case "campos":
      return (
        <View style={{ marginBottom: 4 }}>
          {b.itens.map(([r, v], i) => (
            <View key={i} style={s.campo} wrap={false}>
              <Text style={s.rotulo}>{r}</Text>
              <Text style={s.valor}>{v}</Text>
            </View>
          ))}
        </View>
      );
    case "lista":
      return (
        <View style={{ marginBottom: 4 }}>
          {b.itens.map((t, i) => (
            <View key={i} style={s.item} wrap={false}>
              <Text style={s.bullet}>•</Text>
              <Text style={s.valor}>{t}</Text>
            </View>
          ))}
        </View>
      );
    case "tabela": {
      if (!b.linhas.length) return <Text style={s.vazio}>{b.vazio ?? "Nenhum registro."}</Text>;
      const w = b.larguras ?? b.colunas.map(() => 1);
      const total = w.reduce((a, x) => a + x, 0);
      const col = (i: number) => ({ width: `${(w[i] / total) * 100}%` });
      return (
        <View style={s.tabela}>
          <View style={s.thead} fixed>
            {b.colunas.map((c, i) => <Text key={i} style={[s.th, col(i)]}>{c}</Text>)}
          </View>
          {b.linhas.map((l, j) => (
            <View key={j} style={s.tr} wrap={false}>
              {l.map((c, i) => <Text key={i} style={[s.td, col(i)]}>{c}</Text>)}
            </View>
          ))}
        </View>
      );
    }
    case "aviso":
      return (
        <View style={[s.aviso, COR_AVISO[b.nivel]]} wrap={false}>
          <Text>{b.texto}</Text>
        </View>
      );
  }
}

export function RelatorioPdf({ doc: bruto }: { doc: Documento }) {
  const doc = sanitizarPdf(bruto);
  return (
    <Document title={doc.titulo} author="Jornada Terapêutica em Saúde Óssea e Muscular">
      <Page size="A4" style={s.page}>
        <Text style={s.rodapeTexto} fixed>{doc.rodape}</Text>
        <Text style={s.pagina} fixed render={({ pageNumber, totalPages }) => `Pág. ${pageNumber} de ${totalPages}`} />
        <View style={s.conteudo}>
        <Text style={s.titulo}>{doc.titulo}</Text>
        <Text style={s.sub}>{doc.subtitulo}</Text>
        <View style={s.ident}>
          {doc.identificacao.map(([r, v]) => (
            <View key={r} style={s.identItem}>
              <Text style={[s.rotulo, { width: 80 }]}>{r}</Text>
              <Text style={s.valor}>{v}</Text>
            </View>
          ))}
        </View>
        {doc.blocos.map((b, i) => <BlocoPdf key={i} b={b} />)}
        </View>
      </Page>
    </Document>
  );
}
