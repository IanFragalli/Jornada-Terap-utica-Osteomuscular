import { expect, test } from "@playwright/test";
import { criarPlanoPadrao, loginMedico, pacienteTriado } from "./helpers";

// Regressão (revisão da etapa 10): o resultado digitado na tela de exames precisa
// chegar à evolução, à renovação e aos relatórios (formato { valores, laudo }).
test("resultado lançado na tela de exames alimenta o gráfico de evolução", async ({ page }) => {
  await loginMedico(page);
  const id = await pacienteTriado(page, `Paciente Integracao ${Date.now()}`);
  await criarPlanoPadrao(page, id);
  const hoje = new Date().toISOString().slice(0, 10);

  await page.goto(`/pacientes/${id}/exames`);
  const secao3m = page.locator("section").filter({ has: page.getByRole("heading", { name: "3 meses" }) });
  const linhaCtx = secao3m.locator("div.border-t, div.py-3").filter({ hasText: "CTX" }).first();
  await linhaCtx.getByRole("button", { name: "Registrar" }).click();
  await linhaCtx.getByLabel("Status").selectOption("LAUDADO");
  await linhaCtx.getByLabel("Data do resultado").fill(hoje);
  await linhaCtx.getByLabel("CTX (pg/mL)").fill("410");
  await linhaCtx.getByRole("button", { name: "Salvar" }).click();
  await expect(linhaCtx.getByText("CTX: 410 pg/mL")).toBeVisible();

  await page.goto(`/pacientes/${id}/acompanhamento`);
  await expect(page.getByRole("figure", { name: "CTX" })).toBeVisible();
  await expect(page.getByText(/Ainda sem registros:.*\bCTX\b/)).toHaveCount(0);
});
