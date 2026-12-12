import assert from "node:assert/strict";
import { request } from "@playwright/test";

const api = await request.newContext({ timeout: 30000, maxRedirects: 0 });
try {
  for (const origin of ["http://manchesterdigital.ru", "http://www.manchesterdigital.ru", "https://www.manchesterdigital.ru"]) {
    for (const path of ["/", "/robots.txt?check=redirect", "/missing-routing-check/nested?source=test&value=2"]) {
      for (const method of ["GET", "HEAD"]) {
        const response = await api.fetch(origin + path, { method });
        assert.equal(response.status(), 301, `${method} ${origin}${path}`);
        assert.equal(response.headers().location, "https://manchesterdigital.ru" + path);
      }
    }
  }
  console.log("PASS: HTTP and www redirect in one hop, preserving path and query");
  for (const path of ["/missing-routing-check", "/missing-routing-check/", "/missing-routing-check/nested?source=test", "/assets/missing-routing-check.js", "/images/missing-routing-check.webp"]) {
    for (const method of ["GET", "HEAD"]) {
      const response = await api.fetch("https://manchesterdigital.ru" + path, { method });
      assert.equal(response.status(), 404, `${method} ${path}`);
      if (method === "GET") assert.ok(!(await response.text()).includes('id="root"'), "404 must not return the homepage");
    }
  }
  console.log("PASS: missing pages and assets return real HTTP 404");
} finally {
  await api.dispose();
}
