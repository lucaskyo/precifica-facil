import { createPool } from "../db/pool.js";

const pool = createPool();

const ingredientes = [
  ["farinha", "Farinha de Trigo", "Dona Benta", "kg", 1.2, 2, 6.5],
  ["acucar", "Acucar Refinado", "Caravelas", "kg", 12, 5, 4.2],
  ["ovos", "Ovos", "Granja Mantiqueira", "duzia", 4, 2, 9.8],
  ["manteiga", "Manteiga", "President", "g", 500, 600, 14.9],
  ["leitecond", "Leite Condensado", "Moça", "un", 2, 10, 7.2],
  ["chocopo", "Chocolate em Pó", "Nestlé", "g", 300, 2000, 18.5],
  ["cremeleite", "Creme de Leite", "Nestlé", "un", 15, 8, 3.8],
  ["fermento", "Fermento Químico", "Royal", "g", 250, 150, 5.9],
  ["baunilha", "Essência de Baunilha", "Dr. Oetker", "ml", 100, 120, 12],
  ["granulado", "Granulado Chocolate", "Mavalério", "kg", 1.5, 1, 22.9],
  ["manteigasemsal", "Manteiga sem Sal", "Itambé", "g", 500, 400, 15.9],
  ["extra-0", "Açúcar de Confeiteiro", "Glaçúcar", "kg", 8.5, 4.25, 8.9],
  ["extra-1", "Cacau em Pó 100%", "Sicao", "kg", 1.2, 1, 42],
  ["extra-2", "Pasta Americana", "Arcólor", "kg", 3, 1.5, 24.5],
  ["extra-3", "Embalagem Pote 250ml", "Galvanotex", "un", 200, 100, 0.85]
];

const receitas = [
  ["bolo-choc", "Bolo de Chocolate", 20, "fatias", 28.4, 5, "2024-10-20", [
    ["farinha", 0.4], ["chocopo", 150], ["acucar", 0.3], ["fermento", 15]
  ]],
  ["brigadeiro", "Brigadeiro Gourmet", 50, "unidades", 35, 2.5, "2024-10-20", [
    ["farinha", 0.5], ["chocopo", 200], ["leitecond", 1], ["manteigasemsal", 50]
  ]],
  ["torta-limao", "Torta de Limão", 12, "fatias", 22.5, 6, "2024-10-20", [
    ["leitecond", 1], ["manteigasemsal", 80], ["ovos", 0.25]
  ]],
  ["cupcake-rv", "Cupcake Red Velvet", 12, "unidades", 32.8, 8, "2024-10-20", [
    ["farinha", 0.3], ["cremeleite", 1], ["baunilha", 10]
  ]],
  ["pao-mel", "Pão de Mel", 15, "unidades", 18.2, 4.5, "2024-10-20", [
    ["farinha", 0.35], ["chocopo", 100], ["fermento", 10]
  ]],
  ["brownie", "Brownie Tradicional", 16, "fatias", 24, 5.5, "2024-10-20", [
    ["chocopo", 250], ["manteigasemsal", 120], ["ovos", 0.3]
  ]]
];

const arredondar = (valor) => Math.round(valor * 100) / 100;

function dataMesesAtras(meses, dia) {
  const hoje = new Date();
  return new Date(Date.UTC(
    hoje.getUTCFullYear(),
    hoje.getUTCMonth() - meses,
    dia
  )).toISOString().slice(0, 10);
}

const comprasDemonstrativas = [];
const producoesDemonstrativas = [];
const vendasDemonstrativas = [];
const diasDeMovimentacao = [3, 8, 13, 18, 23, 27];

for (let mesesAtras = 1; mesesAtras <= 12; mesesAtras += 1) {
  const mes = 13 - mesesAtras;

  for (let indice = 0; indice < 5; indice += 1) {
    const ingrediente = ingredientes[(mes * 3 + indice * 2) % ingredientes.length];
    const multiplicador = 1 + ((mes + indice) % 4);
    const quantidadePorUnidade = {
      kg: 1,
      g: 250,
      duzia: 1,
      un: 5,
      ml: 100
    }[ingrediente[3]];
    const quantidade = quantidadePorUnidade * multiplicador;

    comprasDemonstrativas.push({
      ingredienteId: ingrediente[0],
      data: dataMesesAtras(mesesAtras, diasDeMovimentacao[indice]),
      quantidade,
      unidade: ingrediente[3],
      precoTotal: arredondar(quantidade * ingrediente[6])
    });
  }

  for (let indice = 0; indice < 4; indice += 1) {
    const receita = receitas[(mes * 2 + indice * 3) % receitas.length];
    const lotes = 1 + ((mes + indice) % 3);

    producoesDemonstrativas.push({
      receita,
      data: dataMesesAtras(mesesAtras, diasDeMovimentacao[indice]),
      lotes,
      quantidadeProduzida: receita[2] * lotes
    });
  }

  for (let indice = 0; indice < diasDeMovimentacao.length; indice += 1) {
    const receita = receitas[(mes + indice * 2) % receitas.length];
    const quantidade = 2 + ((mes * 3 + indice * 2) % 9);
    const variacaoPreco = [0.95, 1, 1.05][(mes + indice) % 3];
    const precoUnitario = arredondar(receita[5] * variacaoPreco);
    const total = arredondar(quantidade * precoUnitario);
    const custo = arredondar(quantidade * receita[4] / receita[2]);

    vendasDemonstrativas.push({
      receita,
      data: dataMesesAtras(mesesAtras, diasDeMovimentacao[indice]),
      quantidade,
      precoUnitario,
      total,
      custo,
      lucro: arredondar(total - custo)
    });
  }
}

