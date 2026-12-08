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
  const statements = [];
  const pool = {
    query: async (sql) => {
      statements.push(sql);
      if (sql.includes("SELECT") && sql.includes("AS possui_dados")) {
        return { rows: [{ possui_dados: true }] };
      }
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
    assert.equal(data.bancoVazio, false);
    assert.deepEqual(data.compras, []);
    assert.deepEqual(data.producoes, []);
    assert.deepEqual(data.vendas, []);
  });
  assert.equal(statements.some((sql) => /SELECT \* FROM (compras|producoes|vendas)/.test(sql)), false);
});

test("sales history filters and paginates in the database", async () => {
  const statements = [];
  const pool = {
    query: async (sql, values) => {
      statements.push({ sql, values });
      if (sql.includes("SELECT id, data, produto")) {
        return { rows: [{
          id: "42",
          data: "2026-01-15",
          produto: "Bolo",
          quantidade: "2",
          preco_unitario: "5.00",
          total: "10.00",
          custo: "4.00",
          lucro: "6.00"
        }] };
      }
      if (sql.includes("SELECT COUNT(*) AS total")) {
        return { rows: [{
          total: "11",
          quantidade: "30",
          faturamento: "150.00",
          custo: "60.00",
          lucro: "90.00"
        }] };
      }
      if (sql.includes("SELECT DISTINCT produto")) {
        return { rows: [{ produto: "Bolo" }, { produto: "Torta" }] };
      }
      return { rows: [] };
    }
  };

  await withServer(pool, async (baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/vendas?pagina=2&limite=10&inicio=2026-01-01&fim=2026-01-31&produto=Bolo`
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      items: [{
        id: 42,
        data: "2026-01-15",
        produto: "Bolo",
        quantidade: 2,
        precoUnitario: 5,
        total: 10,
        custo: 4,
        lucro: 6
      }],
      total: 11,
      pagina: 2,
      limite: 10,
      totalPaginas: 2,
      totais: { quantidade: 30, faturamento: 150, custo: 60, lucro: 90 },
      produtos: ["Bolo", "Torta"]
    });
  });

  const consultaPaginada = statements.find(({ sql }) => sql.includes("SELECT id, data, produto"));
  assert.deepEqual(consultaPaginada.values, ["2026-01-01", "2026-01-31", "Bolo", 10, 10]);
  assert.match(consultaPaginada.sql, /ORDER BY data DESC, id DESC/);
  assert.match(consultaPaginada.sql, /LIMIT \$4 OFFSET \$5/);
});

test("sales are persisted incrementally and return calculated totals", async () => {
  const statements = [];
  const pool = {
    query: async (sql, values) => {
      statements.push({ sql, values });
      if (sql.includes("SELECT id, nome, custo_total, rendimento")) {
        return { rowCount: 1, rows: [{
          id: "bolo",
          nome: "Bolo",
          custo_total: "10",
          rendimento: "4"
        }] };
      }
      if (sql.includes("INSERT INTO vendas")) {
        return { rowCount: 1, rows: [{ id: "17" }] };
      }
      return { rows: [] };
    }
  };

  await withServer(pool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/vendas`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        receitaId: "bolo",
        data: "2026-01-15",
        quantidade: 3,
        precoUnitario: 4.25
      })
    });
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), {
      id: 17,
      data: "2026-01-15",
      produto: "Bolo",
      quantidade: 3,
      precoUnitario: 4.25,
      total: 12.75,
      custo: 7.5,
      lucro: 5.25
    });
  });

  const insert = statements.find(({ sql }) => sql.includes("INSERT INTO vendas"));
  assert.deepEqual(insert.values, ["bolo", "2026-01-15", "Bolo", 3, 4.25, 12.75, 7.5, 5.25]);
});

test("invalid sales pagination is rejected before querying the database", async () => {
  let consultas = 0;
  const pool = {
    query: async () => {
      consultas += 1;
      return { rows: [] };
    }
  };

  await withServer(pool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/vendas?pagina=0&limite=10`);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Filtros ou paginacao invalidos." });
  });
  assert.equal(consultas, 0);
});

test("legacy data import refuses to replace a non-empty database", async () => {
  const statements = [];
  const client = {
    query: async (sql) => {
      statements.push(sql);
      if (sql.includes("EXISTS (SELECT 1 FROM ingredientes)")) {
        return { rows: [{ preenchido: true }] };
      }
      return { rows: [] };
    },
    release: () => {}
  };
  const pool = { connect: async () => client };

  await withServer(pool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/data`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ingredientes: [],
        receitas: [],
        compras: [],
        vendas: [],
        producoes: []
      })
    });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
      error: "A importacao inicial so pode ser feita em um banco vazio."
    });
  });

  assert.ok(statements.includes("ROLLBACK"));
  assert.equal(statements.some((sql) => /^\s*(DELETE|INSERT)/i.test(sql)), false);
});

test("monthly sales summary aggregates by month, week, and product", async () => {
  let interval;
  const pool = {
    query: async (sql, values) => {
      if (sql.includes("GROUP BY DATE_TRUNC")) {
        return { rows: [{ mes: "2024-12" }, { mes: "2024-11" }] };
      }
      if (sql.includes("GROUP BY semana")) {
        interval = values;
        return { rows: [{ semana: 1, faturamento: "20", custo: "8" }] };
      }
      if (sql.includes("GROUP BY produto")) {
        interval = values;
        return { rows: [{ produto: "Bolo", quantidade: "4", faturamento: "20" }] };
      }
      if (sql.includes("SUM(quantidade)")) {
        interval = values;
        return { rows: [{
          quantidade: "4",
          faturamento: "20",
          custo: "8",
          lucro: "12"
        }] };
      }
      return { rows: [] };
    }
  };

  await withServer(pool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/vendas/resumo?mes=2024-12`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      meses: ["2024-12", "2024-11"],
      totais: { quantidade: 4, faturamento: 20, custo: 8, lucro: 12 },
      semanas: [{ semana: 1, faturamento: 20, custo: 8 }],
      produtos: [{ nome: "Bolo", quantidade: 4, faturamento: 20 }]
    });
  });
  assert.deepEqual(interval, ["2024-12-01", "2025-01-01"]);
});

test("sales CSV is streamed in pages and escapes formula-like product names", async () => {
  let consultas = 0;
  const pool = {
    query: async (sql) => {
      consultas += 1;
      if (sql.includes("WHERE (data, id) <")) {
        return { rows: [] };
      }
      return { rows: [{
        id: "2",
        data: "2026-01-15",
        produto: "=SUM(1,1)",
        quantidade: "2",
        preco_unitario: "5",
        total: "10",
        custo: "4",
        lucro: "6"
      }] };
    }
  };

  await withServer(pool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/vendas/export`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/csv/);
    const bytes = new Uint8Array(await response.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
    const csv = new TextDecoder().decode(bytes.slice(3));
    assert.match(csv, /"'=SUM\(1,1\)"/);
    assert.match(csv, /15\/01\/2026/);
  });
  assert.equal(consultas, 2);
});
