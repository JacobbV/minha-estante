import CAT from "./catalogo.js";
import { marcas, salvar, perfil, salvarPerfil, iniciarNuvem } from "./dados.js";
import { IMG, capa, procurar, testar, chave, guardarChave } from "./tmdb.js";

const $ = id => document.getElementById(id);
const OP = {
  filme: [["visto", "Vi"], ["quero", "Quero ver"], ["nao", "Não vi"]],
  serie: [["terminei", "Terminei"], ["assistindo", "Assistindo"], ["parei", "Não terminei"], ["quero", "Quero ver"], ["nao", "Não vi"]]
};
let tipo = "filme", aba = "", qtd = 40, achados = [], espera, vez = 0;
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const mesmo = (a, b) => a.tipo === b.tipo && a.ano === b.ano && norm(a.titulo) === norm(b.titulo);
const avisar = t => { $("aviso").textContent = t; };

function todos() {
  const m = new Map(CAT.map(c => [c.id, c]));
  for (const [id, d] of Object.entries(marcas)) m.set(id, { ...m.get(id), ...d, id });
  return [...m.values()];
}
function el(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}
function botao(texto, ligado, acao) {
  const b = el("button", texto);
  b.type = "button";
  b.setAttribute("aria-pressed", ligado);
  b.onclick = acao;
  return b;
}

async function marcar(item, status) {
  const d = { titulo: item.titulo, tipo: item.tipo, status };
  for (const k of ["ano", "obs", "nota", "t", "ep", "poster"]) if (item[k]) d[k] = item[k];
  const fora = !CAT.some(c => c.id === item.id);
  const tarefa = salvar(item.id, status || fora ? d : null);
  desenhar();
  try { await tarefa; avisar(""); }
  catch { avisar(`Não sincronizou “${item.titulo}”. Tente marcar de novo.`); }
}

// Foto, nome e favoritos do cabeçalho e da tela de perfil.
let fotoNova;
const NOME = "ramesonjaco";
function mostrarFoto(foto) {
  const nome = perfil.nome || NOME;
  if (!foto) return $("avatar").replaceChildren(nome[0].toUpperCase());
  const img = el("img"); img.src = foto; img.alt = ""; $("avatar").replaceChildren(img);
}
function desenharPerfil(L) {
  $("nome").textContent = perfil.nome || NOME;
  mostrarFoto(perfil.foto);
  $("bio").textContent = perfil.bio || "";
  $("local").textContent = perfil.local ? "📍 " + perfil.local : "";
  const vistos = L.filter(i => i.status === "visto" || i.status === "terminei" || i.status === "assistindo")
    .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  const fav = perfil.favoritos || [];
  $("favoritos").replaceChildren(...[0, 1, 2, 3].map(n => {
    const caixa = el("div"), item = L.find(i => i.id === fav[n]), quadro = el("div", "", "capa");
    quadro.append(el("span", item ? item.titulo : "Vazio"));
    if (item) { quadro.item = item; olho.observe(quadro); }
    const s = el("select");
    s.dataset.k = "fav" + n;
    s.setAttribute("aria-label", `Favorito ${n + 1}`);
    s.append(new Option("Escolher", ""));
    for (const i of vistos) s.append(new Option(i.titulo, i.id));
    if (item && !vistos.includes(item)) s.append(new Option(item.titulo, item.id));
    s.value = item?.id || "";
    s.onchange = () => {
      const favoritos = [0, 1, 2, 3].map(k => (k === n ? s.value : fav[k]) || "");
      gravarPerfil({ ...perfil, favoritos });
    };
    caixa.append(quadro, s);
    return caixa;
  }));
}
async function gravarPerfil(novo) {
  try { const tarefa = salvarPerfil(novo); desenhar(); await tarefa; avisar(""); }
  catch { avisar("Não consegui guardar o perfil."); }
}
function irPara() {
  const p = location.hash === "#perfil";
  $("perfil").hidden = !p; $("listas").hidden = p;
  $("formPerfil").hidden = true; $("editar").hidden = false;
  desenhar(); scrollTo(0, 0);
}
function fecharForm() { $("formPerfil").hidden = true; $("editar").hidden = false; mostrarFoto(perfil.foto); }
$("editar").onclick = () => {
  fotoNova = perfil.foto || "";
  $("campoNome").value = perfil.nome || NOME;
  $("campoBio").value = perfil.bio || "";
  $("campoLocal").value = perfil.local || "";
  $("campoFoto").value = "";
  $("formPerfil").hidden = false; $("editar").hidden = true;
};
$("cancelar").onclick = fecharForm;
$("tirarFoto").onclick = () => { fotoNova = ""; $("campoFoto").value = ""; mostrarFoto(""); };
// Recorta no quadrado e reduz para 256px: cabe no navegador e no Firestore.
$("campoFoto").onchange = async e => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  try {
    const img = await createImageBitmap(arquivo), lado = Math.min(img.width, img.height);
    const tela = el("canvas"); tela.width = tela.height = 256;
    tela.getContext("2d").drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 256, 256);
    fotoNova = tela.toDataURL("image/jpeg", 0.85);
    mostrarFoto(fotoNova);
  } catch { avisar("Não consegui abrir essa foto. Tente um arquivo JPG ou PNG."); }
};
$("formPerfil").onsubmit = async e => {
  e.preventDefault();
  const novo = { ...perfil, nome: $("campoNome").value.trim(), bio: $("campoBio").value.trim(), local: $("campoLocal").value.trim(), foto: fotoNova };
  fecharForm();
  await gravarPerfil(novo);
};
addEventListener("hashchange", irPara);

