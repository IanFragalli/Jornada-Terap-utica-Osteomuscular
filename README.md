# Jornada Terapêutica em Saúde Óssea e Muscular

Protocolo clínico navegável para **osteoporose, osteopenia e sarcopenia**: triagem, exames, plano
multidisciplinar, terapias e acompanhamento em ciclos de 3 a 12 meses.

> Ferramenta de apoio à decisão e organização. **Não substitui o julgamento clínico nem prescreve
> automaticamente.** Toda sugestão aparece como "Sugestão do sistema", com justificativa, e pode ser
> alterada pelo profissional (alterações exigem justificativa e ficam na auditoria).

## Status (ordem de implementação da especificação)

| # | Etapa | Status |
|---|-------|--------|
| 1 | Setup, autenticação e modelo de dados | ✅ |
| 2 | Cadastro de paciente e wizard de triagem com classificação de risco | ✅ |
| 3 | Módulo de exames por momento da jornada | ✅ |
| 4 | Plano terapêutico com as três abordagens e fases | ✅ |
| 5 | Módulo multidisciplinar com metas e agenda | ✅ |
| 6 | Prescrições com validações de segurança, termo de consentimento e registro de aplicações | ✅ |
| 7 | Acompanhamento com retornos, gráficos de evolução, critérios da abordagem e alertas | ✅ |
| 8 | Renovação vinculada ao ciclo anterior, plano preventivo contínuo, dashboard por status e alertas de retorno | ✅ |
| 9 | PDF do plano completo (versão paciente e versão equipe) e relatório anual consolidado | ✅ |
| 10 | Testes dos critérios de aceite e revisão de segurança clínica / LGPD ([relatório](docs/revisao-seguranca-etapa10.md)) | ✅ |

## Stack

Next.js 14 (App Router) · TypeScript · Tailwind · PostgreSQL + Prisma · NextAuth (credenciais, perfis) ·
Zod (schemas compartilhados front/back) · Vitest · Playwright.

## Rodando localmente

```bash
cp .env.example .env          # ajuste DATABASE_URL e NEXTAUTH_SECRET
npm install
npx prisma migrate dev        # cria as tabelas
npm run db:seed               # usuários de demonstração (senha: jornada123)
npm run dev
```

Usuários de demonstração: `medico@`, `nutri@`, `fisio@`, `edfisico@`, `admin@` + `jornada.local`.

## Testes

```bash
npm test                      # Vitest: triagem, exames, plano, multidisciplinar, segurança, evolução, renovação, relatórios, permissões
npx playwright test           # E2E (requer banco com seed e app rodando ou build)
```

## Onde estão as regras clínicas

- `src/lib/clinical/parametros.ts`: todos os limiares. Valores marcados **VALIDADO_CLINICO** não têm número na
  especificação e foram definidos pelo médico responsável.
- `src/lib/triage/engine.ts`: motor da triagem (função pura; roda no navegador para pré-visualização e de
  novo no servidor na gravação).
- `src/lib/clinical/exames.ts`: catálogo de exames por momento (baseline, 3, 6, 9, 12 meses).

## Relatórios em PDF

- `GET /pacientes/:id/plano/pdf?publico=paciente|equipe[&plano=:planoId]`: plano completo. A versão do
  paciente usa linguagem simples (tratamentos, o que cada profissional fará, próximas consultas, exames dos
  próximos 120 dias e sinais de alerta); a da equipe traz triagem, fases, critérios de evolução (sugestão do
  sistema), indicadores baseline → atual, alertas, metas multidisciplinares, prescrições, eventos adversos,
  retornos, exames, agenda e histórico de ciclos.
- `GET /pacientes/:id/relatorio-anual/pdf?ano=AAAA`: relatório anual consolidado (seção 9).
- Conteúdo montado por funções puras em `src/lib/relatorios/` (testadas em `tests/relatorios.test.ts`) e
  desenhado por `src/lib/pdf/relatorio-pdf.tsx`. Exportação restrita aos perfis assistenciais
  (`exportarRelatorio`) e registrada no `AuditLog` (ação `EXPORT`).

## LGPD e rastreabilidade

- Consentimento explícito obrigatório no cadastro (registrado com data).
- `AuditLog`: login, falhas e bloqueios de login, criação, alterações com motivo, divergências da sugestão,
  exportações em PDF e **log de acesso** de cada tela do prontuário (quem, quando, qual tela).
- Sessão conferida no banco a cada requisição (usuário desativado perde o acesso na hora); bloqueio
  temporário após 5 senhas erradas em 15 minutos.
- Cabeçalhos de segurança (HSTS, sem iframe, `nosniff`, `Referrer-Policy`) e prontuário fora de cache.
- Prontuário e exportação só para perfis assistenciais; o administrador cadastra pacientes, vê a lista
  (nome, idade, status) e gerencia usuários.
- Criptografia em trânsito (HTTPS) e em repouso pelo provedor do banco (Neon/Supabase). Recomendações
  pendentes em [docs/revisao-seguranca-etapa10.md](docs/revisao-seguranca-etapa10.md).
