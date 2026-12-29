// Guarda as marcações: localStorage sempre; Firestore quando houver configuração e login.
import { firebaseConfig } from "./config.js";
const CHAVE = "estante.marcas";
const V = "https://www.gstatic.com/firebasejs/10.12.0/";
const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { return {}; } };
export const marcas = ler();
const CHAVE_PERFIL = "estante.perfil";
export const perfil = (() => { try { return JSON.parse(localStorage.getItem(CHAVE_PERFIL)) || {}; } catch { return {}; } })();
let nuvem = null;
const trocarPerfil = novo => {
  for (const k of Object.keys(perfil)) delete perfil[k];
  Object.assign(perfil, novo);
  localStorage.setItem(CHAVE_PERFIL, JSON.stringify(perfil));
};
const refPerfil = (fs, db, uid) => fs.doc(db, "users", uid, "perfil", "dados");
export async function salvarPerfil(novo) {
  trocarPerfil(novo);
  if (nuvem) await nuvem.fs.setDoc(refPerfil(nuvem.fs, nuvem.db, nuvem.uid), perfil);
}
const local = () => localStorage.setItem(CHAVE, JSON.stringify(marcas));

export async function salvar(id, dado) {
  if (dado) marcas[id] = dado; else delete marcas[id];
  local();
  if (!nuvem) return;
  const ref = nuvem.fs.doc(nuvem.db, "users", nuvem.uid, "marcas", id);
  await (dado ? nuvem.fs.setDoc(ref, dado) : nuvem.fs.deleteDoc(ref));
}

export async function iniciarNuvem(botao, avisar, redesenhar) {
  if (!firebaseConfig) return;
  const [app, auth, fs] = await Promise.all(["app", "auth", "firestore"].map(n => import(`${V}firebase-${n}.js`)));
  const a = app.initializeApp(firebaseConfig), au = auth.getAuth(a), db = fs.getFirestore(a);
  botao.hidden = false;
  botao.onclick = () => au.currentUser ? auth.signOut(au)
    : auth.signInWithPopup(au, new auth.GoogleAuthProvider()).catch(() => avisar("Não deu pra entrar com o Google."));
  auth.onAuthStateChanged(au, async u => {
    botao.textContent = u ? "Sair" : "Entrar com Google";
    nuvem = null;
    // Ao sair, o aparelho não fica com cópia das marcações da conta.
    if (!u) {
      if (localStorage.getItem("estante.dono")) {
        for (const k of Object.keys(marcas)) delete marcas[k];
        trocarPerfil({}); local(); localStorage.removeItem("estante.dono"); redesenhar();
      }
      return;
    }
    try {
      const snap = await fs.getDocs(fs.collection(db, "users", u.uid, "marcas"));
      const remotas = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
      const dono = localStorage.getItem("estante.dono");
      // Marcações feitas antes do primeiro login sobem para a conta.
      const soAqui = dono ? [] : Object.keys(marcas).filter(k => !remotas[k]);
      for (const k of soAqui) await fs.setDoc(fs.doc(db, "users", u.uid, "marcas", k), marcas[k]);
      if (dono) for (const k of Object.keys(marcas)) delete marcas[k];
      Object.assign(marcas, remotas);
      const remoto = await fs.getDoc(refPerfil(fs, db, u.uid));
      if (remoto.exists()) trocarPerfil(remoto.data());
      else if (dono) trocarPerfil({});
      else if (Object.keys(perfil).length) await fs.setDoc(refPerfil(fs, db, u.uid), perfil);
      localStorage.setItem("estante.dono", u.uid);
      nuvem = { fs, db, uid: u.uid };
      local(); redesenhar(); avisar("");
    } catch { avisar("Entrou, mas não consegui sincronizar. Confira as regras do Firestore."); }
  });
}
