const baseUrl = "https://grupo-miranda.sfo3.cdn.digitaloceanspaces.com/";

let imagens = [];
let imagensFiltradas = [];
let gruposAtuais = [];
let gruposRenderizados = 0;
let imagemVisualizada = null;
let indiceVisualizado = -1;

const IMAGENS_POR_LOTE = 12;
const GRUPOS_POR_LOTE = 30;

async function carregarXml() {
  try {
    const resposta = await fetch(`lista.xml?atualizacao=${Date.now()}`, {
      cache: "no-store"
    });

    if (!resposta.ok) {
      throw new Error(`Nao foi possivel carregar lista.xml: HTTP ${resposta.status}`);
    }

    const textoXml = await resposta.text();

    imagens = extrairImagensDoXml(textoXml);

    imagensFiltradas = imagens;
    filtrarImagens();

  } catch (erro) {
    console.error(erro);

    document.getElementById("contador").textContent =
      "Erro ao carregar XML.";
  }
}

function extrairImagensDoXml(textoXml) {

  const imagensExtraidas = [];
  const regexKey = /<Contents>([\s\S]*?)<\/Contents>/g;
  let resultado;
  let index = 0;

  while ((resultado = regexKey.exec(textoXml)) !== null) {

    const bloco = resultado[1];
    const keyEncontrada = bloco.match(/<Key>([\s\S]*?)<\/Key>/);
    if (!keyEncontrada) continue;
    const caminho = corrigirCodificacao(decodificarXml(keyEncontrada[1].trim()));

    if (!/\.(jpg|jpeg|png|webp|gif)$/i.test(caminho)) {
      continue;
    }

    const separador = caminho.indexOf("/");
    const sku = separador >= 0 ? caminho.slice(0, separador) : "sem-sku";
    const arquivo = separador >= 0 ? caminho.slice(separador + 1) : caminho;
    const url = baseUrl + caminho.split("/").map(encodeURIComponent).join("/");
    const extensaoEncontrada = arquivo.match(/\.([^.]+)$/);
    const dataEncontrada = bloco.match(/<LastModified>([^<]+)<\/LastModified>/);
    const dataModificacao = dataEncontrada ? new Date(dataEncontrada[1]) : null;

    imagensExtraidas.push({
      nome: `Imagem ${index + 1}`,
      sku,
      arquivo,
      key: caminho,
      url,
      extensao: extensaoEncontrada ? extensaoEncontrada[1].toLowerCase() : "",
      dataModificacao,
      timestamp: dataModificacao && !Number.isNaN(dataModificacao.getTime()) ? dataModificacao.getTime() : 0,
      busca: `${sku} ${arquivo} ${caminho}`.toLowerCase()
    });

    index++;
  }

  return imagensExtraidas;
}

function decodificarXml(texto) {

  return texto
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function corrigirCodificacao(texto) {
  if (!/[ÃÂ]/.test(texto)) {
    return texto;
  }

  try {
    return decodeURIComponent(
      Array.from(texto)
        .map(caractere => `%${caractere.charCodeAt(0).toString(16).padStart(2, "0")}`)
        .join("")
    );
  } catch (erro) {
    return texto;
  }
}

function agruparPorSku(lista) {

  const grupos = new Map();

  lista.forEach(imagem => {

    if (!grupos.has(imagem.sku)) {
      grupos.set(imagem.sku, []);
    }

    grupos.get(imagem.sku).push(imagem);
  });

  return Array.from(grupos.entries());
}

function pegarFormatoSelecionado() {
  return document.getElementById("formato").value;
}

function gerarTextoParaCopiar(imagem) {

  const formato = pegarFormatoSelecionado();

  if (formato === "html") {
    return `<img src="${imagem.url}">`;
  }

  if (formato === "key") {
    return imagem.key;
  }

  return imagem.url;
}

async function copiarTexto(texto) {

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto);
      mostrarAviso("Copiado!");
      return;
    }

    const campoTemporario = document.createElement("textarea");

    campoTemporario.value = texto;
    campoTemporario.setAttribute("readonly", "");
    campoTemporario.style.position = "fixed";
    campoTemporario.style.left = "-9999px";
    campoTemporario.style.top = "0";

    document.body.appendChild(campoTemporario);
    campoTemporario.focus();
    campoTemporario.select();

    const copiou = document.execCommand("copy");

    document.body.removeChild(campoTemporario);

    if (!copiou) {
      throw new Error("Nao foi possivel copiar automaticamente.");
    }

    mostrarAviso("Copiado!");

  } catch (erro) {
    console.error(erro);
    window.prompt("Copie o link abaixo:", texto);
  }
}

function mostrarAviso(texto) {

  const aviso = document.getElementById("aviso");

  aviso.innerText = texto;
  aviso.style.display = "block";

  setTimeout(() => {
    aviso.style.display = "none";
  }, 1500);
}

