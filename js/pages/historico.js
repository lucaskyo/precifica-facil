/* Tela historico.html: filtros, totais e paginação da lista de vendas. */
const VENDAS_POR_PAGINA = 8;
let paginaAtual = 1;
let totalPaginasHistorico = 1;
let ultimaConsulta = 0;
const seletorProdutoHistorico = document.getElementById("historico-produto");

function preencherProdutosHistorico(nomes) {
  const selecionado = seletorProdutoHistorico.value;
  seletorProdutoHistorico.replaceChildren(new Option("Todos os produtos", ""));
  for (const nome of nomes) {
    seletorProdutoHistorico.add(new Option(nome, nome));
  }
  seletorProdutoHistorico.value = nomes.includes(selecionado) ? selecionado : "";
}

async function mostrarHistorico() {
  const consulta = ++ultimaConsulta;
  const parametros = new URLSearchParams({
    pagina: String(paginaAtual),
    limite: String(VENDAS_POR_PAGINA)
  });
  const inicio = document.getElementById("historico-inicio").value;
  const fim = document.getElementById("historico-fim").value;
  const produto = seletorProdutoHistorico.value;
  if (inicio) parametros.set("inicio", inicio);
  if (fim) parametros.set("fim", fim);
  if (produto) parametros.set("produto", produto);

  try {
    const resultado = await requisitarApi("/api/vendas?" + parametros.toString());
    if (consulta !== ultimaConsulta) {
      return;
    }
    if (paginaAtual > resultado.totalPaginas) {
      paginaAtual = resultado.totalPaginas;
      mostrarHistorico();
      return;
    }
    preencherProdutosHistorico(resultado.produtos);

    let linhas = "";
    for (const venda of resultado.items) {
      linhas += `
        <tr>
          <td>${formatarData(venda.data)}</td>
          <td><strong>${escaparHtml(venda.produto)}</strong></td>
          <td>${formatarNumero(venda.quantidade)}</td>
          <td>${formatarMoeda(venda.precoUnitario)}</td>
          <td>${formatarMoeda(venda.total)}</td>
          <td>${formatarMoeda(venda.custo)}</td>
          <td class="${venda.lucro < 0 ? "texto-vermelho" : "texto-verde"}">${formatarMoeda(venda.lucro)}</td>
        </tr>`;
    }
    document.getElementById("tabela-historico").innerHTML =
      linhas || mostrarTabelaVazia(7, "Nenhuma venda encontrada para esse filtro.");

    document.getElementById("historico-quantidade").textContent =
      formatarNumero(resultado.totais.quantidade);
    document.getElementById("historico-receita").textContent =
      formatarMoeda(resultado.totais.faturamento);
    document.getElementById("historico-custo").textContent =
      formatarMoeda(resultado.totais.custo);
    document.getElementById("historico-lucro").textContent =
      formatarMoeda(resultado.totais.lucro);

    const primeiraLinha = resultado.total === 0 ? 0 : (paginaAtual - 1) * VENDAS_POR_PAGINA + 1;
    const ultimaLinha = (paginaAtual - 1) * VENDAS_POR_PAGINA + resultado.items.length;
    totalPaginasHistorico = resultado.totalPaginas;
    document.getElementById("historico-contagem").textContent =
      "Exibindo " + primeiraLinha + "–" + ultimaLinha + " de " + resultado.total + " vendas";
    document.getElementById("pagina-atual").textContent =
      paginaAtual + " / " + resultado.totalPaginas;
    document.getElementById("pagina-anterior").disabled = paginaAtual === 1;
    document.getElementById("proxima-pagina").disabled =
      paginaAtual === resultado.totalPaginas;
  } catch (erro) {
    if (consulta !== ultimaConsulta) {
      return;
    }
    mostrarMensagem("Não foi possível carregar o histórico de vendas. " + erro.message, true);
  }
}

document.getElementById("formulario-filtros").addEventListener("submit", function (evento) {
  evento.preventDefault();
  const inicio = document.getElementById("historico-inicio").value;
  const fim = document.getElementById("historico-fim").value;
  if (inicio && fim && inicio > fim) {
    mostrarMensagem("A data inicial deve ser anterior ou igual à data final.", true);
    return;
  }
  paginaAtual = 1;
  mostrarHistorico();
});
document.getElementById("pagina-anterior").addEventListener("click", function () {
  if (paginaAtual > 1) {
    paginaAtual -= 1;
    mostrarHistorico();
  }
});
document.getElementById("proxima-pagina").addEventListener("click", function () {
  if (paginaAtual < totalPaginasHistorico) {
    paginaAtual += 1;
    mostrarHistorico();
  }
});
dadosProntos.then(mostrarHistorico);
