CREATE INDEX IF NOT EXISTS vendas_data_id_idx
  ON vendas (data DESC, id DESC);

CREATE INDEX IF NOT EXISTS vendas_produto_data_id_idx
  ON vendas (produto, data DESC, id DESC);

CREATE INDEX IF NOT EXISTS compras_data_id_idx
  ON compras (data DESC, id DESC);

CREATE INDEX IF NOT EXISTS producoes_data_id_idx
  ON producoes (data DESC, id DESC);

CREATE INDEX IF NOT EXISTS receitas_data_atualizacao_idx
  ON receitas (data_atualizacao DESC);
