import CAT from "./catalogo.js";
import { marcas, salvar, iniciarNuvem } from "./dados.js";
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
    desenhar(); avisar(`${validos.length} marcações importadas.`);
  } catch { avisar("Não consegui ler esse arquivo."); }
  e.target.value = "";
};

$("exportar").onclick = () => {
  const link = el("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(marcas, null, 1)], { type: "application/json" }));
  link.download = "minhas-marcacoes.json";
  link.click();
  URL.revokeObjectURL(link.href);
};

desenhar();
$("ajustes").open = !chave();
iniciarNuvem($("entrar"), avisar, desenhar).catch(() => avisar("Não consegui conectar ao Firebase."));
