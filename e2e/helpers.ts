import { expect, type Page } from "@playwright/test";

export async function loginMedico(page: Page) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("medico@jornada.local");
  await page.getByLabel("Senha").fill("jornada123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

/** Cadastra um paciente simples e registra a triagem com as sugestões padrão. Retorna o id. */
export async function pacienteTriado(page: Page, nome: string): Promise<string> {
  await page.goto("/pacientes/novo");
  await page.locator("input").first().fill(nome);
  await page.locator('input[type="date"]').first().fill("1958-05-20");
  await page.getByText("Peso (kg)").locator("..").locator("input").fill("62");
  await page.getByText("Altura (cm)").locator("..").locator("input").fill("160");
  await page.getByText("O paciente consentiu").click();
  await page.getByRole("button", { name: "Salvar e iniciar triagem" }).click();
  await expect(page.getByRole("heading", { name: "Triagem clínica" })).toBeVisible();
  const id = page.url().split("/pacientes/")[1].split("/")[0];
  await page.getByRole("button", { name: /Etapa 5/ }).click();
  await page.getByRole("button", { name: "Registrar triagem e solicitar exames" }).click();
  await expect(page.getByRole("heading", { name: nome })).toBeVisible();
  return id;
}

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("jornada123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

/** Cria o plano com a abordagem e duração sugeridas (paciente já triado, na página do paciente). */
export async function criarPlanoPadrao(page: Page, id: string) {
  await page.goto(`/pacientes/${id}/plano/novo`);
  await page.getByRole("button", { name: "Criar plano terapêutico" }).click();
  await expect(page.getByText("Mês do plano")).toBeVisible();
}
