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

  await pool.query("COMMIT");
  console.log("Dados demonstrativos ausentes carregados; registros existentes preservados.");
} catch (error) {
  await pool.query("ROLLBACK");
  throw error;
} finally {
  await pool.end();
}
