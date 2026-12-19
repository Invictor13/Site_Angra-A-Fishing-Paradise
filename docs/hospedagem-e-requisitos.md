# Hospedagem, cache e requisitos — Angra Fishing Paradise

## O que publicar (runtime)
Somente: `index.html`, `styles/`, `play/` (intro/game/packs `.bin` e `.js`)
e as imagens de `modelos/` (jpg/webp/png). **Não** publique `docs/`,
`src/`, `tools/` nem fontes `.blend`/`.glb` de origem: eles somam centenas
de MB e nao sao usados pelo navegador. Workflow sugerido (criar manualmente em `.github/workflows/pages.yml`,
pois o conector nao tem permissao de workflows): checkout, montar `dist/`
com index/styles/play + imagens de modelos, `actions/upload-pages-artifact`
e `actions/deploy-pages`; ativar em Settings > Pages > Source: GitHub Actions.

## Cache
Os arquivos de `play/` e as texturas levam `?v=<hash>` na URL, entao podem
ter cache imutavel de 1 ano. O arquivo `_headers` na raiz configura isso no
Cloudflare Pages/Netlify. Na Hostinger, o equivalente no `.htaccess`:

```apache
<FilesMatch "\.(js|bin|jpg|webp|png|css)$">
  Header set Cache-Control "public, max-age=31536000, immutable"
</FilesMatch>
<Files "index.html">
  Header set Cache-Control "no-cache"
</Files>
```

## Requisitos e Modo leve
- Navegador com WebGL 2 e aceleracao de hardware ativa.
- Computador modesto (<=4 GB de RAM detectados ou <=4 nucleos): o jogo ja
  reduz resolucao/sombras sozinho e sugere o **Modo leve** (`?modo=leve`,
  960x540 e texturas ate 1024), com botao visivel no menu.
- `?modo=1080p` forca Full HD; sem parametro, o orcamento de pixels se
  adapta ao aparelho.

## Antes de publicar uma versao nova
1. Rodar o build (`tools/build.ps1`) para regenerar `play/` a partir de `src/`.
2. Conferir no navegador: menu abre, tour roda, console sem erros.
3. Medir com o botao **Resumo FPS** num PC real e na aba Network
   (download inicial e tempo ate "Pronto para navegar").
## Build automatico do `play/` (GitHub Actions)

O workflow `build-play.yml` (Actions) reproduz o build local no Windows:

1. Dispara em todo push na `main` (ignorando mudancas dentro de `play/`,
   para nao entrar em loop) e manualmente em **Actions > Build play/ >
   Run workflow** (`workflow_dispatch`).
2. Roda em `windows-latest` com Node 20, instala o `esbuild` via npm e
   executa `tools/build.ps1`, igual ao build local.
3. Se o build regenerar arquivos de `play/`, ele commita de volta na
   `main` como `github-actions[bot]` com a mensagem
   "build: play/ atualizado pelo CI [skip ci]". Se o build falhar, nada
   e commitado e a execucao fica vermelha na aba Actions.
4. As execucoes sao serializadas (concurrency), entao merges seguidos
   nao geram builds concorrentes.

**Ativacao (passo manual unico):** o app conector do GitHub nao tem a
permissao de *Workflows*, entao o arquivo do workflow nao pode ser
criado pela API. O conteudo validado esta em `docs/workflows/build-play.yml`;
para ativar, basta criar o arquivo `.github/workflows/build-play.yml`
com esse mesmo conteudo (pela interface web do GitHub ou num clone
local) e mergear na `main`. A partir dai, o passo 1 da secao
"Antes de publicar uma versao nova" deixa de ser manual.

Rodar `tools/build.ps1` localmente continua possivel e produz o mesmo
resultado; o CI apenas automatiza esse passo a cada merge.
