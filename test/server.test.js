const test = require("node:test");
const assert = require("node:assert/strict");

test("homepage and account pages are reachable", async () => {
  const app = require("../server");
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    for (const route of ["/", "/signup", "/login"]) {
      const response = await fetch(`${baseUrl}${route}`);
      assert.equal(response.status, 200);
    }

    const dashboard = await fetch(`${baseUrl}/dashboard`, { redirect: "manual" });
    assert.equal(dashboard.status, 302);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
