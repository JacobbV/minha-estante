# Minha Estante

Filmes e séries que já vi, estou vendo e quero ver, com capas do TMDB.

## Uso

1. Abra o site, vá em **Ajustes** e cole sua chave da API do TMDB.
2. Em **Importar marcações**, escolha o arquivo `minhas-marcacoes.json`.

Toque na foto para abrir o perfil: foto, nome, descrição, cidade, quatro favoritos e os Ajustes.

## Publicar

GitHub: Settings > Pages > Deploy from a branch > `main` / `(root)`.

## Sincronizar entre aparelhos (opcional)

1. Crie um projeto no Firebase e adicione um app Web.
2. Ative Authentication > Google e inclua `jacobbv.github.io` nos domínios autorizados.
3. Crie o Firestore e publique o conteúdo de `firestore.rules`.
4. Cole o `firebaseConfig` em `config.js`.

## Créditos

- Dados e capas: [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB.
- [Firebase JavaScript SDK](https://github.com/firebase/firebase-js-sdk), licença Apache 2.0.
