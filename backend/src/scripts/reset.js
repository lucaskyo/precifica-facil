import { createPool } from "../db/pool.js";

const confirmation = process.argv.includes("--confirm=apagar-tudo");

if (!confirmation) {
  console.error(
    "Operacao cancelada. Use: npm run reset -- --confirm=apagar-tudo"
  );
  process.exit(2);
}

const pool = createPool();

try {
  await pool.query("BEGIN");
  await pool.query(`
    TRUNCATE TABLE
      vendas,
      producao_ingredientes,
      producoes,
      compras,
      receita_ingredientes,
      receitas,
      ingredientes
    RESTART IDENTITY CASCADE
  `);
  await pool.query("COMMIT");
  console.log("Todos os dados foram apagados. O banco esta pronto para comecar do zero.");
} catch (error) {
  await pool.query("ROLLBACK");
  throw error;
} finally {
  await pool.end();
}
