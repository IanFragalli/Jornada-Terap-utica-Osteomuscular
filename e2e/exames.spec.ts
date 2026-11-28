import { expect, test } from "@playwright/test";
import { loginMedico, pacienteTriado } from "./helpers";

test("exames: gera momento 3 meses, registra resultado, alerta vencido e exporta PDF", async ({ page, request }) => {
  await loginMedico(page);
  const nome = `Paciente Exames ${Date.now()}`;
  const id = await pacienteTriado(page, nome);

  await page.goto(`/pacientes/${id}/exames`);
  await expect(page.getByRole("heading", { name: "Baseline" })).toBeVisible();

  // Gera os exames de 3 meses
  await page.getByRole("button", { name: "+ Solicitar exames de um momento" }).click();
  await page.getByRole("button", { name: "3 meses", exact: true }).click();
  await expect(page.getByText("Data prevista:")).toBeVisible();
  await page.getByRole("button", { name: "Solicitar exames selecionados" }).click();
  await expect(page.getByText("7 exame(s) solicitados para 3 meses.", { exact: true })).toBeVisible();
  const secao3m = page.locator("section").filter({ has: page.getByRole("heading", { name: "3 meses" }) });
  await expect(secao3m.getByText("CTX", { exact: true })).toBeVisible();

  // Exame com data prevista no passado aparece como vencido
  const linhaCalcio = secao3m.locator("div.border-t, div.py-3").filter({ hasText: "Cálcio" }).first();
  await linhaCalcio.getByRole("button", { name: "Registrar" }).click();
  await linhaCalcio.getByLabel("Data prevista").fill("2026-01-10");
  await linhaCalcio.getByRole("button", { name: "Salvar" }).click();
  await expect(linhaCalcio.getByText(/Vencido há \d+ dia/)).toBeVisible();
  await expect(page.getByText(/exame\(s\) de controle vencido/)).toBeVisible();

  // Laudado sem resultado é bloqueado; com valor é aceito e some do vencido
  await linhaCalcio.getByRole("button", { name: "Registrar" }).click();
  await linhaCalcio.getByLabel("Status").selectOption("LAUDADO");
  await linhaCalcio.getByLabel("Data do resultado").fill("2026-11-20");
  await linhaCalcio.getByRole("button", { name: "Salvar" }).click();
  await expect(linhaCalcio.getByText("Exame laudado precisa de resultado")).toBeVisible();
  await linhaCalcio.getByLabel("Cálcio total (mg/dL)").fill("9,2");
  await linhaCalcio.getByRole("button", { name: "Salvar" }).click();
  await expect(linhaCalcio.getByText("Cálcio total: 9,2 mg/dL")).toBeVisible();
  await expect(linhaCalcio.getByText(/Vencido/)).toHaveCount(0);

  // PDF
  const pdf = await page.request.get(`/pacientes/${id}/exames/pdf?momento=M3`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

  // Sem sessão o PDF não abre
  const anon = await request.get(`/pacientes/${id}/exames/pdf`, { maxRedirects: 0 });
  expect([302, 307, 401]).toContain(anon.status());
});
