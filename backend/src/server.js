import { createPool } from "./db/pool.js";
import { createApp } from "./app.js";
import { config } from "./config.js";

const pool = createPool();
const app = createApp(pool);

const server = app.listen(config.port, () => {
  console.log(`API rodando em http://localhost:${config.port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  });
}
