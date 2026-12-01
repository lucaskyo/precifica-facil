/* Tela compras.html: uma compra aumenta o estoque e atualiza o preço unitário. */
const formularioCompra = document.getElementById("formulario-compra");
const seletorIngredienteCompra = document.getElementById("compra-ingrediente");
const COMPRAS_POR_PAGINA = 20;
let paginaCompras = 1;
let totalPaginasCompras = 1;
let consultaCompras = 0;

function mostrarUnidadeCompra() {
  const ingrediente = buscarIngrediente(seletorIngredienteCompra.value);
  let texto = "Cadastre um ingrediente na tela Ingredientes.";
  if (ingrediente) {
    texto = "Informe a quantidade em " + ingrediente.unidade + ".";
  }
  document.getElementById("compra-unidade").textContent = texto;
}

async function mostrarCompras() {
  const consulta = ++consultaCompras;
  let resultado;
  try {
    resultado = await requisitarApi(
      "/api/compras?pagina=" + paginaCompras + "&limite=" + COMPRAS_POR_PAGINA
    );
  } catch (erro) {
    if (consulta === consultaCompras) {
      mostrarMensagem("Não foi possível carregar as compras. " + erro.message, true);
    }
    return;
  }
  if (consulta !== consultaCompras) {
    return;
  }

  let linhas = "";
  for (const compra of resultado.items) {
    const precoUnitario = compra.precoTotal / compra.quantidade;
    linhas += `
      <tr>
        <td>${formatarData(compra.data)}</td>
        <td><strong>${escaparHtml(compra.ingrediente)}</strong></td>
        <td>${formatarNumero(compra.quantidade)} ${escaparHtml(compra.unidade)}</td>
        <td>${formatarMoeda(compra.precoTotal)}</td>
        <td>${formatarPrecoUnitario(precoUnitario)} / ${escaparHtml(compra.unidade)}</td>
      </tr>`;
  }
  document.getElementById("tabela-compras").innerHTML = linhas || mostrarTabelaVazia(5, "Nenhuma compra registrada.");
  totalPaginasCompras = resultado.totalPaginas;
  const primeiraLinha = resultado.total === 0 ? 0 : (paginaCompras - 1) * COMPRAS_POR_PAGINA + 1;
  const ultimaLinha = (paginaCompras - 1) * COMPRAS_POR_PAGINA + resultado.items.length;
  document.getElementById("compras-contagem").textContent =
    "Exibindo " + primeiraLinha + "–" + ultimaLinha + " de " + resultado.total + " compras";
  document.getElementById("compras-pagina-atual").textContent =
    paginaCompras + " / " + totalPaginasCompras;
  document.getElementById("compras-pagina-anterior").disabled = paginaCompras === 1;
  document.getElementById("compras-proxima-pagina").disabled =
    paginaCompras === totalPaginasCompras;
}

async function registrarCompra(evento) {
  evento.preventDefault();
  const ingrediente = buscarIngrediente(seletorIngredienteCompra.value);
  const quantidade = Number(document.getElementById("compra-quantidade").value);
  const precoTotal = Number(document.getElementById("compra-preco").value);
  const data = document.getElementById("compra-data").value;

  if (!ingrediente || !formularioCompra.reportValidity() || quantidade <= 0 || precoTotal <= 0) {
    mostrarMensagem("Escolha um ingrediente e informe quantidade, preço e data válidos.", true);
    return;
  }
  let resultado;
  try {
    resultado = await requisitarApi("/api/compras", {
      method: "POST",
      body: {
        ingredienteId: ingrediente.id,
        data,
        quantidade,
        precoTotal
      }
    });
  } catch (erro) {
    mostrarMensagem("Não foi possível registrar a compra. " + erro.message, true);
    return;
  }
  ingrediente.estoque = resultado.ingrediente.estoque;
  ingrediente.precoUnitario = resultado.ingrediente.precoUnitario;
  paginaCompras = 1;
  formularioCompra.reset();
  document.getElementById("compra-data").value = obterDataAtual();
  mostrarUnidadeCompra();
  mostrarCompras();
  mostrarMensagem("Compra registrada e estoque atualizado!");
}

preencherIngredientes(seletorIngredienteCompra);
document.getElementById("compra-data").value = obterDataAtual();
seletorIngredienteCompra.addEventListener("change", mostrarUnidadeCompra);
formularioCompra.addEventListener("submit", registrarCompra);
document.getElementById("compras-pagina-anterior").addEventListener("click", function () {
  if (paginaCompras > 1) {
    paginaCompras -= 1;
    mostrarCompras();
  }
});
document.getElementById("compras-proxima-pagina").addEventListener("click", function () {
  if (paginaCompras < totalPaginasCompras) {
    paginaCompras += 1;
    mostrarCompras();
  }
});
dadosProntos.then(function () {
  preencherIngredientes(seletorIngredienteCompra);
  mostrarUnidadeCompra();
  mostrarCompras();
});