function criarMural(lista) {

  const galeria = document.getElementById("galeria");

  galeria.textContent = "";

  gruposAtuais = agruparPorSku(lista);
  gruposRenderizados = 0;

  const comData = lista.filter(imagem => imagem.timestamp).length;
  document.getElementById("contador").textContent =
    `${lista.length} imagens em ${gruposAtuais.length} SKUs${comData ? ` • ${comData} com data de envio` : " • execute atualizar_lista.bat para ativar filtros por data"}`;

  renderizarMaisGrupos();
}

function renderizarMaisGrupos() {

  const galeria = document.getElementById("galeria");
  const botaoAntigo = galeria.querySelector(".carregar-mais-grupos");

  if (botaoAntigo) {
    botaoAntigo.remove();
  }

  const fragmento = document.createDocumentFragment();
  const lote = gruposAtuais.slice(
    gruposRenderizados,
    gruposRenderizados + GRUPOS_POR_LOTE
  );

  lote.forEach(([sku, imagensDoSku]) => {

    const grupo = criarGrupoSku(sku, imagensDoSku);

    fragmento.appendChild(grupo);

    renderizarLote(grupo, imagensDoSku);
  });

  galeria.appendChild(fragmento);
  gruposRenderizados += lote.length;

  if (gruposRenderizados < gruposAtuais.length) {

    const botaoMais = document.createElement("button");

    botaoMais.className = "carregar-mais carregar-mais-grupos";
    botaoMais.textContent = `Carregar mais SKUs (${gruposAtuais.length - gruposRenderizados} restantes)`;
    botaoMais.onclick = renderizarMaisGrupos;

    galeria.appendChild(botaoMais);
  }
}

function criarGrupoSku(sku, imagensDoSku) {

  const grupo = document.createElement("section");
  grupo.className = "grupo-sku";
  grupo.dataset.offset = "0";

  const topo = document.createElement("div");
  topo.className = "topo-sku";

  const tituloBox = document.createElement("div");
  const titulo = document.createElement("h2");
  const quantidade = document.createElement("span");
  const botaoCopiar = document.createElement("button");
  const grid = document.createElement("div");

  titulo.textContent = sku;
  const maisRecente = imagensDoSku.reduce((maior, imagem) => Math.max(maior, imagem.timestamp), 0);
  quantidade.textContent = `${imagensDoSku.length} imagens${maisRecente ? ` • última em ${formatarData(maisRecente)}` : ""}`;
  botaoCopiar.className = "copiar-sku";
  botaoCopiar.textContent = "Copiar links SKU";
  grid.className = "galeria-sku";

  botaoCopiar.onclick = () => {
    copiarTexto(imagensDoSku.map(img => img.url).join("\n"));
  };

  tituloBox.appendChild(titulo);
  tituloBox.appendChild(quantidade);
  topo.appendChild(tituloBox);
  topo.appendChild(botaoCopiar);
  grupo.appendChild(topo);
  grupo.appendChild(grid);

  return grupo;
}

function renderizarLote(grupo, imagensDoSku) {

  const grid = grupo.querySelector(".galeria-sku");

  let offset = parseInt(grupo.dataset.offset);

  const lote = imagensDoSku.slice(
    offset,
    offset + IMAGENS_POR_LOTE
  );

  const fragmento = document.createDocumentFragment();

  lote.forEach(imagem => {

    const card = document.createElement("div");
    const img = document.createElement("img");
    const info = document.createElement("div");
    const nome = document.createElement("strong");
    const detalhes = document.createElement("small");
    const botaoCopiar = document.createElement("button");

    card.className = "card";
    info.className = "card-info";

    img.loading = "lazy";
    img.decoding = "async";
    img.src = imagem.url;
    img.alt = imagem.arquivo;
    img.onerror = () => {
      img.onerror = null;
      img.removeAttribute("src");
      img.alt = "";
      img.classList.add("imagem-indisponivel");
      card.classList.add("card-imagem-indisponivel");
    };

    nome.textContent = imagem.arquivo;
    detalhes.textContent = `${imagem.extensao.toUpperCase()}${imagem.timestamp ? ` • adicionada em ${formatarData(imagem.timestamp)}` : " • data indisponível"}`;
    botaoCopiar.textContent = "Copiar link";

    botaoCopiar.onclick = () => {
      copiarTexto(gerarTextoParaCopiar(imagem));
    };

    img.onclick = () => abrirVisualizador(imagem);

    info.appendChild(nome);
    info.appendChild(detalhes);
    info.appendChild(botaoCopiar);
    card.appendChild(img);
    card.appendChild(info);
    fragmento.appendChild(card);
  });

  grid.appendChild(fragmento);

  offset += lote.length;

  grupo.dataset.offset = offset;

  let botaoMais = grupo.querySelector(".carregar-mais");

  if (botaoMais) {
    botaoMais.remove();
  }

  if (offset < imagensDoSku.length) {

    botaoMais = document.createElement("button");

    botaoMais.className = "carregar-mais";

    botaoMais.innerText = "Carregar mais";

    botaoMais.onclick = () => {
      renderizarLote(grupo, imagensDoSku);
    };

    grupo.appendChild(botaoMais);
  }
}

let timerBusca;

