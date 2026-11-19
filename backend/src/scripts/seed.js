import { createPool } from "../db/pool.js";

const pool = createPool();

const ingredientes = [
  ["farinha", "Farinha de Trigo", "Dona Benta", "kg", 1.2, 2, 6.5],
  ["acucar", "Acucar Refinado", "Caravelas", "kg", 12, 5, 4.2],
  ["ovos", "Ovos", "Granja Mantiqueira", "duzia", 4, 2, 9.8]
];

try {
  await pool.query("BEGIN");
  for (const [id, nome, marca, unidade, estoque, minimo, preco] of ingredientes) {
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
        preco_unitario = EXCLUDED.preco_unitario
    `, [id, nome, marca, unidade, estoque, minimo, preco]);
  }
  await pool.query("COMMIT");
  console.log("Dados demonstrativos carregados.");
} catch (error) {
  await pool.query("ROLLBACK");
  throw error;
} finally {
  await pool.end();
}