try {
  await pool.query("BEGIN");
  for (const [id, nome, marca, unidade, estoque, minimo, preco] of ingredientes) {
    await pool.query(`
      INSERT INTO ingredientes
        (id, nome, marca, unidade, estoque, estoque_minimo, preco_unitario)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO NOTHING
    `, [id, nome, marca, unidade, estoque, minimo, preco]);
  }

  for (const [id, nome, rendimento, unidade, custo, preco, data, ingredientesDaReceita] of receitas) {
    await pool.query(`
      INSERT INTO receitas
        (id, nome, rendimento, unidade_rendimento, custo_total, preco_venda, data_atualizacao)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO NOTHING
    `, [id, nome, rendimento, unidade, custo, preco, data]);

    for (const [ingredienteId, quantidade] of ingredientesDaReceita) {
      await pool.query(`
        INSERT INTO receita_ingredientes (receita_id, ingrediente_id, quantidade)
        VALUES ($1, $2, $3)
        ON CONFLICT (receita_id, ingrediente_id) DO NOTHING
      `, [id, ingredienteId, quantidade]);
    }
  }

  for (const compra of comprasDemonstrativas) {
    await pool.query(`
      INSERT INTO compras
        (ingrediente_id, data, quantidade, unidade, preco_total)
      SELECT $1, $2, $3, $4, $5
      WHERE NOT EXISTS (
        SELECT 1 FROM compras
        WHERE ingrediente_id = $1
          AND data = $2
          AND quantidade = $3
          AND unidade = $4
          AND preco_total = $5
      )
    `, [
      compra.ingredienteId,
      compra.data,
      compra.quantidade,
      compra.unidade,
      compra.precoTotal
    ]);
  }

  for (const producao of producoesDemonstrativas) {
    const [receitaId, receitaNome, rendimento, , , , , ingredientesDaReceita] =
      producao.receita;
    const inserida = await pool.query(`
      INSERT INTO producoes
        (receita_id, receita_nome, data, lotes, quantidade_produzida)
      SELECT $1, $2, $3, $4, $5
      WHERE NOT EXISTS (
        SELECT 1 FROM producoes
        WHERE receita_id = $1
          AND receita_nome = $2
          AND data = $3
          AND lotes = $4
          AND quantidade_produzida = $5
      )
      RETURNING id
    `, [
      receitaId,
      receitaNome,
      producao.data,
      producao.lotes,
      rendimento * producao.lotes
    ]);

    if (inserida.rowCount > 0) {
      for (const [ingredienteId, quantidade] of ingredientesDaReceita) {
        await pool.query(`
          INSERT INTO producao_ingredientes
            (producao_id, ingrediente_id, quantidade)
          VALUES ($1, $2, $3)
        `, [inserida.rows[0].id, ingredienteId, quantidade * producao.lotes]);
      }
    }
  }

  for (const venda of vendasDemonstrativas) {
    const [receitaId, receitaNome] = venda.receita;
    await pool.query(`
      INSERT INTO vendas
        (receita_id, data, produto, quantidade, preco_unitario, total, custo, lucro)
      SELECT $1, $2, $3, $4, $5, $6, $7, $8
      WHERE NOT EXISTS (
        SELECT 1 FROM vendas
        WHERE receita_id = $1
          AND data = $2
          AND produto = $3
          AND quantidade = $4
          AND preco_unitario = $5
          AND total = $6
          AND custo = $7
          AND lucro = $8
      )
    `, [
      receitaId,
      venda.data,
      receitaNome,
      venda.quantidade,
      venda.precoUnitario,
      venda.total,
      venda.custo,
      venda.lucro
    ]);
  }

  await pool.query("COMMIT");
  console.log(
    "Dados demonstrativos carregados; 12 meses de compras, producoes e vendas preservados."
  );
} catch (error) {
  await pool.query("ROLLBACK");
  throw error;
} finally {
  await pool.end();
}
