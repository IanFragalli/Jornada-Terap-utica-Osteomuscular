import { expect, test, type Page } from "@playwright/test";
import { loginMedico, pacienteTriado } from "./helpers";

const diasAtras = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

async function registrar(page: Page, campos: { data: string; adesao: string; quedas?: string; preensao?: string; tug?: string; evolucao: string; fratura?: string }) {
  await page.getByRole("button", { name: "+ Registrar retorno" }).click();
  await page.getByLabel("Data do retorno").fill(campos.data);
  await page.getByLabel("Adesão ao plano (%)").fill(campos.adesao);
  if (campos.quedas) await page.getByLabel("Quedas no período").fill(campos.quedas);
  if (campos.preensao) await page.getByLabel("Preensão palmar (kg)").fill(campos.preensao);
  if (campos.tug) await page.getByLabel("TUG (s)").fill(campos.tug);
  if (campos.fratura) {
    await page.getByText("Nova fratura no período").click();
    await page.getByLabel("Local da fratura").fill(campos.fratura);
  }
  await page.getByLabel("Evolução clínica").fill(campos.evolucao);
  await page.getByRole("button", { name: "Registrar retorno", exact: true }).click();
  await expect(page.getByText("Retorno registrado.", { exact: false }).and(page.locator("div.bg-emerald-50"))).toBeVisible();
}

test("acompanhamento: retornos alimentam gráficos, critérios e alertas", async ({ page }) => {
  await loginMedico(page);
  const id = await pacienteTriado(page, `Paciente Acompanhamento ${Date.now()}`);
  // Plano iniciado há 60 dias, para registrar retornos ao longo dele
  await page.goto(`/pacientes/${id}/plano/novo`);
  await page.getByLabel("Data de início").fill(diasAtras(60));
  await page.getByRole("button", { name: "Criar plano terapêutico" }).click();
  await expect(page.getByText("Mês do plano")).toBeVisible();

  await page.goto(`/pacientes/${id}`);
  await page.getByRole("link", { name: "Acompanhamento" }).click();
  await expect(page.getByRole("heading", { name: "Acompanhamento" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Critérios de evolução da Abordagem A/ })).toBeVisible();
  await expect(page.getByText(/Plano iniciado há mais de 30 dias sem nenhum retorno/)).toBeVisible();

  // Validação: evolução clínica obrigatória
  await page.getByRole("button", { name: "+ Registrar retorno" }).click();
  await page.getByLabel("Adesão ao plano (%)").fill("90");
  await page.getByRole("button", { name: "Registrar retorno", exact: true }).click();
  await expect(page.getByText("Descreva a evolução clínica")).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();

  // Retorno 1 (há 40 dias): adesão abaixo da meta
  await registrar(page, { data: diasAtras(40), adesao: "70", preensao: "22", tug: "11", evolucao: "Boa tolerância ao exercício, esquece suplemento." });
  await expect(page.getByText(/Atenção: Adesão abaixo de 80%/)).toBeVisible();
  await expect(page.getByText(/Adesão de 70% no último retorno/)).toBeVisible();
  await expect(page.getByText(/Plano iniciado há mais de 30 dias/)).toHaveCount(0);

  // Retorno 2 (ontem): melhora funcional, mas queda com nova fratura
  await registrar(page, { data: diasAtras(1), adesao: "85", quedas: "1", preensao: "26", tug: "9", evolucao: "Queda em casa com fratura de punho.", fratura: "Rádio distal" });
  await expect(page.getByText(/Nova fratura registrada em .* \(Rádio distal\)/)).toBeVisible();
  await expect(page.getByText(/1 queda\(s\) no período do último retorno/)).toBeVisible();
  await expect(page.getByText(/1 queda\(s\) · nova fratura \(Rádio distal\)/)).toBeVisible();

  // Gráfico de preensão com tabela acessível
  const preensao = page.getByRole("figure", { name: "Força de preensão palmar" });
  await expect(preensao.getByText("22 → 26 kg")).toBeVisible();
  await expect(preensao.getByText("Melhora")).toBeVisible();
  await preensao.getByRole("button", { name: "Ver tabela" }).click();
  await expect(preensao.getByRole("cell", { name: "Retorno" })).toHaveCount(2);

  // Critérios da Abordagem A
  const criterios = page.locator("section").filter({ has: page.getByRole("heading", { name: /Critérios de evolução/ }) });
  await expect(criterios.locator("li").filter({ hasText: "Melhora funcional" }).getByText(/(^|\s)Atingido$/)).toBeVisible();
  await expect(criterios.locator("li").filter({ hasText: "Ausência de quedas" }).getByText("Não atingido")).toBeVisible();

  // A fratura entrou no histórico do paciente
  await page.goto(`/pacientes/${id}`);
  await expect(page.getByText(/Rádio distal/).first()).toBeVisible();
});
