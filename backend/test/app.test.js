import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";

async function withServer(pool, run) {
  const app = createApp(pool);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve())
    );
  }
}

test("health reports the database connection", async () => {
  const pool = { query: async () => ({ rows: [] }) };
  await withServer(pool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      status: "ok",
      database: "connected"
    });
  });
});

test("ingredient payload rejects invalid values", async () => {
  const pool = { query: async () => ({ rows: [] }) };
  await withServer(pool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ingredientes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: "farinha",
        nome: "Farinha",
        unidade: "kg",
        estoque: -1,
        estoqueMinimo: 1,
        precoUnitario: 6
      })
    });
    assert.equal(response.status, 400);
  });
});

test("data endpoint normalizes numeric database values", async () => {
  const pool = {
    query: async (sql) => {
      if (sql.includes("FROM ingredientes")) {
        return { rows: [{
          id: "farinha",
          nome: "Farinha",
          marca: "Teste",
          unidade: "kg",
          estoque: "1.200000",
          estoque_minimo: "2.000000",
          preco_unitario: "6.500000"
        }] };
      }
      if (sql.includes("FROM receita_ingredientes")) return { rows: [] };
      if (sql.includes("FROM receitas")) return { rows: [] };
      if (sql.includes("FROM compras")) return { rows: [] };
      if (sql.includes("FROM producoes")) return { rows: [] };
      if (sql.includes("FROM vendas")) return { rows: [] };
      return { rows: [] };
    }
  };

  await withServer(pool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/data`);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.ingredientes[0].estoque, 1.2);
  });
});
