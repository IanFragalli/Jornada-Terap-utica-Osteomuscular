import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { criarPlanoPadrao, login, loginMedico, pacienteTriado } from "./helpers";

test("exportação em PDF: plano (paciente e equipe) e relatório anual, com permissão e auditoria", async ({ page, browser }) => {
  await loginMedico(page);
  const nome = `Paciente PDF ${Date.now()}`;
  const id = await pacienteTriado(page, nome);

  // Sem plano: só o relatório anual
  await page.goto(`/pacientes/${id}`);
  const area = page.locator("section").filter({ has: page.getByRole("heading", { name: "Documentos e relatórios" }) });
  await expect(area.getByText("O PDF do plano fica disponível depois")).toBeVisible();
  expect((await page.request.get(`/pacientes/${id}/plano/pdf?publico=paciente`)).status()).toBe(404);

  await criarPlanoPadrao(page, id);
  await page.goto(`/pacientes/${id}`);
  for (const nomeLink of ["PDF do plano · versão paciente", "PDF do plano · versão equipe"]) {
    const href = await area.getByRole("link", { name: nomeLink }).getAttribute("href");
    const r = await page.request.get(href!);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toBe("application/pdf");
    expect((await r.body()).subarray(0, 4).toString()).toBe("%PDF");
  }

  // Relatório anual pelo seletor de ano (abre em nova aba)
  const [aba] = await Promise.all([page.waitForEvent("popup"), area.getByRole("button", { name: "Gerar relatório anual" }).click()]);
  await aba.waitForLoadState();
  expect(aba.url()).toContain(`/pacientes/${id}/relatorio-anual/pdf?ano=${new Date().getUTCFullYear()}`);
  const anual = await page.request.get(`/pacientes/${id}/relatorio-anual/pdf?ano=${new Date().getUTCFullYear()}`);
  expect(anual.headers()["content-type"]).toBe("application/pdf");

  // Cada exportação fica na trilha de auditoria (quem, quando, qual documento)
  const db = new PrismaClient();
  const plano = await db.carePlan.findFirstOrThrow({ where: { patientId: id } });
  const logs = await db.auditLog.findMany({ where: { acao: "EXPORT", entidadeId: { in: [plano.id, id] } } });
  await db.$disconnect();
  const docs = logs.map((l) => `${(l.dados as { documento: string }).documento}:${(l.dados as { publico?: string }).publico ?? ""}`);
  expect(docs).toEqual(expect.arrayContaining(["plano:paciente", "plano:equipe", "relatorio-anual:"]));
  expect(logs.every((l) => !!l.userId)).toBe(true);

  // Parâmetros inválidos
  expect((await page.request.get(`/pacientes/${id}/plano/pdf?publico=todos`)).status()).toBe(400);
  expect((await page.request.get(`/pacientes/${id}/relatorio-anual/pdf?ano=1990`)).status()).toBe(400);

  // Link também na tela do plano
  await page.goto(`/pacientes/${id}/plano`);
  await expect(page.getByRole("link", { name: "PDF equipe" })).toBeVisible();

  // Administrador não exporta prontuário (LGPD: só perfis assistenciais)
  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  await login(admin, "admin@jornada.local");
  expect((await admin.request.get(`/pacientes/${id}/plano/pdf?publico=equipe`)).status()).toBe(403);
  await admin.goto(`/pacientes/${id}`);
  await expect(admin.getByRole("heading", { name: "Documentos e relatórios" })).toHaveCount(0);
  await ctx.close();

  // Sem sessão: redirecionado ao login pelo middleware
  const anon = await browser.newContext();
  const r = await anon.request.get(`/pacientes/${id}/plano/pdf?publico=equipe`, { maxRedirects: 0 });
  expect([302, 307]).toContain(r.status());
  await anon.close();
});
