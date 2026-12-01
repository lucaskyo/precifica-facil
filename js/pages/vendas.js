/* Tela vendas.html: registra valores da venda sem modificar vendas anteriores. */
const formularioVenda = document.getElementById("formulario-venda");
const seletorReceitaVenda = document.getElementById("venda-receita");

function preencherPrecoVenda() {
  const receita = buscarReceita(seletorReceitaVenda.value);
  document.getElementById("venda-preco").value = receita ? receita.precoVenda : "";
}

async function mostrarVendas() {
  const hoje = obterDataAtual();
  let recentes;
  let totaisHoje;
  try {
    [recentes, totaisHoje] = await Promise.all([
      requisitarApi("/api/vendas?pagina=1&limite=6"),
      requisitarApi("/api/vendas?pagina=1&limite=1&inicio=" + hoje + "&fim=" + hoje)
    ]);
  } catch (erro) {
    mostrarMensagem("Não foi possível carregar as vendas. " + erro.message, true);
    return;
  }

  let linhas = "";
  for (const venda of recentes.items) {
    linhas += `
      <tr>
        <td>${formatarData(venda.data)}</td>
        <td><strong>${escaparHtml(venda.produto)}</strong></td>
        <td>${formatarNumero(venda.quantidade)}</td>
        <td>${formatarMoeda(venda.precoUnitario)}</td>
        <td>${formatarMoeda(venda.total)}</td>
        <td class="${venda.lucro < 0 ? "texto-vermelho" : "texto-verde"}">${formatarMoeda(venda.lucro)}</td>
      </tr>`;
  }
  document.getElementById("tabela-vendas").innerHTML = linhas || mostrarTabelaVazia(6, "Nenhuma venda registrada.");

  const margem = totaisHoje.totais.faturamento > 0
    ? totaisHoje.totais.lucro / totaisHoje.totais.faturamento * 100
    : 0;
  document.getElementById("vendas-faturamento").textContent = formatarMoeda(totaisHoje.totais.faturamento);
  document.getElementById("vendas-custo").textContent = formatarMoeda(totaisHoje.totais.custo);
  document.getElementById("vendas-lucro").textContent = formatarMoeda(totaisHoje.totais.lucro);
  document.getElementById("vendas-margem").textContent = formatarPorcentagem(margem);
}

async function registrarVenda(evento) {
  evento.preventDefault();
  const receita = buscarReceita(seletorReceitaVenda.value);
  const quantidade = Number(document.getElementById("venda-quantidade").value);
  const precoUnitario = Number(document.getElementById("venda-preco").value);
  const data = document.getElementById("venda-data").value;
  if (!receita || !formularioVenda.reportValidity() || !Number.isInteger(quantidade) || quantidade <= 0 || precoUnitario <= 0) {
    mostrarMensagem("Escolha a receita e informe quantidade, preço e data válidos.", true);
    return;
  }
  const indicadores = calcularIndicadoresReceita(receita);
  const total = arredondarDinheiro(quantidade * precoUnitario);
  const custo = arredondarDinheiro(quantidade * indicadores.custoPorUnidade);
  if (!Number.isFinite(total) || !Number.isFinite(custo)) {
    mostrarMensagem("Os valores informados são muito grandes. Confira a venda.", true);
    return;
  }
  try {
    const salvo = await requisitarApi("/api/vendas", {
      method: "POST",
      body: {
        receitaId: receita.id,
        data,
        quantidade,
        precoUnitario
      }
    });
    formularioVenda.reset();
    document.getElementById("venda-data").value = obterDataAtual();
    preencherPrecoVenda();
    mostrarVendas();
    mostrarMensagem("Venda registrada com sucesso!");
  } catch (erro) {
    mostrarMensagem("Não foi possível registrar a venda. " + erro.message, true);
  }
}

async function exportarVendas() {
  try {
    const arquivo = await requisitarArquivoApi("/api/vendas/export");
    const endereco = URL.createObjectURL(arquivo);
    const link = document.createElement("a");
    link.href = endereco;
    link.download = "relatorio-vendas.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(endereco); }, 1000);
    mostrarMensagem("Relatório exportado!");
  } catch (erro) {
    mostrarMensagem("Não foi possível exportar as vendas. " + erro.message, true);
  }
}

preencherReceitas(seletorReceitaVenda);
preencherPrecoVenda();
document.getElementById("venda-data").value = obterDataAtual();
seletorReceitaVenda.addEventListener("change", preencherPrecoVenda);
formularioVenda.addEventListener("submit", registrarVenda);
document.getElementById("exportar-vendas").addEventListener("click", exportarVendas);
dadosProntos.then(function () {
  preencherReceitas(seletorReceitaVenda);
  preencherPrecoVenda();
  mostrarVendas();
});
