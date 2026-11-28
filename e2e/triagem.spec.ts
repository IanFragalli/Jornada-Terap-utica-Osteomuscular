import { expect, test } from "@playwright/test";

// Requer banco com seed (npm run db:seed).
test("médico cadastra paciente com fratura recente e a triagem sugere risco muito alto / abordagem C", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("medico@jornada.local");
  await page.getByLabel("Senha").fill("jornada123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  await page.goto("/pacientes/novo");
  const nome = `Paciente E2E ${Date.now()}`;
  await page.locator("input").first().fill(nome);
  await page.locator('input[type="date"]').first().fill("1955-03-10");
  await page.getByText("Peso (kg)").locator("..").locator("input").fill("58");
  await page.getByText("Altura (cm)").locator("..").locator("input").fill("158");
  await page.getByRole("button", { name: "+ Adicionar fratura" }).click();
  await page.getByPlaceholder("Ex.: rádio distal, vértebra T12").fill("Rádio distal");
  const recente = new Date();
  recente.setMonth(recente.getMonth() - 8);
  await page.locator('input[type="date"]').nth(2).fill(recente.toISOString().slice(0, 10));
  await page.getByText("O paciente consentiu").click();
  await page.getByRole("button", { name: "Salvar e iniciar triagem" }).click();

  await expect(page.getByRole("heading", { name: "Triagem clínica" })).toBeVisible();
  await page.getByRole("button", { name: "Avançar" }).click(); // → etapa 2
  await page.getByRole("button", { name: "Avançar" }).click(); // → etapa 3
  await page.getByText("Força de preensão palmar (kg)").first().locator("..").locator("input").fill("14");
  await page.getByRole("button", { name: "Avançar" }).click(); // → etapa 4
  await expect(page.getByText("Fratura por fragilidade recente").first()).toBeVisible();
  await page.getByRole("button", { name: "Avançar" }).click(); // → etapa 5
  await expect(page.getByText("Abordagem C — Intensiva e monitorada (9 a 12 meses)").first()).toBeVisible();
  await page.getByRole("button", { name: "Registrar triagem e solicitar exames" }).click();

  await expect(page.getByRole("heading", { name: nome })).toBeVisible();
  await expect(page.getByText("Risco muito alto").first()).toBeVisible();
  await expect(page.getByText("Estradiol")).toBeVisible();
  await expect(page.getByText("Testosterona total e livre")).toHaveCount(0);
});