function filtrarImagens() {

  clearTimeout(timerBusca);

  timerBusca = setTimeout(() => {

    const termo = document
      .getElementById("busca")
      .value
      .toLowerCase()
      .trim();

    const periodo = document.getElementById("periodo").value;
    const tipoArquivo = document.getElementById("tipoArquivo").value;
    const ordenacao = document.getElementById("ordenacao").value;
    const limiteData = periodo === "todos" ? 0 : Date.now() - Number(periodo) * 86400000;

    imagensFiltradas = imagens.filter(imagem => {
      const correspondeBusca = imagem.busca.includes(termo);
      const correspondeFormato = tipoArquivo === "todos" ||
        (tipoArquivo === "jpg" ? ["jpg", "jpeg"].includes(imagem.extensao) : imagem.extensao === tipoArquivo);
      const correspondePeriodo = periodo === "todos" || (imagem.timestamp && imagem.timestamp >= limiteData);
      return correspondeBusca && correspondeFormato && correspondePeriodo;
    });

    imagensFiltradas.sort((a, b) => {
      if (ordenacao === "antigas") return (a.timestamp || Number.MAX_SAFE_INTEGER) - (b.timestamp || Number.MAX_SAFE_INTEGER);
      if (ordenacao === "sku") return a.sku.localeCompare(b.sku, "pt-BR", {numeric: true});
      if (ordenacao === "nome") return a.arquivo.localeCompare(b.arquivo, "pt-BR", {numeric: true});
      return b.timestamp - a.timestamp;
    });

    criarMural(imagensFiltradas);

  }, 250);
}

function formatarData(timestamp) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(timestamp));
}

function abrirVisualizador(imagem) {
  imagemVisualizada = imagem;
  indiceVisualizado = imagensFiltradas.indexOf(imagem);
  atualizarVisualizador();
  const visualizador = document.getElementById("visualizador");
  visualizador.classList.add("aberto");
  visualizador.setAttribute("aria-hidden", "false");
  document.body.classList.add("sem-rolagem");
}

function atualizarVisualizador() {
  if (!imagemVisualizada) return;
  document.getElementById("visualizadorImagem").src = imagemVisualizada.url;
  document.getElementById("visualizadorImagem").alt = imagemVisualizada.arquivo;
  document.getElementById("visualizadorSku").textContent = `SKU ${imagemVisualizada.sku}`;
  document.getElementById("visualizadorNome").textContent = imagemVisualizada.arquivo;
  document.getElementById("visualizadorDetalhes").textContent =
    `${imagemVisualizada.extensao.toUpperCase()}${imagemVisualizada.timestamp ? ` • adicionada em ${formatarData(imagemVisualizada.timestamp)}` : " • data indisponível"} • ${indiceVisualizado + 1} de ${imagensFiltradas.length}`;
  document.getElementById("visualizadorAbrir").href = imagemVisualizada.url;
}

function fecharVisualizador() {
  const visualizador = document.getElementById("visualizador");
  visualizador.classList.remove("aberto");
  visualizador.setAttribute("aria-hidden", "true");
  document.body.classList.remove("sem-rolagem");
}

function navegarVisualizador(direcao) {
  if (!imagensFiltradas.length) return;
  indiceVisualizado = (indiceVisualizado + direcao + imagensFiltradas.length) % imagensFiltradas.length;
  imagemVisualizada = imagensFiltradas[indiceVisualizado];
  atualizarVisualizador();
}

document.querySelector(".visualizador-fechar").addEventListener("click", fecharVisualizador);
document.querySelector(".visualizador-anterior").addEventListener("click", () => navegarVisualizador(-1));
document.querySelector(".visualizador-proximo").addEventListener("click", () => navegarVisualizador(1));
document.getElementById("visualizadorCopiar").addEventListener("click", () => copiarTexto(gerarTextoParaCopiar(imagemVisualizada)));
document.getElementById("visualizador").addEventListener("click", evento => {
  if (evento.target.id === "visualizador") fecharVisualizador();
});
document.addEventListener("keydown", evento => {
  if (!document.getElementById("visualizador").classList.contains("aberto")) return;
  if (evento.key === "Escape") fecharVisualizador();
  if (evento.key === "ArrowLeft") navegarVisualizador(-1);
  if (evento.key === "ArrowRight") navegarVisualizador(1);
});

document.querySelectorAll(".filtro-rapido").forEach(botao => {
  botao.addEventListener("click", () => {
    document.getElementById("periodo").value = botao.dataset.periodo;
    document.querySelectorAll(".filtro-rapido").forEach(item => item.classList.toggle("ativo", item === botao));
    filtrarImagens();
  });
});

document.getElementById("limparFiltros").addEventListener("click", () => {
  document.getElementById("busca").value = "";
  document.getElementById("periodo").value = "todos";
  document.getElementById("tipoArquivo").value = "todos";
  document.getElementById("ordenacao").value = "recentes";
  document.querySelectorAll(".filtro-rapido").forEach(item => item.classList.toggle("ativo", item.dataset.periodo === "todos"));
  filtrarImagens();
});

carregarXml();
