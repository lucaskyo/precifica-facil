CREATE TABLE IF NOT EXISTS ingredientes (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  marca TEXT NOT NULL DEFAULT '',
  unidade TEXT NOT NULL,
  estoque NUMERIC(18, 6) NOT NULL DEFAULT 0,
  estoque_minimo NUMERIC(18, 6) NOT NULL DEFAULT 0,
  preco_unitario NUMERIC(18, 6) NOT NULL DEFAULT 0,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS receitas (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  rendimento NUMERIC(18, 6) NOT NULL,
  unidade_rendimento TEXT NOT NULL,
  custo_total NUMERIC(18, 6) NOT NULL DEFAULT 0,
  preco_venda NUMERIC(18, 6) NOT NULL DEFAULT 0,
  data_atualizacao DATE NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS receita_ingredientes (
  receita_id TEXT NOT NULL REFERENCES receitas(id) ON DELETE CASCADE,
  ingrediente_id TEXT NOT NULL REFERENCES ingredientes(id),
  quantidade NUMERIC(18, 6) NOT NULL CHECK (quantidade >= 0),
  PRIMARY KEY (receita_id, ingrediente_id)
);

CREATE TABLE IF NOT EXISTS compras (
  id BIGSERIAL PRIMARY KEY,
  ingrediente_id TEXT NOT NULL REFERENCES ingredientes(id),
  data DATE NOT NULL,
  quantidade NUMERIC(18, 6) NOT NULL CHECK (quantidade > 0),
  unidade TEXT NOT NULL,
  preco_total NUMERIC(18, 6) NOT NULL CHECK (preco_total > 0),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS producoes (
  id BIGSERIAL PRIMARY KEY,
  receita_id TEXT REFERENCES receitas(id) ON DELETE SET NULL,
  receita_nome TEXT NOT NULL,
  data DATE NOT NULL,
  lotes NUMERIC(18, 6) NOT NULL CHECK (lotes > 0),
  quantidade_produzida NUMERIC(18, 6) NOT NULL CHECK (quantidade_produzida >= 0),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS producao_ingredientes (
  producao_id BIGINT NOT NULL REFERENCES producoes(id) ON DELETE CASCADE,
  ingrediente_id TEXT NOT NULL REFERENCES ingredientes(id),
  quantidade NUMERIC(18, 6) NOT NULL CHECK (quantidade >= 0),
  PRIMARY KEY (producao_id, ingrediente_id)
);

CREATE TABLE IF NOT EXISTS vendas (
  id BIGSERIAL PRIMARY KEY,
  receita_id TEXT REFERENCES receitas(id) ON DELETE SET NULL,
  data DATE NOT NULL,
  produto TEXT NOT NULL,
  quantidade NUMERIC(18, 6) NOT NULL CHECK (quantidade > 0),
  preco_unitario NUMERIC(18, 6) NOT NULL CHECK (preco_unitario >= 0),
  total NUMERIC(18, 6) NOT NULL CHECK (total >= 0),
  custo NUMERIC(18, 6) NOT NULL CHECK (custo >= 0),
  lucro NUMERIC(18, 6) NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
