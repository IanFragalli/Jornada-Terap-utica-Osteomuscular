import { expect, test } from "@playwright/test";
import { loginMedico, pacienteTriado } from "./helpers";

test("plano: cria Abordagem A de 6 meses a partir da triagem, com fases e exames de controle", async ({ page }) => {
  await loginMedico(page);
  const nome = `Paciente Plano ${Date.now()}`;
  const id = await pacienteTriado(page, nome); // 68 anos → risco moderado → Abordagem A

  await page.getByRole("link", { name: "Criar plano terapêutico" }).click();
  await expect(page.getByRole("heading", { name: "Novo plano terapêutico" })).toBeVisible();
  await expect(page.getByText("(definida na triagem)")).toBeVisible();

  // Trocar de abordagem exige justificativa
  await page.getByRole("radio", { name: /Abordagem B/ }).check();
  await page.getByRole("button", { name: "Criar plano terapêutico" }).click();
  await expect(page.getByText(/Justifique a escolha da abordagem B/)).toBeVisible();
  await page.getByRole("radio", { name: /Abordagem A/ }).check();

  await expect(page.getByLabel("Duração (3 a 6 meses)")).toHaveValue("6");
  await expect(page.getByText("Fase 3 · Manutenção (meses 4–6)")).toBeVisible();
  await page.getByRole("button", { name: "Criar plano terapêutico" }).click();

  await expect(page.getByRole("heading", { name: /Abordagem A — Preventiva-estrutural/ })).toBeVisible();
  await expect(page.getByText("Fase 1 · Estruturação").first()).toBeVisible();
  await expect(page.getByText("1 de 6")).toBeVisible();
  const exames = page.locator("section").filter({ has: page.getByRole("heading", { name: "Exames do plano" }) });
  await expect(exames.getByRole("cell", { name: "3 meses" })).toBeVisible();
  await expect(exames.getByRole("cell", { name: "6 meses" })).toBeVisible();
  await expect(exames.getByRole("cell", { name: "9 meses" })).toHaveCount(0);

  // Avaliar critério
  const salvo = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/plano"));
  await page.getByLabel("Avaliação do critério").first().selectOption("ATINGIDO");
  await salvo;
  await page.reload();
  await expect(page.getByLabel("Avaliação do critério").first()).toHaveValue("ATINGIDO");

  // Suspender exige motivo
  await page.getByRole("button", { name: "Suspender" }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Informe o motivo")).toBeVisible();
  await page.getByLabel("Motivo").fill("Internação por pneumonia");
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Suspenso", { exact: true })).toBeVisible();

  await page.goto(`/pacientes/${id}`);
  await expect(page.getByRole("link", { name: "Criar plano terapêutico" })).toBeVisible();
});
