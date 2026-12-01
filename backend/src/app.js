import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";

function number(value) {
  return value === null ? 0 : Number(value);
}

function money(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function requiredText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function monthRange(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1;
  const nextYear = monthNumber === 12 ? year + 1 : year;
  return [
    `${month}-01`,
    `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}-01`
  ];
}

function validMonth(value) {
  return typeof value === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(value) &&
    Number(value.slice(0, 4)) > 0;
}

function csvCell(value) {
  let text = String(value);
  if (typeof value === "string" && /^[\s]*[=+@-]/.test(text)) {
    text = "'" + text;
  }
  return `"${text.replaceAll('"', '""')}"`;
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
      const [ingredientes, receitas, receitaIngredientes, registrosExistentes] =
        await Promise.all([
          pool.query("SELECT * FROM ingredientes ORDER BY nome"),
          pool.query("SELECT * FROM receitas ORDER BY atualizado_em DESC"),
          pool.query("SELECT receita_id, ingrediente_id, quantidade FROM receita_ingredientes"),
          pool.query(`
            SELECT
              EXISTS (SELECT 1 FROM ingredientes) OR
              EXISTS (SELECT 1 FROM receitas) OR
              EXISTS (SELECT 1 FROM compras) OR
              EXISTS (SELECT 1 FROM producoes) OR
              EXISTS (SELECT 1 FROM vendas) AS possui_dados
          `)
        ]);

      response.json({
        bancoVazio: !registrosExistentes.rows[0].possui_dados,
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
        compras: [],
        producoes: [],
        vendas: []
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/compras", async (request, response, next) => {
    const pagina = Number(request.query.pagina || 1);
    const limite = Number(request.query.limite || 20);
    const offset = (pagina - 1) * limite;
    if (!Number.isSafeInteger(pagina) || pagina < 1 ||
      !Number.isInteger(limite) || limite < 1 || limite > 100) {
      return response.status(400).json({ error: "Paginacao invalida." });
    }
    if (!Number.isSafeInteger(offset)) {
      return response.status(400).json({ error: "Paginacao invalida." });
    }

    try {
      const [compras, total] = await Promise.all([
        pool.query(`
          SELECT c.id, c.data, c.ingrediente_id, i.nome AS ingrediente_nome,
            c.quantidade, c.unidade, c.preco_total
          FROM compras c
          JOIN ingredientes i ON i.id = c.ingrediente_id
          ORDER BY c.data DESC, c.id DESC
          LIMIT $1 OFFSET $2
        `, [limite, offset]),
        pool.query("SELECT COUNT(*) AS total FROM compras")
      ]);
      const quantidadeTotal = Number(total.rows[0].total);
      response.json({
        items: compras.rows.map((row) => ({
          id: number(row.id),
          data: row.data,
          ingrediente: row.ingrediente_nome,
          ingredienteId: row.ingrediente_id,
          quantidade: number(row.quantidade),
          unidade: row.unidade,
          precoTotal: number(row.preco_total)
        })),
        total: quantidadeTotal,
        pagina,
        limite,
        totalPaginas: Math.max(1, Math.ceil(quantidadeTotal / limite))
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/vendas/export", async (_request, response, next) => {
    try {
      const cabecalho = [
        "Data", "Produto", "Quantidade", "Preço unitário", "Total", "Custo", "Lucro estimado"
      ].map(csvCell).join(";");
      response
        .type("text/csv; charset=utf-8")
        .attachment("relatorio-vendas.csv")
        .write("\uFEFF" + cabecalho + "\r\n");

      let cursor = null;
      while (true) {
        const vendas = cursor
          ? await pool.query(`
              SELECT id, data, produto, quantidade, preco_unitario, total, custo, lucro
              FROM vendas
              WHERE (data, id) < ($1, $2)
              ORDER BY data DESC, id DESC
              LIMIT 1000
            `, [cursor.data, cursor.id])
          : await pool.query(`
              SELECT id, data, produto, quantidade, preco_unitario, total, custo, lucro
              FROM vendas
              ORDER BY data DESC, id DESC
              LIMIT 1000
            `);
        if (vendas.rows.length === 0) {
          break;
        }

        for (const venda of vendas.rows) {
          const data = venda.data instanceof Date
            ? venda.data.toISOString().slice(0, 10)
            : venda.data;
          const linha = [
            data.split("-").reverse().join("/"),
            venda.produto,
            number(venda.quantidade),
            number(venda.preco_unitario).toFixed(2).replace(".", ","),
            number(venda.total).toFixed(2).replace(".", ","),
            number(venda.custo).toFixed(2).replace(".", ","),
            number(venda.lucro).toFixed(2).replace(".", ",")
          ].map(csvCell).join(";");
          response.write(linha + "\r\n");
        }

        const ultimaVenda = vendas.rows[vendas.rows.length - 1];
        cursor = { data: ultimaVenda.data, id: ultimaVenda.id };
      }
      response.end();
    } catch (error) {
      if (response.headersSent) {
        response.destroy(error);
        return;
      }
      next(error);
    }
  });

  app.get("/api/vendas", async (request, response, next) => {
    const pagina = Number(request.query.pagina || 1);
    const limite = Number(request.query.limite || 20);
    const offset = (pagina - 1) * limite;
    const inicio = request.query.inicio || "";
    const fim = request.query.fim || "";
    const produto = request.query.produto || "";
    if (!Number.isSafeInteger(pagina) || pagina < 1 ||
      !Number.isInteger(limite) || limite < 1 || limite > 100 ||
      !Number.isSafeInteger(offset) ||
      (inicio && !validDate(inicio)) || (fim && !validDate(fim)) ||
      (inicio && fim && inicio > fim) ||
      (produto && typeof produto !== "string")) {
      return response.status(400).json({ error: "Filtros ou paginacao invalidos." });
    }

    const filtros = [];
    const valores = [];
    if (inicio) {
      valores.push(inicio);
      filtros.push(`data >= $${valores.length}`);
    }
    if (fim) {
      valores.push(fim);
      filtros.push(`data <= $${valores.length}`);
    }
    if (produto) {
      valores.push(produto);
      filtros.push(`produto = $${valores.length}`);
    }
    const where = filtros.length ? `WHERE ${filtros.join(" AND ")}` : "";

    try {
      const [vendas, resumo, produtos] = await Promise.all([
        pool.query(`
          SELECT id, data, produto, quantidade, preco_unitario, total, custo, lucro
          FROM vendas
          ${where}
          ORDER BY data DESC, id DESC
          LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}
        `, [...valores, limite, offset]),
        pool.query(`
          SELECT COUNT(*) AS total,
            COALESCE(SUM(quantidade), 0) AS quantidade,
            COALESCE(SUM(total), 0) AS faturamento,
            COALESCE(SUM(custo), 0) AS custo,
            COALESCE(SUM(lucro), 0) AS lucro
          FROM vendas
          ${where}
        `, valores),
        pool.query("SELECT DISTINCT produto FROM vendas ORDER BY produto")
      ]);
      const total = Number(resumo.rows[0].total);
      response.json({
        items: vendas.rows.map((row) => ({
          id: number(row.id),
          data: row.data,
          produto: row.produto,
          quantidade: number(row.quantidade),
          precoUnitario: number(row.preco_unitario),
          total: number(row.total),
          custo: number(row.custo),
          lucro: number(row.lucro)
        })),
        total,
        pagina,
        limite,
        totalPaginas: Math.max(1, Math.ceil(total / limite)),
        totais: {
          quantidade: number(resumo.rows[0].quantidade),
          faturamento: number(resumo.rows[0].faturamento),
          custo: number(resumo.rows[0].custo),
          lucro: number(resumo.rows[0].lucro)
        },
        produtos: produtos.rows.map((row) => row.produto)
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/vendas/resumo", async (request, response, next) => {
    const mes = request.query.mes || new Date().toISOString().slice(0, 7);
    if (!validMonth(mes)) {
      return response.status(400).json({ error: "Mes invalido." });
    }
    const [inicio, fim] = monthRange(mes);

    try {
      const [meses, totais, semanas, produtos] = await Promise.all([
        pool.query(`
          SELECT TO_CHAR(DATE_TRUNC('month', data), 'YYYY-MM') AS mes
          FROM vendas
          GROUP BY DATE_TRUNC('month', data)
          ORDER BY mes DESC
        `),
        pool.query(`
          SELECT COALESCE(SUM(quantidade), 0) AS quantidade,
            COALESCE(SUM(total), 0) AS faturamento,
            COALESCE(SUM(custo), 0) AS custo,
            COALESCE(SUM(lucro), 0) AS lucro
          FROM vendas
          WHERE data >= $1 AND data < $2
        `, [inicio, fim]),
        pool.query(`
          SELECT FLOOR((EXTRACT(DAY FROM data) - 1) / 7)::INTEGER + 1 AS semana,
            COALESCE(SUM(total), 0) AS faturamento,
            COALESCE(SUM(custo), 0) AS custo
          FROM vendas
          WHERE data >= $1 AND data < $2
          GROUP BY semana
          ORDER BY semana
        `, [inicio, fim]),
        pool.query(`
          SELECT produto, SUM(quantidade) AS quantidade, SUM(total) AS faturamento
          FROM vendas
          WHERE data >= $1 AND data < $2
          GROUP BY produto
          ORDER BY quantidade DESC, produto
        `, [inicio, fim])
      ]);

      response.json({
        meses: meses.rows.map((row) => row.mes),
        totais: {
          quantidade: number(totais.rows[0].quantidade),
          faturamento: number(totais.rows[0].faturamento),
          custo: number(totais.rows[0].custo),
          lucro: number(totais.rows[0].lucro)
        },
        semanas: semanas.rows.map((row) => ({
          semana: number(row.semana),
          faturamento: number(row.faturamento),
          custo: number(row.custo)
        })),
        produtos: produtos.rows.map((row) => ({
          nome: row.produto,
          quantidade: number(row.quantidade),
          faturamento: number(row.faturamento)
        }))
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/dashboard", async (request, response, next) => {
    const mes = request.query.mes || new Date().toISOString().slice(0, 7);
    if (!validMonth(mes)) {
      return response.status(400).json({ error: "Mes invalido." });
    }
    const [inicio, fim] = monthRange(mes);
    try {
      const [vendas, atividades] = await Promise.all([
        pool.query(`
          SELECT COALESCE(SUM(quantidade), 0) AS quantidade,
            COALESCE(SUM(total), 0) AS faturamento,
            COALESCE(SUM(lucro), 0) AS lucro
          FROM vendas
          WHERE data >= $1 AND data < $2
        `, [inicio, fim]),
        pool.query(`
          SELECT data, texto FROM (
            (
              SELECT c.data, 'Compra: ' || i.nome || ' — ' ||
                c.quantidade || ' ' || c.unidade AS texto
              FROM compras c JOIN ingredientes i ON i.id = c.ingrediente_id
              ORDER BY c.data DESC, c.id DESC
              LIMIT 5
            )
            UNION ALL
            (
              SELECT data, 'Venda: ' || produto || ' — ' || quantidade || ' unidade(s)'
              FROM vendas
              ORDER BY data DESC, id DESC
              LIMIT 5
            )
            UNION ALL
            (
              SELECT data_atualizacao AS data, 'Receita atualizada: ' || nome AS texto
              FROM receitas
              ORDER BY data_atualizacao DESC, id
              LIMIT 5
            )
            UNION ALL
            (
              SELECT data, 'Produção: ' || receita_nome || ' — ' || lotes || ' lote(s)'
              FROM producoes
              ORDER BY data DESC, id DESC
              LIMIT 5
            )
          ) AS atividades
          ORDER BY data DESC
          LIMIT 5
        `)
      ]);
      response.json({
        totais: {
          quantidade: number(vendas.rows[0].quantidade),
          faturamento: number(vendas.rows[0].faturamento),
          lucro: number(vendas.rows[0].lucro)
        },
        atividades: atividades.rows.map((row) => ({
          data: row.data,
          texto: row.texto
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

    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      await client.query(`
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
      await client.query("DELETE FROM receita_ingredientes WHERE receita_id = $1", [item.id]);
      for (const ingrediente of item.ingredientes) {
        if (!requiredText(ingrediente.ingredienteId) ||
          !finiteNumber(ingrediente.quantidade) || ingrediente.quantidade < 0) {
          throw Object.assign(new Error("Ingrediente da receita invalido."), { statusCode: 400 });
        }
        await client.query(`
          INSERT INTO receita_ingredientes (receita_id, ingrediente_id, quantidade)
          VALUES ($1, $2, $3)
        `, [item.id, ingrediente.ingredienteId, ingrediente.quantidade]);
      }
      await client.query("COMMIT");
      response.status(201).json({ id: item.id });
    } catch (error) {
      if (client) {
        await client.query("ROLLBACK").catch(() => {});
      }
      next(error);
    } finally {
      if (client) {
        client.release();
      }
    }
  });

  app.put("/api/data", async (request, response, next) => {
    const data = request.body;
    const listas = ["ingredientes", "receitas", "compras", "vendas", "producoes"];
    if (!data || !listas.every((lista) => Array.isArray(data[lista]))) {
      return response.status(400).json({ error: "Formato dos dados invalido." });
    }

    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");

      await client.query(`
        LOCK TABLE
          ingredientes,
          receitas,
          receita_ingredientes,
          compras,
          producoes,
          producao_ingredientes,
          vendas
        IN SHARE ROW EXCLUSIVE MODE
      `);
      const existentes = await client.query(`
        SELECT
          EXISTS (SELECT 1 FROM ingredientes) OR
          EXISTS (SELECT 1 FROM receitas) OR
          EXISTS (SELECT 1 FROM compras) OR
          EXISTS (SELECT 1 FROM producoes) OR
          EXISTS (SELECT 1 FROM vendas) AS preenchido
      `);
      if (existentes.rows[0].preenchido) {
        await client.query("ROLLBACK");
        return response.status(409).json({
          error: "A importacao inicial so pode ser feita em um banco vazio."
        });
      }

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
      if (client) {
        await client.query("ROLLBACK").catch(() => {});
      }
      next(error);
    } finally {
      if (client) {
        client.release();
      }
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
    if (!requiredText(item.ingredienteId) || !validDate(item.data) ||
      !finiteNumber(item.quantidade) || item.quantidade <= 0 ||
      !finiteNumber(item.precoTotal) || item.precoTotal <= 0) {
      return response.status(400).json({ error: "Dados da compra invalidos." });
    }

    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      const ingrediente = await client.query(
        "SELECT nome, unidade FROM ingredientes WHERE id = $1 FOR UPDATE",
        [item.ingredienteId]
      );
      if (ingrediente.rowCount === 0) {
        await client.query("ROLLBACK");
        return response.status(404).json({ error: "Ingrediente nao encontrado." });
      }
      const compra = await client.query(`
        INSERT INTO compras (ingrediente_id, data, quantidade, unidade, preco_total)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
      `, [item.ingredienteId, item.data, item.quantidade, ingrediente.rows[0].unidade, item.precoTotal]);
      const atualizado = await client.query(`
        UPDATE ingredientes SET
          estoque = estoque + $1,
          preco_unitario = $2 / $1,
          atualizado_em = NOW()
        WHERE id = $3
        RETURNING estoque, preco_unitario
      `, [item.quantidade, item.precoTotal, item.ingredienteId]);
      await client.query("COMMIT");
      response.status(201).json({
        compra: {
          id: number(compra.rows[0].id),
          data: item.data,
          ingrediente: ingrediente.rows[0].nome,
          ingredienteId: item.ingredienteId,
          quantidade: item.quantidade,
          unidade: ingrediente.rows[0].unidade,
          precoTotal: item.precoTotal
        },
        ingrediente: {
          id: item.ingredienteId,
          estoque: number(atualizado.rows[0].estoque),
          precoUnitario: number(atualizado.rows[0].preco_unitario)
        }
      });
    } catch (error) {
      if (client) {
        await client.query("ROLLBACK").catch(() => {});
      }
      next(error);
    } finally {
      if (client) {
        client.release();
      }
    }
  });

  app.post("/api/producoes", async (request, response, next) => {
    const item = request.body;
    if (!requiredText(item.receitaId) || !finiteNumber(item.lotes) || item.lotes <= 0 ||
      !validDate(item.data)) {
      return response.status(400).json({ error: "Dados da producao invalidos." });
    }

    let client;
    try {
      client = await pool.connect();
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
        const atualizado = await client.query(
          "UPDATE ingredientes SET estoque = estoque - $1, atualizado_em = NOW() WHERE id = $2 RETURNING estoque",
          [necessario, row.ingrediente_id]
        );
        row.estoque = atualizado.rows[0].estoque;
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
        producao: {
          id: number(producao.rows[0].id),
          data: item.data,
          receita: receita.rows[0].nome,
          lotes: item.lotes,
          quantidadeProduzida
        },
        ingredientes: ingredientes.rows.map((row) => ({
          id: row.ingrediente_id,
          estoque: number(row.estoque)
        }))
      });
    } catch (error) {
      if (client) {
        await client.query("ROLLBACK").catch(() => {});
      }
      next(error);
    } finally {
      if (client) {
        client.release();
      }
    }
  });

  app.post("/api/vendas", async (request, response, next) => {
    const item = request.body;
    if (!requiredText(item.receitaId) || !validDate(item.data) ||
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
      const total = money(item.quantidade * item.precoUnitario);
      const custo = money(item.quantidade * custoPorUnidade);
      const lucro = money(total - custo);

      const venda = await pool.query(`
        INSERT INTO vendas
          (receita_id, data, produto, quantidade, preco_unitario, total, custo, lucro)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id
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
      response.status(201).json({
        id: number(venda.rows[0].id),
        data: item.data,
        produto: row.nome,
        quantidade: item.quantidade,
        precoUnitario: item.precoUnitario,
        total,
        custo,
        lucro
      });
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
