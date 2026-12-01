/* Tela resumo.html: os cartões, o gráfico e o ranking usam o mesmo mês. */
const seletorMesResumo = document.getElementById("resumo-mes");
let consultaResumo = 0;

function preencherMesesResumo(meses, mesSelecionado) {
  const opcoes = new Set([obterDataAtual().slice(0, 7), ...meses]);
  seletorMesResumo.replaceChildren();
  for (const mes of [...opcoes].sort().reverse()) {
    const partes = mes.split("-");
    const data = new Date(Number(partes[0]), Number(partes[1]) - 1, 1);
    const rotulo = data.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    seletorMesResumo.add(new Option(rotulo, mes));
  }
  seletorMesResumo.value = mesSelecionado;
}

function mostrarGraficoSemanas(dadosSemanas, mes) {
  const partes = mes.split("-");
  const diasNoMes = new Date(Number(partes[0]), Number(partes[1]), 0).getDate();
  const semanas = [];
  for (let inicio = 1; inicio <= diasNoMes; inicio += 7) {
    semanas.push({
      inicio,
      fim: Math.min(inicio + 6, diasNoMes),
      faturamento: 0,
      custo: 0
    });
  }
  for (const semana of dadosSemanas) {
    const dadosSemana = semanas[semana.semana - 1];
    if (dadosSemana) {
      dadosSemana.faturamento = semana.faturamento;
      dadosSemana.custo = semana.custo;
    }
  }

  let maiorValor = 1;
  for (const semana of semanas) {
    maiorValor = Math.max(maiorValor, semana.faturamento, semana.custo);
  }
  let grafico = "";
  for (let indice = 0; indice < semanas.length; indice++) {
    const semana = semanas[indice];
    grafico += `
      <div class="grupo-grafico">
        <h3>Semana ${indice + 1} <span class="texto-secundario">(dias ${semana.inicio}–${semana.fim})</span></h3>
        <div class="linha-grafico">
          <progress class="barra-faturamento" max="${maiorValor}" value="${semana.faturamento}" aria-label="Faturamento da semana ${indice + 1}"></progress>
          <span>${formatarMoeda(semana.faturamento)}</span>
        </div>
        <div class="linha-grafico">
          <progress class="barra-custo" max="${maiorValor}" value="${semana.custo}" aria-label="Custo da semana ${indice + 1}"></progress>
          <span>${formatarMoeda(semana.custo)}</span>
        </div>
      </div>`;
  }
  document.getElementById("grafico-semanas").innerHTML = grafico;
}

function mostrarRankingProdutos(produtos) {
  let linhas = "";
  for (let indice = 0; indice < Math.min(5, produtos.length); indice++) {
    const produto = produtos[indice];
    linhas += `
      <div class="item-lista">
        <span class="posicao-ranking">${indice + 1}</span>
        <div class="ranking-produto"><strong>${escaparHtml(produto.nome)}</strong><p class="nota">${formatarNumero(produto.quantidade)} unidade(s) vendida(s)</p></div>
        <strong>${formatarMoeda(produto.faturamento)}</strong>
      </div>`;
  }
  document.getElementById("ranking-produtos").innerHTML =
    linhas || '<p class="estado-vazio">Nenhuma venda registrada neste mês.</p>';
}

async function mostrarResumoMensal() {
  const mes = seletorMesResumo.value || obterDataAtual().slice(0, 7);
  const consulta = ++consultaResumo;
  try {
    const resumo = await requisitarApi(
      "/api/vendas/resumo?mes=" + encodeURIComponent(mes)
    );
    if (consulta !== consultaResumo) {
      return;
    }
    preencherMesesResumo(resumo.meses, mes);
    document.getElementById("resumo-faturamento").textContent =
      formatarMoeda(resumo.totais.faturamento);
    document.getElementById("resumo-custo").textContent =
      formatarMoeda(resumo.totais.custo);
    document.getElementById("resumo-lucro").textContent =
      formatarMoeda(resumo.totais.lucro);
    document.getElementById("resumo-quantidade").textContent =
      formatarNumero(resumo.totais.quantidade);
    mostrarGraficoSemanas(resumo.semanas, mes);
    mostrarRankingProdutos(resumo.produtos);
  } catch (erro) {
    if (consulta === consultaResumo) {
      mostrarMensagem("Não foi possível carregar o resumo mensal. " + erro.message, true);
    }
  }
}

seletorMesResumo.addEventListener("change", mostrarResumoMensal);
dadosProntos.then(mostrarResumoMensal);
