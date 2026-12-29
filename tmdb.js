// Capas e busca pela API do TMDB. A chave fica só neste navegador.
const API = "https://api.themoviedb.org/3/";
export const IMG = "https://image.tmdb.org/t/p/w342";
const CAPAS = "estante.capas";
let capas = {};
try { capas = JSON.parse(localStorage.getItem(CAPAS)) || {}; } catch {}
export const chave = () => localStorage.getItem("estante.chave") || "";
export const guardarChave = k => k ? localStorage.setItem("estante.chave", k) : localStorage.removeItem("estante.chave");

async function pedir(caminho, params = {}) {
  const k = chave(), token = k.startsWith("eyJ"); // token de leitura (v4) ou chave (v3)
  const url = new URL(API + caminho);
  for (const [n, v] of Object.entries({ language: "pt-BR", ...params, ...(token ? {} : { api_key: k }) }))
    if (v) url.searchParams.set(n, v);
  const r = await fetch(url, token ? { headers: { Authorization: "Bearer " + k } } : {});
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
export const testar = () => pedir("configuration");

export async function capa(item) {
  if (item.poster) return item.poster;
  if (item.id in capas) return capas[item.id];
  if (!chave()) return "";
  const filme = item.tipo === "filme";
  const buscar = ano => pedir(`search/${filme ? "movie" : "tv"}`, { query: item.titulo, [filme ? "year" : "first_air_date_year"]: ano });
  let r = await buscar(item.ano);
  if (!r.results.length && item.ano) r = await buscar("");
  const p = r.results.find(x => x.poster_path)?.poster_path || "";
  capas[item.id] = p;
  localStorage.setItem(CAPAS, JSON.stringify(capas));
  return p;
}

export async function procurar(texto, tipo) {
  if (!chave()) return [];
  const filme = tipo === "filme";
  const r = await pedir(`search/${filme ? "movie" : "tv"}`, { query: texto });
  return r.results.slice(0, 12).map(x => ({
    id: `${filme ? "f" : "s"}-tmdb-${x.id}`, tipo, titulo: filme ? x.title : x.name,
    ano: Number((filme ? x.release_date : x.first_air_date)?.slice(0, 4)) || 0, poster: x.poster_path || ""
  }));
}
