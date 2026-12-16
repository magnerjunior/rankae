import { expect, test } from "@playwright/test";

test("a entrada antiga leva � sele��o de rankas", async ({ page }) => {
  const rankaPicker = page.waitForRequest((request) => new URL(request.url()).pathname === "/app");
  await page.goto("/app/torneios", { waitUntil: "commit" });
  await rankaPicker;
});

test("abre a mesa do torneio sem login e exige o PIN", async ({ page }) => {
  const response = await page.goto("/torneio/operar/728fd22e-e191-42e8-879d-d1d58d792b58");
  expect(response?.status()).toBe(200);
  expect(await response?.headerValue("cache-control")).toContain("no-store");
  await expect(page.getByRole("heading", { name: "Acesso � mesa" })).toBeVisible();
  await expect(page.getByLabel("PIN de quatro n�meros")).toHaveAttribute("pattern", "[0-9]{4}");
  await expect(page.getByRole("button", { name: "Abrir controle das partidas" })).toBeVisible();
});

test("torneio com identificador inv�lido retorna 404", async ({ page }) => {
  const response = await page.goto("/torneio/identificador-invalido");
  expect(response?.status()).toBe(404);
});
