import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";

function number(value) {
  return value === null ? 0 : Number(value);
}

function requiredText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function createApp(pool) {
  const app = express();
  const frontendRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../.."
  );
  app.use(cors({
    origin: config.corsOrigin === "*" ? "*" : config.corsOrigin.split(",").map((item) => item.trim())
  }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", async (_request, response, next) => {
    try {
      await pool.query("SELECT 1");
      response.json({ status: "ok", database: "connected" });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/data", async (_request, response, next) => {
    try {
      const [ingredientes, receitas, receitaIngredientes, compras, producoes, vendas] =
        await Promise.all([
          pool.query("SELECT * FROM ingredientes ORDER BY nome"),
          pool.query("SELECT * FROM receitas ORDER BY atualizado_em DESC"),
          pool.query("SELECT receita_id, ingrediente_id, quantidade FROM receita_ingredientes"),
          pool.query(`
            SELECT c.*, i.nome AS ingrediente_nome
            FROM compras c
            JOIN ingredientes i ON i.id = c.ingrediente_id
            ORDER BY c.data DESC, c.id DESC
          `),
          pool.query("SELECT * FROM producoes ORDER BY data DESC, id DESC"),
          pool.query("SELECT * FROM vendas ORDER BY data DESC, id DESC")
        ]);

      response.json({
        ingredientes: ingredientes.rows.map((row) => ({
          id: row.id,
          nome: row.nome,
          marca: row.marca,
          unidade: row.unidade,
          estoque: number(row.estoque),
          estoqueMinimo: number(row.estoque_minimo),
          precoUnitario: number(row.preco_unitario)
        })),
        receitas: receitas.rows.map((row) => ({
          id: row.id,
          nome: row.nome,
          rendimento: number(row.rendimento),
          unidadeRendimento: row.unidade_rendimento,
          custoTotal: number(row.custo_total),
          precoVenda: number(row.preco_venda),
          dataAtualizacao: row.data_atualizacao,
          ingredientes: receitaIngredientes.rows
            .filter((item) => item.receita_id === row.id)
            .map((item) => ({
              ingredienteId: item.ingrediente_id,
              quantidade: number(item.quantidade)
            }))
        })),
        compras: compras.rows.map((row) => ({
          id: number(row.id),
          data: row.data,
          ingrediente: row.ingrediente_nome,
          ingredienteId: row.ingrediente_id,
          quantidade: number(row.quantidade),
          unidade: row.unidade,
          precoTotal: number(row.preco_total)
        })),
        producoes: producoes.rows.map((row) => ({
          id: number(row.id),
          data: row.data,
          receita: row.receita_nome,
          lotes: number(row.lotes),
          quantidadeProduzida: number(row.quantidade_produzida)
        })),
        vendas: vendas.rows.map((row) => ({
          id: number(row.id),
          data: row.data,
          produto: row.produto,
          quantidade: number(row.quantidade),
          precoUnitario: number(row.preco_unitario),
          total: number(row.total),
          custo: number(row.custo),
          lucro: number(row.lucro)
        }))
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/ingredientes", async (request, response, next) => {
    const item = request.body;
    if (!requiredText(item.id) || !requiredText(item.nome) || !requiredText(item.unidade)) {
      return response.status(400).json({ error: "id, nome e unidade sao obrigatorios." });
    }
    if (!["estoque", "estoqueMinimo", "precoUnitario"].every((key) =>
      finiteNumber(item[key]) && item[key] >= 0
    )) {
      return response.status(400).json({ error: "Valores numericos invalidos." });
    }

    try {
      await pool.query(`
        INSERT INTO ingredientes
          (id, nome, marca, unidade, estoque, estoque_minimo, preco_unitario)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (id) DO UPDATE SET
          nome = EXCLUDED.nome,
          marca = EXCLUDED.marca,
          unidade = EXCLUDED.unidade,
          estoque = EXCLUDED.estoque,
          estoque_minimo = EXCLUDED.estoque_minimo,
          preco_unitario = EXCLUDED.preco_unitario,
          atualizado_em = NOW()
      `, [
        item.id,
        item.nome.trim(),
        typeof item.marca === "string" ? item.marca.trim() : "",
        item.unidade,
        item.estoque,
        item.estoqueMinimo,
        item.precoUnitario
      ]);
      response.status(201).json({ id: item.id });
    } catch (error) {
      next(error);
    }
  });

  app.put("/api/ingredientes/:id", async (request, response, next) => {
    const item = request.body;
    if (!finiteNumber(item.estoque) || item.estoque < 0) {
      return response.status(400).json({ error: "Estoque invalido." });
    }
    try {
      const result = await pool.query(
        "UPDATE ingredientes SET estoque = $1, atualizado_em = NOW() WHERE id = $2",
        [item.estoque, request.params.id]
      );
      if (result.rowCount === 0) {
        return response.status(404).json({ error: "Ingrediente nao encontrado." });
      }
      response.json({ id: request.params.id, estoque: item.estoque });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/receitas", async (request, response, next) => {
    const item = request.body;
    if (!requiredText(item.id) || !requiredText(item.nome) ||
      !finiteNumber(item.rendimento) || item.rendimento <= 0 ||
      !Array.isArray(item.ingredientes)) {
      return response.status(400).json({ error: "Dados da receita invalidos." });
    }

    try {
      await pool.query("BEGIN");
      await pool.query(`
        INSERT INTO receitas
          (id, nome, rendimento, unidade_rendimento, custo_total, preco_venda, data_atualizacao)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (id) DO UPDATE SET
          nome = EXCLUDED.nome,
          rendimento = EXCLUDED.rendimento,
          unidade_rendimento = EXCLUDED.unidade_rendimento,
          custo_total = EXCLUDED.custo_total,
          preco_venda = EXCLUDED.preco_venda,
          data_atualizacao = EXCLUDED.data_atualizacao,
          atualizado_em = NOW()
      `, [
        item.id,
        item.nome.trim(),
        item.rendimento,
        item.unidadeRendimento,
        item.custoTotal,
        item.precoVenda,
        item.dataAtualizacao
      ]);
      await pool.query("DELETE FROM receita_ingredientes WHERE receita_id = $1", [item.id]);
      for (const ingrediente of item.ingredientes) {
        if (!requiredText(ingrediente.ingredienteId) ||
          !finiteNumber(ingrediente.quantidade) || ingrediente.quantidade < 0) {
          throw Object.assign(new Error("Ingrediente da receita invalido."), { statusCode: 400 });
        }
        await pool.query(`
          INSERT INTO receita_ingredientes (receita_id, ingrediente_id, quantidade)
          VALUES ($1, $2, $3)
        `, [item.id, ingrediente.ingredienteId, ingrediente.quantidade]);
      }
      await pool.query("COMMIT");
      response.status(201).json({ id: item.id });
    } catch (error) {
      await pool.query("ROLLBACK").catch(() => {});
      next(error);
    }
  });

  app.put("/api/data", async (request, response, next) => {
    const data = request.body;
    const listas = ["ingredientes", "receitas", "compras", "vendas", "producoes"];
    if (!data || !listas.every((lista) => Array.isArray(data[lista]))) {
      return response.status(400).json({ error: "Formato dos dados invalido." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      await client.query("DELETE FROM vendas");
      await client.query("DELETE FROM producao_ingredientes");
      await client.query("DELETE FROM producoes");
      await client.query("DELETE FROM compras");
      await client.query("DELETE FROM receita_ingredientes");
      await client.query("DELETE FROM receitas");
      await client.query("DELETE FROM ingredientes");

      for (const item of data.ingredientes) {
        await client.query(`
          INSERT INTO ingredientes
            (id, nome, marca, unidade, estoque, estoque_minimo, preco_unitario)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [
          item.id,
          item.nome,
          item.marca || "",
          item.unidade,
          item.estoque,
          item.estoqueMinimo,
          item.precoUnitario
        ]);
      }

      for (const item of data.receitas) {
        await client.query(`
          INSERT INTO receitas
            (id, nome, rendimento, unidade_rendimento, custo_total, preco_venda, data_atualizacao)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [
          item.id,
          item.nome,
          item.rendimento,
          item.unidadeRendimento,
          item.custoTotal,
          item.precoVenda,
          item.dataAtualizacao
        ]);
        for (const ingrediente of item.ingredientes || []) {
          await client.query(`
            INSERT INTO receita_ingredientes (receita_id, ingrediente_id, quantidade)
            VALUES ($1, $2, $3)
          `, [item.id, ingrediente.ingredienteId, ingrediente.quantidade]);
        }
      }

      for (const item of data.compras) {
        await client.query(`
          INSERT INTO compras
            (ingrediente_id, data, quantidade, unidade, preco_total)
          VALUES (
            COALESCE(
              (SELECT id FROM ingredientes WHERE id = $1),
              (SELECT id FROM ingredientes WHERE nome = $2 LIMIT 1)
            ),
            $3, $4, $5, $6
          )
        `, [
          item.ingredienteId || "",
          item.ingrediente,
          item.data,
          item.quantidade,
          item.unidade,
          item.precoTotal
        ]);
      }

      for (const item of data.producoes) {
        await client.query(`
          INSERT INTO producoes
            (receita_id, receita_nome, data, lotes, quantidade_produzida)
          VALUES (
            (SELECT id FROM receitas WHERE nome = $1 LIMIT 1),
            $1, $2, $3, $4
          )
        `, [
          item.receita,
          item.data,
          item.lotes,
          item.quantidadeProduzida
        ]);
      }

      for (const item of data.vendas) {
        await client.query(`
          INSERT INTO vendas
            (receita_id, data, produto, quantidade, preco_unitario, total, custo, lucro)
          VALUES (
            (SELECT id FROM receitas WHERE nome = $1 LIMIT 1),
            $2, $1, $3, $4, $5, $6, $7
          )
        `, [
          item.produto,
          item.data,
          item.quantidade,
          item.precoUnitario,
          item.total,
          item.custo,
          item.lucro
        ]);
      }

      await client.query("COMMIT");
      response.json({ sucesso: true });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      next(error);
    } finally {
      client.release();
    }
  });

  app.delete("/api/receitas/:id", async (request, response, next) => {
    try {
      const result = await pool.query("DELETE FROM receitas WHERE id = $1", [request.params.id]);
      if (result.rowCount === 0) {
        return response.status(404).json({ error: "Receita nao encontrada." });
      }
      response.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/compras", async (request, response, next) => {
    const item = request.body;
    if (!requiredText(item.ingredienteId) || !/^\d{4}-\d{2}-\d{2}$/.test(item.data) ||
      !finiteNumber(item.quantidade) || item.quantidade <= 0 ||
      !finiteNumber(item.precoTotal) || item.precoTotal <= 0) {
      return response.status(400).json({ error: "Dados da compra invalidos." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const ingrediente = await client.query(
        "SELECT unidade FROM ingredientes WHERE id = $1 FOR UPDATE",
        [item.ingredienteId]
      );
      if (ingrediente.rowCount === 0) {
        await client.query("ROLLBACK");
        return response.status(404).json({ error: "Ingrediente nao encontrado." });
      }
      await client.query(`
        INSERT INTO compras (ingrediente_id, data, quantidade, unidade, preco_total)
        VALUES ($1, $2, $3, $4, $5)
      `, [item.ingredienteId, item.data, item.quantidade, ingrediente.rows[0].unidade, item.precoTotal]);
      await client.query(`
        UPDATE ingredientes SET
          estoque = estoque + $1,
          preco_unitario = $2 / $1,
          atualizado_em = NOW()
        WHERE id = $3
      `, [item.quantidade, item.precoTotal, item.ingredienteId]);
      await client.query("COMMIT");
      response.status(201).json({ sucesso: true });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      next(error);
    } finally {
      client.release();
    }
  });

  app.post("/api/producoes", async (request, response, next) => {
    const item = request.body;
    if (!requiredText(item.receitaId) || !finiteNumber(item.lotes) || item.lotes <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(item.data)) {
      return response.status(400).json({ error: "Dados da producao invalidos." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const receita = await client.query(
        "SELECT * FROM receitas WHERE id = $1",
        [item.receitaId]
      );
      if (receita.rowCount === 0) {
        await client.query("ROLLBACK");
        return response.status(404).json({ error: "Receita nao encontrada." });
      }

      const ingredientes = await client.query(`
        SELECT ri.ingrediente_id, ri.quantidade, i.estoque, i.nome
        FROM receita_ingredientes ri
        JOIN ingredientes i ON i.id = ri.ingrediente_id
        WHERE ri.receita_id = $1
        FOR UPDATE OF i
      `, [item.receitaId]);

      for (const row of ingredientes.rows) {
        const necessario = number(row.quantidade) * item.lotes;
        if (number(row.estoque) < necessario) {
          await client.query("ROLLBACK");
          return response.status(409).json({
            error: `Estoque insuficiente para ${row.nome}.`,
            ingredienteId: row.ingrediente_id
          });
        }
      }

      for (const row of ingredientes.rows) {
        const necessario = number(row.quantidade) * item.lotes;
        await client.query(
          "UPDATE ingredientes SET estoque = estoque - $1, atualizado_em = NOW() WHERE id = $2",
          [necessario, row.ingrediente_id]
        );
      }

      const quantidadeProduzida = number(receita.rows[0].rendimento) * item.lotes;
      const producao = await client.query(`
        INSERT INTO producoes
          (receita_id, receita_nome, data, lotes, quantidade_produzida)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
      `, [
        item.receitaId,
        receita.rows[0].nome,
        item.data,
        item.lotes,
        quantidadeProduzida
      ]);

      for (const row of ingredientes.rows) {
        await client.query(`
          INSERT INTO producao_ingredientes (producao_id, ingrediente_id, quantidade)
          VALUES ($1, $2, $3)
        `, [producao.rows[0].id, row.ingrediente_id, number(row.quantidade) * item.lotes]);
      }

      await client.query("COMMIT");
      response.status(201).json({
        id: number(producao.rows[0].id),
        quantidadeProduzida
      });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      next(error);
    } finally {
      client.release();
    }
  });

  app.post("/api/vendas", async (request, response, next) => {
    const item = request.body;
    if (!requiredText(item.receitaId) || !/^\d{4}-\d{2}-\d{2}$/.test(item.data) ||
      !finiteNumber(item.quantidade) || item.quantidade <= 0 ||
      !finiteNumber(item.precoUnitario) || item.precoUnitario < 0) {
      return response.status(400).json({ error: "Dados da venda invalidos." });
    }

    try {
      const receita = await pool.query(
        "SELECT id, nome, custo_total, rendimento FROM receitas WHERE id = $1",
        [item.receitaId]
      );
      if (receita.rowCount === 0) {
        return response.status(404).json({ error: "Receita nao encontrada." });
      }
      const row = receita.rows[0];
      const custoPorUnidade =
        number(row.rendimento) > 0
          ? number(row.custo_total) / number(row.rendimento)
          : 0;
      const total = item.quantidade * item.precoUnitario;
      const custo = item.quantidade * custoPorUnidade;
      const lucro = total - custo;

      await pool.query(`
        INSERT INTO vendas
          (receita_id, data, produto, quantidade, preco_unitario, total, custo, lucro)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `, [
        row.id,
        item.data,
        row.nome,
        item.quantidade,
        item.precoUnitario,
        total,
        custo,
        lucro
      ]);
      response.status(201).json({ total, custo, lucro });
    } catch (error) {
      next(error);
    }
  });

  app.get("/", (_request, response) => {
    response.sendFile(path.join(frontendRoot, "index.html"));
  });
  app.use("/pages", express.static(path.join(frontendRoot, "pages")));
  app.use("/assets", express.static(path.join(frontendRoot, "assets")));
  app.use("/js", express.static(path.join(frontendRoot, "js")));
  app.use("/style.css", express.static(path.join(frontendRoot, "style.css")));

  app.use((error, _request, response, _next) => {
    console.error(error);
    const status = error.statusCode || 500;
    response.status(status).json({
      error: status === 500 ? "Erro interno do servidor." : error.message
    });
  });

  return app;
}
