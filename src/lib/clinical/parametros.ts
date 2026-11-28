/**
 * Parâmetros clínicos da triagem.
 *
 * ESPECIFICACAO: valor copiado literalmente da especificação do projeto.
 * VALIDADO_CLINICO: a especificação não fixa o número; valor definido e validado
 *                   pelo médico responsável (Dr. Ian Fragalli, 28/11/2026).
 *
 * O sistema apenas SUGERE. Toda classificação pode ser editada pelo profissional.
 */
export const PARAMETROS = {
  // Etapa 1 — fatores de risco clínicos (ESPECIFICACAO)
  idadeRisco: 65, // idade ≥ 65 anos
  corticoideMesesRisco: 3, // uso ≥ 3 meses
  imcBaixoPeso: 19, // IMC < 19

  // Etapa 2 — SARC-F (ESPECIFICACAO)
  sarcFPositivo: 4, // ≥ 4 = rastreio positivo

  // Etapa 3 — avaliação física (ESPECIFICACAO)
  preensaoCorteHomemKg: 27, // < 27 kg
  preensaoCorteMulherKg: 16, // < 16 kg
  sentarLevantarAlteradoSeg: 15, // > 15 s
  tugAltoRiscoSeg: 20, // > 20 s
  velocidadeMarchaBaixaMs: 0.8, // < 0,8 m/s
  panturrilhaCorteCm: 31, // < 31 cm

  // Etapa 4 — classificação (ESPECIFICACAO)
  tScoreOsteoporose: -2.5, // ≤ -2,5 → alto
  tScoreMuitoAlto: -3.0, // ≤ -3,0 com fratura → muito alto
  fraturaRecenteMeses: 24, // < 24 meses → muito alto
  fraturasMultiplas: 2, // ≥ 2 fraturas por fragilidade → muito alto

  // ───── VALIDADO_CLINICO (não especificados numericamente na especificação) ─────
  /** Menopausa precoce: idade < N anos. Validado: 45. */
  menopausaPrecoceIdade: 45,
  /** "FRAX próximo ao limiar": FRAX ≥ (limiar × fator) e < limiar. Validado: 0,8 (até 20% abaixo). */
  fraxProximidadeFator: 0.8,
  /** "Corticoide em dose alta": ≥ N mg/dia de prednisona-equivalente. Validado: 7,5. */
  corticoideDoseAltaMgDia: 7.5,
  /** "Uso prolongado" de corticoide para muito alto risco: ≥ N meses. Validado: 3 (mesmo critério da etapa 1). */
  corticoideProlongadoMeses: 3,
  /** Sem fratura, com ≥ N fatores maiores → alto risco (a especificação define moderado como 1–2). Validado: 3. */
  fatoresMaioresAlto: 3,
} as const;

export type Parametros = typeof PARAMETROS;
