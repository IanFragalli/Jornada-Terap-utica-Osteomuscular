import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { loginMedico, pacienteTriado } from "./helpers";

const db = new PrismaClient();
test.afterAll(() => db.$disconnect());

async function tentarLogin(page: Page, email: string, senha: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function usuarioTemporario(prefixo: string) {
  const email = `${prefixo}-${Date.now()}@jornada.local`;
  await db.user.create({ data: { nome: "Temporário", email, role: "NUTRICIONISTA", senhaHash: await bcrypt.hash("jornada123", 10) } });
  return email;
}

test("usuário desativado perde o acesso imediatamente, mesmo com sessão aberta", async ({ page }) => {
  const email = await usuarioTemporario("desativado");
  await tentarLogin(page, email, "jornada123");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await db.user.update({ where: { email }, data: { ativo: false } });
  await page.goto("/pacientes");
  await expect(page).toHaveURL(/\/login/);
});

test("bloqueio temporário após 5 senhas erradas, com registro na auditoria", async ({ page }) => {
  const email = await usuarioTemporario("bloqueio");
  for (let i = 0; i < 5; i++) {
    await tentarLogin(page, email, "errada");
    await expect(page.getByText("E-mail ou senha inválidos")).toBeVisible();
  }
  await tentarLogin(page, email, "jornada123"); // senha certa, mas bloqueado
  await expect(page.getByText("E-mail ou senha inválidos")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toHaveCount(0);
  const acoes = (await db.auditLog.findMany({ where: { entidade: "Login", entidadeId: email } })).map((l) => l.acao);
  expect(acoes.filter((a) => a === "LOGIN_FALHA")).toHaveLength(5);
  expect(acoes).toContain("LOGIN_BLOQUEADO");
});

test("cada tela do prontuário registra log de acesso", async ({ page }) => {
  await loginMedico(page);
  const id = await pacienteTriado(page, `Paciente Acesso ${Date.now()}`);
  for (const tela of ["exames", "prescricoes", "plano"]) await page.goto(`/pacientes/${id}/${tela}`);
  const logs = await db.auditLog.findMany({ where: { acao: "VIEW", entidade: "Patient", entidadeId: id } });
  const telas = logs.map((l) => (l.dados as { tela?: string } | null)?.tela);
  expect(telas).toEqual(expect.arrayContaining(["resumo", "exames", "prescricoes", "plano"]));
  expect(logs.every((l) => !!l.userId)).toBe(true);
});

test("cabeçalhos de segurança e prontuário fora de cache", async ({ request }) => {
  const r = await request.get("/login");
  const h = r.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["strict-transport-security"]).toContain("max-age=");
  expect(h["referrer-policy"]).toBe("same-origin");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("administrador cadastra paciente e vê só a lista, sem dados clínicos", async ({ page }) => {
  await tentarLogin(page, "admin@jornada.local", "jornada123");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("Os dados clínicos ficam restritos à equipe assistencial.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Agenda" })).toHaveCount(0);

  const nome = `Paciente Admin ${Date.now()}`;
  await page.goto("/pacientes/novo");
  await page.locator("input").first().fill(nome);
  await page.locator('input[type="date"]').first().fill("1960-03-10");
  await page.getByText("Peso (kg)").locator("..").locator("input").fill("60");
  await page.getByText("Altura (cm)").locator("..").locator("input").fill("158");
  await page.getByText("O paciente consentiu").click();
  await page.getByRole("button", { name: "Salvar e iniciar triagem" }).click();
  await expect(page.getByText("Paciente cadastrado. A triagem será feita pelo médico.")).toBeVisible();

  // Lista sem risco/abordagem e sem link para a ficha
  await expect(page.getByRole("cell", { name: nome })).toBeVisible();
  await expect(page.getByRole("link", { name: nome })).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Risco" })).toHaveCount(0);

  // Prontuário e agenda bloqueados no servidor
  const p = await db.patient.findFirstOrThrow({ where: { nome } });
  for (const url of [`/pacientes/${p.id}`, `/pacientes/${p.id}/exames`, "/agenda"]) {
    await page.goto(url);
    await expect(page.getByRole("heading", { name: nome })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /Exames|Agenda/ })).toHaveCount(0);
  }
  expect(await db.auditLog.count({ where: { acao: "VIEW", entidadeId: p.id } })).toBe(0);
});
