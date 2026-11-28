import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

export interface PrescricaoPdfProps {
  doc: "termo" | "orientacoes";
  paciente: { nome: string; dataNascimento: string; cpf: string | null };
  prescritor: { nome: string; registro: string | null };
  prescricao: {
    principioAtivo: string;
    via: string;
    classe: string;
    dose: string;
    periodicidade: string;
    duracao: string;
    indicacao: string;
    riscosInformados: string | null;
    orientacoesPaciente: string | null;
    detalhes: [string, string][];
    examesControle: string[];
    criadoEm: string;
  };
  emitidoEm: string;
}

const s = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: "Helvetica", color: "#0f172a", lineHeight: 1.4 },
  titulo: { fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  sub: { color: "#475569", marginBottom: 16 },
  caixa: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 4, padding: 8, marginBottom: 12 },
  linha: { flexDirection: "row", marginBottom: 2 },
  rotulo: { width: 120, color: "#475569" },
  valor: { flex: 1 },
  secao: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 8, marginBottom: 4, color: "#115e59" },
  paragrafo: { marginBottom: 6, textAlign: "justify" },
  item: { marginBottom: 3, paddingLeft: 8 },
  assinaturas: { marginTop: 40, flexDirection: "row", justifyContent: "space-between" },
  assinatura: { width: 220, alignItems: "center" },
  traco: { width: 220, borderTopWidth: 1, borderTopColor: "#0f172a", marginBottom: 4 },
  cinza: { color: "#475569" },
  rodape: { position: "absolute", bottom: 30, left: 40, right: 40, fontSize: 8, color: "#64748b", textAlign: "center" },
});

function Linha({ r, v }: { r: string; v: string }) {
  return (
    <View style={s.linha}>
      <Text style={s.rotulo}>{r}</Text>
      <Text style={s.valor}>{v}</Text>
    </View>
  );
}

function Cabecalho({ paciente, prescricao }: Pick<PrescricaoPdfProps, "paciente" | "prescricao">) {
  return (
    <>
      <View style={s.caixa}>
        <Linha r="Paciente" v={paciente.nome} />
        <Linha r="Data de nascimento" v={paciente.dataNascimento} />
        {paciente.cpf && <Linha r="CPF" v={paciente.cpf} />}
      </View>
      <View style={s.caixa}>
        <Linha r="Tratamento" v={prescricao.principioAtivo} />
        <Linha r="Classe" v={prescricao.classe} />
        <Linha r="Via" v={prescricao.via} />
        <Linha r="Dose" v={prescricao.dose} />
        <Linha r="Periodicidade" v={prescricao.periodicidade} />
        <Linha r="Duração" v={prescricao.duracao} />
        {prescricao.detalhes.map(([r, v]) => <Linha key={r} r={r} v={v} />)}
        <Linha r="Indicação" v={prescricao.indicacao} />
      </View>
    </>
  );
}

export function PrescricaoPdf({ doc, paciente, prescritor, prescricao, emitidoEm }: PrescricaoPdfProps) {
  const titulo = doc === "termo" ? "Termo de consentimento livre e esclarecido" : "Orientações ao paciente";
  return (
    <Document title={`${titulo} - ${paciente.nome}`}>
      <Page size="A4" style={s.page}>
        <Text style={s.titulo}>{titulo}</Text>
        <Text style={s.sub}>Jornada terapêutica em saúde óssea e muscular · emitido em {emitidoEm}</Text>
        <Cabecalho paciente={paciente} prescricao={prescricao} />

        {doc === "termo" ? (
          <>
            <Text style={s.secao}>Riscos e efeitos adversos informados</Text>
            <Text style={s.paragrafo}>{prescricao.riscosInformados ?? "—"}</Text>
            <Text style={s.secao}>Declaração</Text>
            <Text style={s.paragrafo}>
              Declaro que fui informado(a), em linguagem clara, sobre a indicação, os benefícios esperados, os riscos e os possíveis
              efeitos adversos do tratamento descrito acima, bem como sobre as alternativas terapêuticas disponíveis e as
              consequências de não realizá-lo. Tive a oportunidade de fazer perguntas, que foram respondidas de forma satisfatória.
            </Text>
            <Text style={s.paragrafo}>
              Estou ciente de que devo realizar os exames de controle solicitados e comunicar à equipe qualquer sintoma ou evento
              adverso. Sei que posso revogar este consentimento a qualquer momento, sem prejuízo do meu acompanhamento.
            </Text>
            <Text style={s.paragrafo}>
              Autorizo o tratamento dos meus dados pessoais de saúde exclusivamente para fins de assistência, conforme a Lei
              Geral de Proteção de Dados (Lei nº 13.709/2018).
            </Text>
            <Text style={s.paragrafo}>Local e data: ______________________________________</Text>
            <View style={s.assinaturas} wrap={false}>
              <View style={s.assinatura}>
                <View style={s.traco} />
                <Text>{paciente.nome}</Text>
                <Text style={s.cinza}>Paciente ou responsável legal</Text>
              </View>
              <View style={s.assinatura}>
                <View style={s.traco} />
                <Text>{prescritor.nome}</Text>
                {prescritor.registro && <Text style={s.cinza}>{prescritor.registro}</Text>}
              </View>
            </View>
          </>
        ) : (
          <>
            <Text style={s.secao}>Como fazer o tratamento</Text>
            <Text style={s.paragrafo}>
              {prescricao.dose}, {prescricao.periodicidade.toLowerCase()}, por {prescricao.duracao.toLowerCase()}.
            </Text>
            <Text style={s.secao}>Orientações da equipe</Text>
            <Text style={s.paragrafo}>{prescricao.orientacoesPaciente ?? "Siga as orientações recebidas na consulta."}</Text>
            {prescricao.examesControle.length > 0 && (
              <>
                <Text style={s.secao}>Exames de controle</Text>
                {prescricao.examesControle.map((e) => <Text key={e} style={s.item}>• {e}</Text>)}
              </>
            )}
            <Text style={s.secao}>Procure a equipe se tiver</Text>
            <Text style={s.paragrafo}>
              Febre, dor intensa, formigamento ou câimbras persistentes, reação no local de aplicação, dor na mandíbula ou
              na coxa, ou qualquer sintoma novo que preocupe você.
            </Text>
            <View style={{ ...s.assinatura, marginTop: 30 }} wrap={false}>
              <View style={s.traco} />
              <Text>{prescritor.nome}</Text>
              {prescritor.registro && <Text style={s.cinza}>{prescritor.registro}</Text>}
            </View>
          </>
        )}
        <Text style={s.rodape} fixed>
          Documento gerado pelo sistema de apoio à jornada terapêutica. Contém dados pessoais sensíveis de saúde (LGPD).
        </Text>
      </Page>
    </Document>
  );
}
