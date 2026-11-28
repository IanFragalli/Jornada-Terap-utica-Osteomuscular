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
| 9–10 | Relatórios PDF, testes e revisão de segurança | ⏳ |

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
npm test                      # Vitest: motor de triagem e geração de exames
npx playwright test           # E2E (requer banco com seed e app rodando ou build)
```

## Onde estão as regras clínicas

- `src/lib/clinical/parametros.ts`: todos os limiares. Valores marcados **VALIDADO_CLINICO** não têm número na
  especificação e foram definidos pelo médico responsável.
- `src/lib/triage/engine.ts`: motor da triagem (função pura; roda no navegador para pré-visualização e de
  novo no servidor na gravação).
- `src/lib/clinical/exames.ts`: catálogo de exames por momento (baseline, 3, 6, 9, 12 meses).

## LGPD e rastreabilidade

- Consentimento explícito obrigatório no cadastro (registrado com data).
- `AuditLog`: login, criação, visualização de prontuário e divergências da sugestão (quem, quando, por quê).
- Criptografia em trânsito (HTTPS na Vercel) e em repouso (Neon/Supabase). Criptografia por campo fica
  para a revisão de segurança (etapa 10).
