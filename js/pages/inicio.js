/* Tela index.html: indicadores do mês atual e atividades registradas. */
let respostaDashboard;

function obterDashboard() {
  if (!respostaDashboard) {
    const mes = obterDataAtual().slice(0, 7);
    respostaDashboard = requisitarApi("/api/dashboard?mes=" + encodeURIComponent(mes)).catch((erro) => {
      respostaDashboard = null;
      throw erro;
    });
  }
  return respostaDashboard;
}

async function mostrarIndicadoresInicio() {
  try {
    const resultado = await obterDashboard();
    document.getElementById("inicio-faturamento").textContent =
      formatarMoeda(resultado.totais.faturamento);
    document.getElementById("inicio-lucro").textContent =
      formatarMoeda(resultado.totais.lucro);
    document.getElementById("inicio-quantidade").textContent =
      formatarNumero(resultado.totais.quantidade);
  } catch (erro) {
    mostrarMensagem("Não foi possível carregar os indicadores. " + erro.message, true);
  }
  document.getElementById("inicio-receitas").textContent = dados.receitas.length;
}

function mostrarAlertasInicio() {
  const ingredientesEmAlerta = dados.ingredientes.filter(function (ingrediente) {
    return obterStatusEstoque(ingrediente) !== "normal";
  });
  ingredientesEmAlerta.sort(function (primeiro, segundo) {
    const prioridadePrimeiro = obterStatusEstoque(primeiro) === "critico" ? 0 : 1;
    const prioridadeSegundo = obterStatusEstoque(segundo) === "critico" ? 0 : 1;
    return prioridadePrimeiro - prioridadeSegundo;
  });
  let alertas = "";
  for (const ingrediente of ingredientesEmAlerta.slice(0, 3)) {
    alertas += `
      <div class="item-lista">
        <div><strong>${escaparHtml(ingrediente.nome)}</strong><p class="nota">Mínimo: ${formatarNumero(ingrediente.estoqueMinimo)} ${escaparHtml(ingrediente.unidade)}</p></div>
        <div><p>${formatarNumero(ingrediente.estoque)} ${escaparHtml(ingrediente.unidade)}</p>${criarSeloEstoque(ingrediente)}</div>
      </div>`;
  }
  document.getElementById("inicio-alertas").innerHTML = alertas || '<p class="estado-vazio">Nenhum alerta de estoque.</p>';
}

async function mostrarAtividadesInicio() {
  let atividades;
  try {
    atividades = (await obterDashboard()).atividades;
  } catch (erro) {
    mostrarMensagem("Não foi possível carregar as atividades. " + erro.message, true);
    return;
  }
  let linhas = "";
  for (const atividade of atividades) {
    linhas += `<div class="atividade"><p>${escaparHtml(atividade.texto)}</p><p class="nota">${formatarData(atividade.data)}</p></div>`;
  }
  document.getElementById("inicio-atividades").innerHTML = linhas || '<p class="estado-vazio">Nenhuma atividade registrada.</p>';
}

document.getElementById("data-atual").textContent = new Date().toLocaleDateString("pt-BR", {
  weekday: "long", day: "numeric", month: "long", year: "numeric"
});
dadosProntos.then(function () {
  mostrarIndicadoresInicio();
  mostrarAlertasInicio();
  mostrarAtividadesInicio();
});
