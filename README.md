# Precifica Fácil 🧑‍🍳

![HTML5](https://img.shields.io/badge/html5-%23E34F26.svg?style=for-the-badge&logo=html5&logoColor=white)
![CSS](https://img.shields.io/badge/css-%23663399.svg?style=for-the-badge&logo=css&logoColor=white)
![JavaScript](https://img.shields.io/badge/javascript-%23323330.svg?style=for-the-badge&logo=javascript&logoColor=%23F7DF1E)
![NodeJS](https://img.shields.io/badge/node.js-%236DA55F.svg?style=for-the-badge&logo=node.js&logoColor=white)
![Postgres](https://img.shields.io/badge/postgres-%23316192.svg?style=for-the-badge&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/docker-%230db7ed.svg?style=for-the-badge&logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/github%20actions-%232671E5.svg?style=for-the-badge&logo=githubactions&logoColor=white)

[Leia este README em português](#português)

Complete web system for bakery management: manage recipes, ingredients, inventory, production, and sales, from pricing to profit reports.

## 📌 Features

- Main Dashboard: Monitor revenue, estimated profit, units sold, registered recipes, inventory alerts, and recent activities in real time.
- Smart Registration: Register recipes with ingredients and yield, automatically calculating total cost, cost per unit, estimated profit, and profit margin based on the sale price.
- Inventory Control: Full management of recipes, ingredients, inventory, and purchases, with dynamic quantity adjustments.
- Inventory Validation: Automatically check whether there are enough ingredients in inventory to produce recipes.
- Sales History: Complete sales records with search tools, advanced filters, and pagination.
- Monthly Summary: Consolidated indicators, weekly progress, best-selling product ranking, and sales report export.
- Persistence in PostgreSQL through the backend API.
- Light and dark theme switching, with the preference saved in the browser and support for the system preference.

## 📁 Project structure

```text
.
├── index.html              # Entry point that redirects to the application
├── pages/
│   ├── index.html          # Main dashboard
│   ├── ingredientes.html   # Ingredient registration
│   ├── compras.html        # Purchase records and history
│   ├── receitas.html       # Recipe list
│   ├── nova-receita.html   # Recipe registration
│   ├── producao.html       # Production simulation and registration
│   ├── estoque.html        # Inventory control
│   ├── vendas.html         # Sales records and report
│   ├── historico.html      # Sales history
│   └── resumo.html         # Monthly summary
├── style.css               # Entry point for global styles
├── assets/
│   └── css/
│       ├── base.css        # Variables, reset, and typography
│       ├── layout.css      # Layout and sidebar
│       ├── components.css  # Buttons, cards, forms, and tables
│       ├── pages.css       # Screen-specific components
│       └── responsive.css  # Rules for smaller screens
└── js/
    ├── dados.js            # Data model, reading, and writing
    ├── core/
    │   ├── formatacao.js   # Formatting and presentation utilities
    │   ├── consultas.js    # Queries and control population
    │   ├── calculos.js     # Shared calculation rules
    │   └── interface.js    # Messages, modals, and common behavior
    └── pages/
        ├── inicio.js       # Dashboard
        ├── ingredientes.js # Ingredient management
        ├── compras.js      # Purchase management
        ├── receitas.js     # Recipe listing
        ├── nova-receita.js # Recipe registration
        ├── producao.js     # Production control
        ├── estoque.js      # Inventory control
        ├── vendas.js       # Sales records
        ├── historico.js    # Sales history
        └── resumo.js       # Monthly indicators
```

## Data storage

Business data is stored in PostgreSQL through the backend API. The browser does not persist or read the application records from `localStorage`.

> The initial data is for demonstration purposes. Check ingredients, costs, recipes, and prices before using the values for real-world purposes.

## API and PostgreSQL

The project includes a Node.js API integrated with PostgreSQL in `backend/`. The frontend loads and saves business data through the API.

```text
backend/
├── migrations/       # Table structure
├── src/app.js        # HTTP routes
├── src/db/pool.js    # PostgreSQL connection
├── src/scripts/      # Migration and demonstration data
└── test/app.test.js  # Isolated HTTP tests
```

To configure:

1. Copy `backend/.env.example` to `backend/.env`.
2. Set `DATABASE_URL` and `CORS_ORIGIN`.
3. Install dependencies with `cd backend && npm install`.
4. Run `npm run migrate`.
5. Optionally run `npm run seed`.
6. Start the API with `npm run dev`.
7. To remove all application data without deleting the tables, run `npm run reset -- --confirm=apagar-tudo`.

The API exposes `/api/health`, ingredient and recipe catalogs, and resource-specific transactional operations. Sales and purchases are queried with server-side pagination; monthly sales totals are aggregated in PostgreSQL. `PUT /api/data` is reserved for importing legacy browser data into an empty database.

---

<a id="português"></a>

## PT-BR

Sistema web completo para gestão de confeitarias: Controle de receitas, insumos, estoque, produção e vendas,  da precificação ao relatório de lucros.

## 📌 Funcionalidades

- Painel Principal: Acompanhe em tempo real o faturamento, lucro estimado, unidades vendidas, receitas cadastradas, alertas de estoque e atividades recentes.
- Cadastro Inteligente: Registro de receitas com ingredientes e rendimento, calculando automaticamente o custo total, custo por unidade, lucro estimado e margem de lucro com base no preço de venda.
- Controle de Estoque: Gerenciamento completo de receitas, ingredientes, estoque e compras, com ajuste dinâmico de quantidades.
- Validação de Estoque: Verificação automática se há ingredientes suficientes em estoque para a produção das receitas.
- Histórico de Vendas: Registro completo de vendas com ferramentas de busca, filtros avançados e paginação.
- Resumo Mensal: Indicadores consolidados, evolução semanal, ranking de produtos mais vendidos e exportação de relatórios de vendas.
- Persistência dos dados em PostgreSQL por meio da API backend.
- Alternância entre tema claro e escuro, com preferência salva no navegador e suporte à preferência do sistema.

## 📁 Estrutura do projeto

```text
.
├── index.html              # Entrada que redireciona para a aplicação
├── pages/
│   ├── index.html          # Dashboard inicial
│   ├── ingredientes.html   # Cadastro de ingredientes
│   ├── compras.html        # Registro e histórico de compras
│   ├── receitas.html       # Lista de receitas
│   ├── nova-receita.html   # Cadastro de receitas
│   ├── producao.html       # Simulação e registro de produção
│   ├── estoque.html        # Controle de estoque
│   ├── vendas.html         # Registro e relatório de vendas
│   ├── historico.html      # Histórico de vendas
│   └── resumo.html         # Resumo mensal
├── style.css               # Ponto de entrada dos estilos globais
├── assets/
│   └── css/
│       ├── base.css        # Variáveis, reset e tipografia
│       ├── layout.css      # Estrutura e menu lateral
│       ├── components.css  # Botões, cards, formulários e tabelas
│       ├── pages.css       # Componentes específicos das telas
│       └── responsive.css  # Regras para telas menores
└── js/
    ├── dados.js            # Modelo, leitura e gravação dos dados
    ├── core/
    │   ├── formatacao.js   # Formatação e utilitários de apresentação
    │   ├── consultas.js    # Consultas e preenchimento de controles
    │   ├── calculos.js     # Regras de cálculo compartilhadas
    │   └── interface.js    # Mensagens, modais e comportamento comum
    └── pages/
        ├── inicio.js       # Dashboard
        ├── ingredientes.js # Gerenciamento de ingredientes
        ├── compras.js     # Gerenciamento de compras
        ├── receitas.js    # Listagem de receitas
        ├── nova-receita.js # Cadastro de receitas
        ├── producao.js    # Controle de produção
        ├── estoque.js     # Controle de estoque
        ├── vendas.js      # Registro de vendas
        ├── historico.js   # Histórico de vendas
        └── resumo.js      # Indicadores mensais
```

## Armazenamento dos dados

Os dados comerciais são armazenados no PostgreSQL por meio da API backend. O navegador não persiste nem lê os registros da aplicação pelo `localStorage`.

> Os dados iniciais são demonstrativos. Confira ingredientes, custos, receitas e preços antes de utilizar os valores para fins reais.

## API e PostgreSQL

O projeto inclui uma API Node.js integrada ao PostgreSQL em `backend/`. O frontend carrega e salva os dados comerciais pela API.

```text
backend/
├── migrations/       # Estrutura das tabelas
├── src/app.js        # Rotas HTTP
├── src/db/pool.js    # Conexao PostgreSQL
├── src/scripts/       # Migracao e dados demonstrativos
└── test/app.test.js  # Testes HTTP isolados
```

Para configurar:

1. Copie `backend/.env.example` para `backend/.env`.
2. Informe `DATABASE_URL` e `CORS_ORIGIN`.
3. Instale as dependencias com `cd backend && npm install`.
4. Execute `npm run migrate`.
5. Opcionalmente execute `npm run seed`.
6. Inicie a API com `npm run dev`.
7. Para apagar todos os dados mantendo as tabelas, execute `npm run reset -- --confirm=apagar-tudo`.

A API expõe `/api/health`, os catálogos de ingredientes e receitas e operações transacionais por recurso. Histórico de vendas e compras usam paginação no servidor; os totais mensais de vendas são agregados no PostgreSQL. `PUT /api/data` fica reservado à importação de dados legados do navegador para um banco vazio.
