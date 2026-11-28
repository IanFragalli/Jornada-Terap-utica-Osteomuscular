# Revisão de segurança clínica e LGPD (etapa 10)

Data: 28/11/2026 · Escopo: todo o código até a etapa 9 (PRs #1 a #10).

## 1. Critérios de aceite (seção 12)

| Critério | Situação | Onde está testado |
|---|---|---|
| Triagem classifica corretamente os quatro níveis de risco | Atende | `tests/triagem.test.ts` (16 casos de classificação + limiares), `e2e/triagem.spec.ts` |
| Exames gerados automaticamente por momento da jornada | Atende | `tests/exames.test.ts`, `e2e/exames.spec.ts`, `e2e/plano.spec.ts` |
| Plano multidisciplinar gera metas mensuráveis por profissional | Atende | `tests/multidisciplinar.test.ts`, `e2e/multidisciplinar.spec.ts` |
| Prescrições bloqueiam com exames obrigatórios vencidos | Atende | `tests/seguranca.test.ts`, `e2e/prescricoes.spec.ts` |
| Três abordagens selecionáveis com fases e critérios de evolução | Atende | `tests/plano.test.ts`, `tests/evolucao.test.ts`, `e2e/plano.spec.ts` |
| Renovação cria novo ciclo vinculado ao anterior sem perder histórico | Atende | `tests/renovacao.test.ts`, `e2e/renovacao.spec.ts` |
| Exportação em PDF do plano completo e orientações ao paciente | Atende | `tests/relatorios.test.ts`, `e2e/relatorios.spec.ts`, `e2e/prescricoes.spec.ts` |
| Regras clínicas de segurança implementadas como validações | Atende (ver seção 2) | `tests/seguranca.test.ts`, `tests/multidisciplinar.test.ts` |
| Testes automatizados cobrem triagem, exames e renovação | Atende | 114 testes unitários + 14 E2E |

## 2. Regras de segurança da seção 11

Todas são reavaliadas no servidor com dados lidos do banco (o navegador só mostra a prévia).

| Regra | Tipo | Implementação | Teste |
|---|---|---|---|
| Antirreabsortiva com cálcio < 8,5 mg/dL ou 25-OH-D < 20 ng/mL | Bloqueio | `avaliarSegurancaExames` (prescrição e cada aplicação) | `seguranca.test.ts` |
| Antirreabsortiva com TFGe < 30 (exceto indicação específica) | Bloqueio superável com justificativa registrada | idem | `seguranca.test.ts` |
| Proteína < 0,8 g/kg/dia em sarcopenia | Alerta | `alertaProteina` ao registrar medição | `multidisciplinar.test.ts` |
| Fratura prévia sem terapia farmacológica | Alerta | `alertasPaciente` (ficha do paciente e prescrições) | `seguranca.test.ts` |
| DXA ausente há 24 meses em alto risco | Alerta | idem | `seguranca.test.ts` |
| Interação da suplementação de cálcio | Alerta (lista VALIDADO_CLINICO) | idem | `seguranca.test.ts` |
| Termo de consentimento antes de injetável/venosa | Bloqueio da aplicação e da ativação | `registrarConsentimento` / `registrarAdministracao` | `seguranca.test.ts`, `e2e/prescricoes.spec.ts` |
| Exame obrigatório vencido (seção 7) | Bloqueio | validade de 90 dias (VALIDADO_CLINICO) | `seguranca.test.ts` |

## 3. Achados e correções desta revisão

1. **Clínico, alta prioridade: resultados digitados não chegavam à evolução.** A tela de exames grava o resultado como `{ valores, laudo }`, mas os gráficos de acompanhamento, os critérios de evolução, a tela de renovação e os relatórios liam os valores direto da raiz. Na prática, DMO, T-score, CTX, P1NP, vitamina D e massa muscular lançados pela interface não apareciam nos gráficos nem contavam nos critérios. Os bloqueios de prescrição não foram afetados (já liam o formato certo). Correção: função única `valoresResultado` usada por todos os módulos, aceitando também o formato antigo. Teste de regressão `e2e/integracao-exames.spec.ts`, confirmado falhando antes da correção.
2. **LGPD: log de acesso incompleto.** Só o resumo do paciente registrava visualização. Agora todas as telas do prontuário (exames, plano, prescrições, acompanhamento, multidisciplinar, renovação, triagem) gravam quem abriu qual tela, e as exportações em PDF gravam `EXPORT`.
3. **Usuário desativado continuava com acesso** até o fim do turno de 8 h. Agora a sessão é conferida no banco a cada requisição: desativação e troca de perfil valem na hora.
4. **Sem proteção contra tentativa de senha.** Bloqueio temporário após 5 falhas em 15 minutos, contadas desde o último acesso bem-sucedido. Falhas e bloqueios ficam na auditoria (`LOGIN_FALHA`, `LOGIN_BLOQUEADO`).
5. **Cabeçalhos HTTP de segurança**: HSTS, bloqueio de iframe, `nosniff`, `Referrer-Policy: same-origin` (as URLs têm ids de paciente) e prontuário com `Cache-Control: private, no-store`.
6. **PDFs de solicitação de exames, termo e orientações** podiam ser exportados pelo administrador. Passaram a exigir a permissão `exportarRelatorio` (perfis assistenciais).
7. **Alertas da seção 11 só apareciam na tela de prescrições.** Agora também aparecem na ficha do paciente.
8. **Administrador sem acesso ao prontuário** (decisão do médico responsável em 28/11/2026). O admin cadastra pacientes, vê a lista só com nome, idade e status da jornada (sem risco, abordagem nem link para a ficha) e gerencia usuários. Ficha, telas clínicas, agenda, indicadores do dashboard e PDFs ficam bloqueados no servidor. Após o cadastro, o admin volta à lista e a triagem fica com o médico.

## 4. Decisões pendentes

- ~~Administrador vendo o prontuário~~: decidido e implementado (item 8 acima).
- ~~Itens da etapa 9~~: sinais de alerta da versão do paciente e janela de 120 dias validados em 28/11/2026 (VALIDADO_CLINICO).

## 5. Fora do escopo do código, recomendado antes de produção

- **Criptografia em repouso**: usar banco gerenciado com criptografia de disco (Neon e Supabase usam AES-256) e backups criptografados. Criptografia por campo não foi implementada; se exigida, priorizar textos livres (evolução clínica, laudos).
- **Tela de gestão de usuários** (a permissão `gerenciarUsuarios` existe, a tela não): hoje a desativação é feita no banco.
- **Vínculo paciente e equipe**: qualquer profissional ativo acessa qualquer paciente, adequado a uma clínica única; para várias unidades, restringir por equipe.
- **Direitos do titular (LGPD art. 18)**: exportação completa dos dados do paciente e fluxo de revogação de consentimento.
- **Integração com prontuário eletrônico e laboratório**: o modelo já é estruturado; o caminho natural é mapear para FHIR (Patient, Observation, MedicationRequest, CarePlan) e receber resultados de laboratório direto em `ExamOrder.resultado` no formato `{ valores, laudo }`.
