import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

export interface ExamesPdfProps {
  paciente: { nome: string; dataNascimento: string; sexo: string };
  solicitante: { nome: string; registro: string | null } | null;
  grupos: { titulo: string; dataPrevista: string | null; exames: { nome: string; justificativa: string }[] }[];
  emitidoEm: string;
}

const s = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: "Helvetica", color: "#0f172a" },
  titulo: { fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  sub: { color: "#475569", marginBottom: 16 },
  caixa: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 4, padding: 8, marginBottom: 16 },
  linha: { flexDirection: "row", marginBottom: 2 },
  rotulo: { width: 110, color: "#475569" },
  grupo: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 8, marginBottom: 2, color: "#115e59" },
  prevista: { color: "#475569", marginBottom: 6 },
  exame: { marginBottom: 6, paddingLeft: 8, borderLeftWidth: 2, borderLeftColor: "#99f6e4" },
  exameNome: { fontFamily: "Helvetica-Bold" },
  just: { color: "#475569" },
  rodape: { position: "absolute", bottom: 30, left: 40, right: 40, fontSize: 8, color: "#64748b", textAlign: "center" },
  assinatura: { marginTop: 40, alignItems: "center" },
  traco: { width: 220, borderTopWidth: 1, borderTopColor: "#0f172a", marginBottom: 4 },
});

export function ExamesPdf({ paciente, solicitante, grupos, emitidoEm }: ExamesPdfProps) {
  return (
    <Document title={`Solicitação de exames - ${paciente.nome}`}>
      <Page size="A4" style={s.page}>
        <Text style={s.titulo}>Solicitação de exames</Text>
        <Text style={s.sub}>Jornada terapêutica em saúde óssea e muscular</Text>
        <View style={s.caixa}>
          <View style={s.linha}><Text style={s.rotulo}>Paciente</Text><Text>{paciente.nome}</Text></View>
          <View style={s.linha}><Text style={s.rotulo}>Data de nascimento</Text><Text>{paciente.dataNascimento}</Text></View>
          <View style={s.linha}><Text style={s.rotulo}>Sexo</Text><Text>{paciente.sexo}</Text></View>
          <View style={s.linha}><Text style={s.rotulo}>Emitido em</Text><Text>{emitidoEm}</Text></View>
        </View>
        {grupos.map((g) => (
          <View key={g.titulo} wrap>
            <Text style={s.grupo} minPresenceAhead={60}>{g.titulo}</Text>
            {g.dataPrevista && <Text style={s.prevista}>Realizar até: {g.dataPrevista}</Text>}
            {g.exames.map((e, i) => (
              <View key={i} style={s.exame} wrap={false}>
                <Text style={s.exameNome}>{e.nome}</Text>
                <Text style={s.just}>Justificativa clínica: {e.justificativa}</Text>
              </View>
            ))}
          </View>
        ))}
        {solicitante && (
          <View style={s.assinatura} wrap={false}>
            <View style={s.traco} />
            <Text>{solicitante.nome}</Text>
            {solicitante.registro && <Text style={s.just}>{solicitante.registro}</Text>}
          </View>
        )}
        <Text style={s.rodape} fixed>
          Documento gerado pelo sistema de apoio à jornada terapêutica. Contém dados pessoais sensíveis de saúde (LGPD).
        </Text>
      </Page>
    </Document>
  );
}
