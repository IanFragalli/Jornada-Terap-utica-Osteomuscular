import { expect, test } from "@playwright/test";
import { loginMedico, pacienteTriado } from "./helpers";

const diasAtras = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

test("renovação: ciclo em renovação, novo ciclo vinculado, plano preventivo e alta", async ({ page }) => {
  await loginMedico(page);
  const nome = `Paciente Renovacao ${Date.now()}`;
  const id = await pacienteTriado(page, nome); // risco moderado → Abordagem A

  // Ciclo 1: Abordagem A de 6 meses, iniciado há ~5,8 meses → termina em poucos dias
  await page.goto(`/pacientes/${id}/plano/novo`);
  await page.getByLabel("Data de início").fill(diasAtras(175));
  await page.getByRole("button", { name: "Criar plano terapêutico" }).click();
  await expect(page.getByText("Mês do plano")).toBeVisible();

  await page.goto(`/pacientes/${id}`);
  await expect(page.getByText("Em renovação", { exact: true })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Ciclos a decidir/ })).toBeVisible();
  const aDecidir = page.locator("section").filter({ has: page.getByRole("heading", { name: /Ciclos a decidir/ }) });
  await expect(aDecidir.getByRole("link", { name: nome })).toBeVisible();
  // Plano iniciado há quase 6 meses: retornos da agenda já passados aparecem como atrasados
  const atrasados = page.locator("section").filter({ has: page.getByRole("heading", { name: "Retornos atrasados" }) });
  await expect(atrasados.getByRole("link", { name: nome }).first()).toBeVisible();

  // Retorno com queda e adesão baixa → evolução desfavorável
  await page.goto(`/pacientes/${id}/acompanhamento`);
  await page.getByRole("button", { name: "+ Registrar retorno" }).click();
  await page.getByLabel("Data do retorno").fill(diasAtras(10));
  await page.getByLabel("Adesão ao plano (%)").fill("60");
  await page.getByLabel("Quedas no período").fill("1");
  await page.getByLabel("Evolução clínica").fill("Queda sem fratura, baixa adesão ao exercício.");
  await page.getByRole("button", { name: "Registrar retorno", exact: true }).click();
  await expect(page.locator("div.bg-emerald-50").filter({ hasText: "Retorno registrado." })).toBeVisible();

  // Tela de renovação: sugestão do sistema e decisão
  await page.goto(`/pacientes/${id}`);
  await page.getByRole("link", { name: "Renovação" }).click();
  await expect(page.getByRole("heading", { name: "Renovação e continuidade" })).toBeVisible();
  await expect(page.getByText("Renovação indicada")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: /Objetivos não atingidos: 0 de 1/ })).toBeVisible();
  await expect(page.getByText(/Abordagem sugerida para o novo ciclo: Abordagem B/)).toBeVisible();
  await expect(page.getByText(/escalonar de A para B/)).toBeVisible();

  // Renovar com a sugestão (B)
  await expect(page.getByRole("radio", { name: /Renovar: novo ciclo/ })).toBeChecked();
  await expect(page.getByLabel("Motivo da renovação")).toHaveValue(/Objetivos não atingidos/);
  await page.getByRole("button", { name: "Renovar: criar novo ciclo" }).click();
  await expect(page.getByText(/Versão 2/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /Abordagem B/ })).toBeVisible();

  // Comparativo com os dois ciclos; o ciclo 1 fica como renovado
  await page.goto(`/pacientes/${id}/renovacao`);
  const comparativo = page.locator("section").filter({ has: page.getByRole("heading", { name: "Comparativo de ciclos" }) });
  await expect(comparativo.getByRole("columnheader", { name: "Ciclo 1 · Abordagem A" })).toBeVisible();
  await expect(comparativo.getByRole("columnheader", { name: "Ciclo 2 · Abordagem B" })).toBeVisible();
  await expect(comparativo.getByText(/Renovado/)).toBeVisible();

  // Plano preventivo contínuo (risco moderado: consultas semestrais, DXA a cada 24 meses)
  await page.getByRole("radio", { name: /Plano preventivo contínuo/ }).check();
  await expect(page.getByLabel("Consultas", { exact: true })).toHaveValue("6");
  await expect(page.getByLabel("DXA a cada", { exact: true })).toHaveValue("24");
  await page.getByRole("button", { name: "Encerrar ciclo e iniciar plano preventivo" }).click();
  await expect(page.getByText("Informe o motivo da decisão")).toBeVisible();
  await page.getByLabel("Motivo da decisão").fill("Paciente estável, manter prevenção contínua.");
  await page.getByRole("button", { name: "Encerrar ciclo e iniciar plano preventivo" }).click();
  await expect(page.getByRole("heading", { name: "Plano preventivo contínuo em curso" })).toBeVisible();
  await expect(page.getByText(/Consultas a cada 6 meses · DXA a cada 24 meses/)).toBeVisible();

  // Exames do plano preventivo e status
  await page.goto(`/pacientes/${id}/exames`);
  await expect(page.getByRole("heading", { name: "Plano preventivo" })).toBeVisible();
  await page.goto(`/pacientes?status=PREVENTIVO`);
  await expect(page.getByRole("link", { name: nome })).toBeVisible();

  // Alta
  await page.goto(`/pacientes/${id}/renovacao`);
  await page.getByRole("button", { name: "Dar alta" }).click();
  await page.getByLabel("Motivo da alta").fill("Objetivos atingidos e paciente orientado.");
  await page.getByRole("button", { name: "Confirmar alta" }).click();
  await expect(page.getByText("Paciente com alta.", { exact: false })).toBeVisible();
  await page.goto(`/pacientes?status=ALTA`);
  await expect(page.getByRole("link", { name: nome })).toBeVisible();
});
