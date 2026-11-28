import { z } from "zod";

/** Doenças que afetam o osso (Etapa 1) */
export const DOENCAS_OSSEAS = [
  { codigo: "HIPERPARATIREOIDISMO", nome: "Hiperparatireoidismo" },
  { codigo: "HIPERTIREOIDISMO", nome: "Hipertireoidismo" },
  { codigo: "DRC", nome: "Doença renal crônica" },
  { codigo: "MA_ABSORCAO", nome: "Síndrome de má absorção" },
  { codigo: "NEOPLASIA", nome: "Neoplasia" },
  { codigo: "ANOREXIA", nome: "Anorexia" },
] as const;

export type DoencaOssea = (typeof DOENCAS_OSSEAS)[number]["codigo"];

/** SARC-F: 5 itens, 0–2 pontos cada (total 0–10) */
export const SARC_F_ITENS = [
  { codigo: "forca", pergunta: "Força: qual a dificuldade para levantar e carregar 4,5 kg?", opcoes: ["Nenhuma", "Alguma", "Muita / não consegue"] },
  { codigo: "ajudaCaminhar", pergunta: "Ajuda para caminhar: qual a dificuldade para atravessar um cômodo?", opcoes: ["Nenhuma", "Alguma", "Muita / usa apoio / não consegue"] },
  { codigo: "levantarCadeira", pergunta: "Levantar da cadeira: qual a dificuldade para levantar de uma cadeira ou cama?", opcoes: ["Nenhuma", "Alguma", "Muita / não consegue sem ajuda"] },
  { codigo: "subirEscadas", pergunta: "Subir escadas: qual a dificuldade para subir 10 degraus?", opcoes: ["Nenhuma", "Alguma", "Muita / não consegue"] },
  { codigo: "quedas", pergunta: "Quedas: quantas vezes caiu no último ano?", opcoes: ["Nenhuma", "1 a 3 quedas", "4 ou mais quedas"] },
] as const;

const sarcFItem = z.number().int().min(0).max(2);
const optNum = (min: number, max: number) => z.number().min(min).max(max).nullable().optional();

export const fraturaSchema = z.object({
  local: z.string().min(1, "Informe o local"),
  data: z.coerce.date(),
  mecanismo: z.enum(["FRAGILIDADE", "TRAUMA_ALTA_ENERGIA", "DESCONHECIDO"]),
});

export const pacienteSchema = z
  .object({
    nome: z.string().min(2, "Informe o nome"),
    dataNascimento: z.coerce.date().max(new Date(), "Data no futuro"),
    sexo: z.enum(["FEMININO", "MASCULINO"]),
    pesoKg: z.number().min(20).max(300),
    alturaCm: z.number().min(100).max(230),
    historicoFamiliarFratura: z.boolean(),
    comorbidades: z.array(z.string()),
    medicamentosEmUso: z.array(z.string()),
    tabagismo: z.boolean(),
    etilismo: z.boolean(),
    nivelAtividade: z.enum(["SEDENTARIO", "LEVE", "MODERADO", "INTENSO"]),
    corticoideUso: z.boolean(),
    corticoideDoseMgDia: optNum(0, 1000),
    corticoideMeses: z.number().int().min(0).max(600).nullable().optional(),
    menopausa: z.boolean(),
    idadeMenopausa: z.number().int().min(10).max(70).nullable().optional(),
    quedasUltimos12m: z.number().int().min(0).max(365),
    ultimaQueda: z.coerce.date().nullable().optional(),
    fraturas: z.array(fraturaSchema),
    consentimentoLgpd: z.literal(true, { message: "Consentimento LGPD obrigatório para cadastrar dados de saúde" }),
  })
  .superRefine((p, ctx) => {
    if (p.corticoideUso && (p.corticoideMeses == null || p.corticoideDoseMgDia == null)) {
      ctx.addIssue({ code: "custom", path: ["corticoideMeses"], message: "Informe dose e tempo de uso do corticoide" });
    }
    if (p.sexo === "MASCULINO" && p.menopausa) {
      ctx.addIssue({ code: "custom", path: ["menopausa"], message: "Menopausa não se aplica" });
    }
  });

export type PacienteInput = z.infer<typeof pacienteSchema>;

/** Dados que o wizard de triagem coleta (Etapas 1–3) */
export const triagemSchema = z.object({
  dataAvaliacao: z.coerce.date(),
  // Etapa 1
  anamnese: z.object({
    doencasOsseas: z.array(z.string()),
    perdaPesoInvoluntaria: z.boolean(),
    fraquezaPercebida: z.boolean(),
    dificuldadeEscadas: z.boolean(),
    quedasRecorrentes: z.boolean(),
  }),
  // Etapa 2
  funcional: z.object({
    sarcF: z.object({
      forca: sarcFItem,
      ajudaCaminhar: sarcFItem,
      levantarCadeira: sarcFItem,
      subirEscadas: sarcFItem,
      quedas: sarcFItem,
    }),
    fraxMaiorSemDmo: optNum(0, 100),
    fraxQuadrilSemDmo: optNum(0, 100),
    fraxMaiorComDmo: optNum(0, 100),
    fraxQuadrilComDmo: optNum(0, 100),
    fraxLimiarMaior: optNum(0, 100),
    fraxLimiarQuadril: optNum(0, 100),
    tScoreMinimo: optNum(-8, 5),
    quedasUltimos12m: z.number().int().min(0).max(365),
  }),
  // Etapa 3
  fisico: z.object({
    preensaoKg: optNum(0, 100),
    sentarLevantar5xSeg: optNum(0, 300),
    tugSeg: optNum(0, 300),
    velocidadeMarchaMs: optNum(0, 3),
    circPanturrilhaCm: optNum(10, 80),
    apoioUnipodalSeg: optNum(0, 300),
  }),
});

export type TriagemInput = z.infer<typeof triagemSchema>;

/** Dados do paciente que o motor de triagem usa */
export type PacienteTriagem = Pick<
  PacienteInput,
  | "sexo"
  | "dataNascimento"
  | "pesoKg"
  | "alturaCm"
  | "historicoFamiliarFratura"
  | "tabagismo"
  | "corticoideUso"
  | "corticoideDoseMgDia"
  | "corticoideMeses"
  | "menopausa"
  | "idadeMenopausa"
> & { fraturas: z.infer<typeof fraturaSchema>[] };

/** Etapa 4/5 — decisão do profissional */
export const decisaoSchema = z
  .object({
    classificacaoRisco: z.enum(["BAIXO", "MODERADO", "ALTO", "MUITO_ALTO"]),
    abordagemDefinida: z.enum(["A", "B", "C"]),
    justificativaDecisao: z.string().optional(),
    exames: z
      .array(
        z.object({
          codigo: z.string(),
          justificativaClinica: z.string().trim().min(3, "Justificativa clínica obrigatória"),
        }),
      )
      .min(1, "Selecione ao menos um exame baseline"),
  });

export type DecisaoInput = z.infer<typeof decisaoSchema>;
