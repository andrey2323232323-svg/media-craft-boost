import assert from "node:assert/strict";
import { chromium, request, expect } from "@playwright/test";

const local = process.argv[2] === "--local";
const server = local ? await (await import("vite")).preview({ preview: { host: "127.0.0.1", port: 4185, strictPort: true } }) : null;
const baseURL = local ? "http://127.0.0.1:4185" : process.argv[2] || "https://manchesterdigital.ru";
const api = await request.newContext({ baseURL, timeout: 30000 });
let browser;
try {
  let baseline;
  for (const agent of ["Mozilla/5.0", "Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)", "Googlebot/2.1 (+http://www.google.com/bot.html)"]) {
    const response = await api.get("/", { headers: { "User-Agent": agent } });
    assert.equal(response.status(), 200);
    assert.ok(!/noindex/i.test(response.headers()["x-robots-tag"] || ""));
    const html = await response.text();
    for (const section of ["services", "cases", "team", "contact"]) assert.ok(html.includes(`id="${section}"`));
    assert.ok(html.includes("info@manchesterdigital.ru"));
    if (baseline) assert.equal(html, baseline, "Robots must receive the same content as visitors");
    baseline = html;
    console.log(`PASS HTML: ${agent}`);
  }
  const robots = await api.get("/robots.txt");
  assert.equal(robots.status(), 200);
  assert.match(await robots.text(), /Sitemap: https:\/\/manchesterdigital.ru\/sitemap.xml/);
  const sitemap = await api.get("/sitemap.xml");
  assert.equal(sitemap.status(), 200);
  assert.match(await sitemap.text(), /<loc>https:\/\/manchesterdigital.ru\/<\/loc>/);
  console.log("PASS robots.txt and sitemap.xml");

  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome", headless: true, timeout: 20000 });
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const page = await plain.newPage();
  await page.goto(baseURL, { waitUntil: "domcontentloaded" });
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("#services")).toContainText("Таргетированная реклама");
  assert.equal(JSON.parse(await page.locator('script[type="application/ld+json"]').textContent()).name, "Манчестер Диджитал");
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://manchesterdigital.ru/");
  assert.equal(await page.locator('meta[name="yandex-verification"]').getAttribute("content"), "5629cb9a88e51255");
  assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), 0);
  console.log("PASS page without JavaScript and structured data");

  const live = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  live.on("pageerror", error => errors.push(error.message));
  live.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await live.goto(baseURL, { waitUntil: "domcontentloaded" });
  await live.getByRole("button", { name: "Открыть меню", exact: true }).click();
  await expect(live.locator("#mobile-nav")).toBeVisible();
  await live.getByRole("button", { name: "Закрыть меню", exact: true }).click();
  await live.getByRole("button", { name: "Следующий кейс", exact: true }).click();
  await expect(live.locator(".case-index button").nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(live.locator(".header-cta")).toHaveAttribute("href", "mailto:info@manchesterdigital.ru");
  await live.setViewportSize({ width: 1440, height: 1000 });
  await expect(live.locator(".desktop-nav")).toBeVisible();
  assert.deepEqual(errors, [], "Browser errors");
  console.log("PASS hydration, mobile menu, carousel, desktop navigation and contact link");
} finally {
  await browser?.close();
  await api.dispose();
  if (server) await new Promise(resolve => server.httpServer.close(resolve));
}
