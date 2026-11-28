import { expect, test } from "@playwright/test";
import { criarPlanoPadrao, login, loginMedico, pacienteTriado } from "./helpers";

test("multidisciplinar: intervenções com metas, medições, agenda e permissões por frente", async ({ page }) => {
  await loginMedico(page);
  const nome = `Paciente Equipe ${Date.now()}`;
  const id = await pacienteTriado(page, nome);
  await criarPlanoPadrao(page, id); // Abordagem A, 6 meses

  await page.goto(`/pacientes/${id}/multidisciplinar`);
  await expect(page.getByRole("heading", { name: "Plano multidisciplinar" })).toBeVisible();

  // Agenda gerada com o plano: 6 meses → 11 reavaliações (médico sem 270/360)
  const agenda = page.locator("section").filter({ has: page.getByRole("heading", { name: "Agenda da equipe" }) });
  await expect(agenda.locator("tbody tr")).toHaveCount(11);

  // Meta sem número na especificação precisa ser definida
  await page.getByRole("button", { name: "+ Adicionar intervenção" }).click();
  await page.getByRole("button", { name: /Suplementação de vitamina D/ }).click();
  await page.getByRole("button", { name: "Salvar intervenção" }).click();
  await expect(page.getByText("Toda meta precisa de valor-alvo numérico")).toBeVisible();
  await page.getByLabel("Valor-alvo").fill("30");
  await page.getByRole("button", { name: "Salvar intervenção" }).click();
  const nutri = page.locator("section").filter({ has: page.getByRole("heading", { name: "Nutricionista" }) });
  await expect(nutri.getByText("Meta: ≥ 30 ng/mL")).toBeVisible();

  // Intervenção do médico
  await page.getByRole("button", { name: "+ Adicionar intervenção" }).click();
  await page.getByRole("button", { name: /Coordenação geral do plano/ }).click();
  await page.getByRole("button", { name: "Salvar intervenção" }).click();
  const medico = page.locator("section").filter({ has: page.getByRole("heading", { name: "Médico ortopedista" }) });
  await expect(medico.getByText("Meta: ≥ 80 %")).toBeVisible();

  // Nutricionista: atua na própria frente, não na do médico
  await page.getByRole("button", { name: "Sair" }).click();
  await login(page, "nutri@jornada.local");
  await page.goto(`/pacientes/${id}/multidisciplinar`);
  await expect(medico.getByRole("button", { name: "Registrar medição" })).toHaveCount(0);
  await page.getByRole("button", { name: "+ Adicionar intervenção" }).click();
  await expect(page.getByRole("button", { name: /Coordenação geral do plano/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Adequação da ingestão de cálcio/ }).click();
  await page.getByLabel("Responsável").selectOption({ label: "Nutricionista Demo" });
  await page.getByRole("button", { name: "Salvar intervenção" }).click();
  const calcio = nutri.locator("div.rounded-lg").filter({ hasText: "Adequação da ingestão de cálcio" });
  await expect(calcio.getByText("Responsável: Nutricionista Demo")).toBeVisible();
  await calcio.getByRole("button", { name: "Registrar medição" }).click();
  await calcio.getByLabel("Valor de Ingestão de cálcio").fill("1100");
  await calcio.getByRole("button", { name: "Salvar" }).click();
  await expect(calcio.getByText("Meta atingida")).toBeVisible();

  // Agenda: nutricionista marca a reavaliação de 30 dias como realizada
  const linhaNutri30 = agenda.locator("tbody tr").filter({ hasText: "Reavaliação nutricional" }).first();
  await linhaNutri30.getByRole("button", { name: "Atualizar" }).click();
  await linhaNutri30.getByLabel("Status do agendamento").selectOption("REALIZADO");
  await linhaNutri30.getByRole("button", { name: "Salvar" }).click();
  await expect(linhaNutri30.getByText("Realizado")).toBeVisible();
  const linhaMedico = agenda.locator("tbody tr").filter({ hasText: "Reavaliação médica" }).first();
  await expect(linhaMedico.getByRole("button", { name: "Atualizar" })).toHaveCount(0);

  // Agenda geral filtra pela frente do profissional logado
  await page.goto("/agenda");
  await expect(page.getByRole("heading", { name: "Agenda compartilhada" })).toBeVisible();
});
