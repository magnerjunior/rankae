import { expect, test } from "@playwright/test";

test("a entrada antiga leva à seleção de rankas", async ({ page }) => {
  const rankaPicker = page.waitForRequest((request) => new URL(request.url()).pathname === "/app");
  await page.goto("/app/torneios", { waitUntil: "commit" });
  await rankaPicker;
});

test("abre a mesa do torneio sem login e exige o PIN", async ({ page }) => {
  const response = await page.goto("/torneio/operar/728fd22e-e191-42e8-879d-d1d58d792b58");
  expect(response?.status()).toBe(200);
  expect(await response?.headerValue("cache-control")).toContain("no-store");
  await expect(page.getByRole("heading", { name: "Acesso à mesa" })).toBeVisible();
  await expect(page.getByLabel("PIN de quatro números")).toHaveAttribute("pattern", "[0-9]{4}");
  await expect(page.getByRole("button", { name: "Abrir controle das partidas" })).toBeVisible();
});

test("torneio com identificador inválido retorna 404", async ({ page }) => {
  const response = await page.goto("/torneio/identificador-invalido");
  expect(response?.status()).toBe(404);
});

test("link da equipe exige credenciais e protege o painel de leitura", async ({ page, request }) => {
  const path = "/torneio/equipe/728fd22e-e191-42e8-879d-d1d58d792b58";
  const response = await request.get(path + "/snapshot");
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toContain("no-store");
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Acesso da equipe" })).toBeVisible();
  await expect(page.getByLabel("Usuário")).toBeVisible();
  await expect(page.getByLabel("PIN ou senha anterior")).toHaveAttribute("type", "password");
});