// Só busca a capa quando o cartão chega perto da tela.
const olho = new IntersectionObserver(vistos => vistos.forEach(async v => {
  if (!v.isIntersecting) return;
  olho.unobserve(v.target);
  try {
    const p = await capa(v.target.item);
    if (p) { const img = el("img"); img.src = IMG + p; img.alt = ""; v.target.replaceChildren(img); }
  } catch { avisar("O TMDB não respondeu. Confira a chave nos ajustes."); }
}), { rootMargin: "300px" });

function campo(i, k, rotulo, max, texto) {
  const s = el("select");
  s.dataset.k = i.id + k;
  s.setAttribute("aria-label", `${rotulo} de ${i.titulo}`);
  s.append(new Option(rotulo, ""));
  for (let n = 1; n <= max; n++) s.append(new Option(texto(n), n));
  s.value = i[k] || "";
  s.onchange = () => marcar({ ...i, [k]: Number(s.value) || 0 }, i.status);
  return s;
}

function cartao(i) {
  const a = el("article"), quadro = el("div", "", "capa");
  quadro.append(el("span", i.titulo));
  quadro.item = i;
  olho.observe(quadro);
  a.append(quadro, el("b", i.titulo), el("small", i.ano ? String(i.ano) : ""));
  const linha = (...filhos) => { const p = el("div", "", "linha"); p.append(...filhos); a.append(p); };
  if (i.tipo === "serie" && (i.status === "parei" || i.status === "assistindo"))
    linha(campo(i, "t", "Temporada", Math.max(30, i.t || 0), n => "T" + n),
      campo(i, "ep", "Episódio", Math.max(60, i.ep || 0), n => "Ep " + n));
  if (i.status === "visto" || i.status === "terminei") linha(campo(i, "nota", "Nota", 5, n => "★".repeat(n)));
  const acoes = el("div", "", "acoes");
  for (const [s, n] of OP[i.tipo]) acoes.append(botao(n, i.status === s, () => marcar(i, i.status === s ? "" : s)));
  a.append(acoes);
  return a;
}

