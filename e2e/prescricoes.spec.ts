import { expect, test, type Page } from "@playwright/test";
import { criarPlanoPadrao, loginMedico, pacienteTriado } from "./helpers";

/** Registra o resultado de um exame do baseline na tela de exames. */
async function laudar(page: Page, id: string, nomeExame: string, campos: Record<string, string>, motivo?: string) {
  await page.goto(`/pacientes/${id}/exames`);
  const baseline = page.locator("section").filter({ has: page.getByRole("heading", { name: "Baseline" }) });
  const linha = baseline.locator("div.border-t, div.py-3").filter({ hasText: nomeExame }).first();
  await linha.getByRole("button", { name: /^(Registrar|Editar)$/ }).click();
  await linha.getByLabel("Status").selectOption("LAUDADO");
  await linha.getByLabel("Data do resultado").fill(new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)); // dentro da validade de 90 dias
  for (const [rotulo, valor] of Object.entries(campos)) await linha.getByLabel(rotulo, { exact: true }).fill(valor);
  if (motivo) await linha.getByLabel(/Motivo da alteração/).fill(motivo);
  await linha.getByRole("button", { name: "Salvar" }).click();
  await expect(linha.getByRole("button", { name: "Editar" })).toBeVisible();
}

async function abrirNovaInjetavel(page: Page, id: string) {
  await page.goto(`/pacientes/${id}/prescricoes/nova`);
  await page.getByLabel("Via").selectOption("INJETAVEL");
  await page.getByLabel("Classe").selectOption("ANTIRREABSORTIVA");
}

test("prescrições: bloqueios de segurança, termo de consentimento e registro de aplicação", async ({ page }) => {
  await loginMedico(page);
  const nome = `Paciente Prescricao ${Date.now()}`;
  const id = await pacienteTriado(page, nome);
  await criarPlanoPadrao(page, id);

  // Sem resultados laudados: bloqueado
  await abrirNovaInjetavel(page, id);
  await expect(page.getByText("Sem resultado laudado de Cálcio total").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bloqueada pelas regras de segurança" })).toBeDisabled();

  // Hipocalcemia bloqueia
  await laudar(page, id, "Cálcio total e iônico", { "Cálcio total (mg/dL)": "8,2" });
  await laudar(page, id, "25-OH-vitamina D", { "25-OH-vitamina D (ng/mL)": "30" });
  await laudar(page, id, "Creatinina + TFGe", { "Creatinina (mg/dL)": "0,9", "TFGe (CKD-EPI) (mL/min/1,73m²)": "70" });
  await abrirNovaInjetavel(page, id);
  await expect(page.getByText(/Cálcio sérico 8,2 mg\/dL < 8,5/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bloqueada pelas regras de segurança" })).toBeDisabled();

  // Corrigido: liberado
  await laudar(page, id, "Cálcio total e iônico", { "Cálcio total (mg/dL)": "9,2" }, "Nova dosagem após reposição");
  await abrirNovaInjetavel(page, id);
  await expect(page.getByText("Nenhum bloqueio pelas regras de segurança.")).toBeVisible();
  await page.getByRole("textbox", { name: "Princípio ativo" }).fill("Denosumabe");
  await page.getByRole("textbox", { name: "Dose", exact: true }).fill("60 mg");
  await page.getByLabel("Periodicidade / intervalo").fill("A cada 6 meses");
  await page.getByRole("textbox", { name: "Duração", exact: true }).fill("12 meses");
  await page.getByRole("textbox", { name: "Indicação", exact: true }).fill("Osteoporose pós-menopausa com alto risco de fratura");

  // Contraindicações precisam ser verificadas
  await page.getByRole("button", { name: "Registrar prescrição" }).click();
  await expect(page.getByText(/contraindica/i).last()).toBeVisible();
  for (const cb of await page.locator("section").filter({ has: page.getByRole("heading", { name: "Contraindicações verificadas" }) }).getByRole("checkbox").all()) await cb.check();
  await page.getByLabel("Riscos e possíveis eventos adversos informados ao paciente").fill("Hipocalcemia, osteonecrose de mandíbula, fratura atípica, efeito rebote se interromper.");
  await page.getByLabel("Orientações ao paciente (vão no PDF)").fill("Manter cálcio e vitamina D. Não interromper sem falar com o médico.");
  const alerta = page.getByText("Li os alertas");
  if (await alerta.isVisible()) await alerta.click();
  await page.getByRole("button", { name: "Registrar prescrição" }).click();

  // Aguardando termo: aplicação ainda não liberada
  await expect(page.getByRole("heading", { name: "Prescrições" })).toBeVisible();
  const cartao = page.locator("div.card").filter({ hasText: "Denosumabe" }).first();
  await expect(cartao.getByText("Aguardando termo")).toBeVisible();
  await expect(cartao.getByRole("button", { name: "Registrar aplicação" })).toHaveCount(0);

  // PDFs do termo e das orientações
  for (const doc of ["termo", "orientacoes"]) {
    const href = await cartao.getByRole("link", { name: doc === "termo" ? /Termo/ : /Orientações/ }).getAttribute("href");
    expect(href).toContain(`doc=${doc}`);
    const pdf = await page.request.get(href!);
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  }

  // Termo registrado libera a aplicação
  await cartao.getByRole("button", { name: "Registrar termo assinado" }).click();
  await cartao.getByRole("button", { name: "Confirmar termo assinado" }).click();
  await expect(cartao.getByText("Ativa", { exact: true })).toBeVisible();

  // Aplicação exige lote e local
  await cartao.getByRole("button", { name: "Registrar aplicação" }).click();
  await cartao.getByRole("button", { name: "Registrar", exact: true }).click();
  await expect(cartao.getByText("Informe lote e local de aplicação")).toBeVisible();
  await cartao.getByLabel("Lote").fill("LT-2026-11");
  await cartao.getByLabel("Local de aplicação").fill("Abdome, quadrante inferior direito");
  await cartao.getByRole("button", { name: "Registrar", exact: true }).click();
  await expect(cartao.getByText(/LT-2026-11/)).toBeVisible();
});