function desenhar() {
  const L = todos(), doTipo = L.filter(i => i.tipo === tipo), q = norm($("busca").value).trim();
  const quantos = (s, lista = doTipo) => lista.filter(i => (i.status || "") === s).length;
  const assistindo = L.filter(i => i.status === "assistindo").length;
  desenharPerfil(L);
  $("total").textContent = assistindo ? `Assistindo ${assistindo} ${assistindo === 1 ? "série" : "séries"}` : "Minha Estante";
  $("numeros").replaceChildren(...[[quantos("visto", L), "filmes vistos"], [quantos("terminei", L), "séries terminadas"], [quantos("quero", L), "quero ver"]]
    .map(([n, t]) => { const d = el("div"); d.append(el("b", String(n)), el("span", t)); return d; }));
  document.querySelectorAll("#tipos button").forEach(b => b.setAttribute("aria-pressed", b.dataset.t === tipo));
  $("abas").replaceChildren(...[["", "Pra marcar"], ...OP[tipo]].map(([s, n]) =>
    botao(`${n} (${quantos(s)})`, s === aba, () => { aba = s; qtd = 40; desenhar(); })));
  const foco = document.activeElement?.dataset?.k;
  const lista = doTipo.filter(i => q ? norm(i.titulo).includes(q) : (i.status || "") === aba);
  const extras = q ? achados.filter(a => !doTipo.some(i => i.id === a.id || mesmo(i, a))) : [];
  const mostrar = [...lista.slice(0, qtd), ...extras];
  $("grade").replaceChildren(...mostrar.map(cartao));
  if (!mostrar.length) $("grade").append(el("p", q ? "Nada encontrado." : "Nada aqui ainda.", "vazio"));
  if (foco) document.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  $("mais").hidden = lista.length <= qtd;
}

function buscar() {
  qtd = 40; achados = []; desenhar();
  clearTimeout(espera);
  const texto = $("busca").value.trim(), minha = ++vez;
  if (texto.length < 2) return;
  espera = setTimeout(async () => {
    try {
      const r = await procurar(texto, tipo);
      if (minha === vez) { achados = r; desenhar(); }
    } catch { avisar("A busca no TMDB falhou. Confira a chave nos ajustes."); }
  }, 400);
}

document.querySelectorAll("#tipos button").forEach(b => b.onclick = () => { tipo = b.dataset.t; aba = ""; buscar(); });
$("busca").oninput = buscar;
$("mais").onclick = () => { qtd += 40; desenhar(); };

$("salvarChave").onclick = async () => {
  const nova = $("chave").value.trim();
  // Só envia ao TMDB o que tem formato de chave ou token, nunca outro texto colado ou autopreenchido.
  if (!/^([a-f0-9]{32}|eyJ[\w-]+\.[\w-]+\.[\w-]+)$/i.test(nova)) return avisar("Isso não parece uma chave do TMDB.");
  const antiga = chave();
  guardarChave(nova);
  try { await testar(); $("chave").value = ""; $("ajustes").open = false; avisar("Chave salva."); desenhar(); }
  catch { guardarChave(antiga); avisar("O TMDB não aceitou essa chave."); }
};

$("importar").onchange = async e => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  try {
    const dados = JSON.parse(await arquivo.text());
    const validos = Object.entries(dados).filter(([id, d]) => /^[fs]-[a-z0-9-]+$/.test(id) && d?.titulo && OP[d.tipo]);
    await Promise.all(validos.map(([id, d]) => salvar(id, d)));
    const p = dados.perfil;
    if (p && typeof p === "object") {
      if (p.foto && !/^data:image\/jpeg;base64,/.test(p.foto)) delete p.foto;
      await salvarPerfil(p);
    }
    desenhar(); avisar(`${validos.length} marcações importadas.`);
  } catch { avisar("Não consegui ler esse arquivo."); }
  e.target.value = "";
};

$("exportar").onclick = () => {
  const link = el("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify({ ...marcas, perfil }, null, 1)], { type: "application/json" }));
  link.download = "minhas-marcacoes.json";
  link.click();
  URL.revokeObjectURL(link.href);
};

irPara();
$("ajustes").open = !chave();
if (!chave()) avisar("Para ver as capas, toque na sua foto e cole a chave do TMDB em Ajustes.");
iniciarNuvem($("entrar"), avisar, desenhar).catch(() => avisar("Não consegui conectar ao Firebase."));
