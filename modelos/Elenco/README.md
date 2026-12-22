# Elenco da Ilha Velha e do Bonfim

Bases Superhero Male e Female de Quaternius, Universal Base Characters Standard. O clipe Idle_Loop vem de Universal Animation Library Standard. Ambos são CC0.

- https://quaternius.com/packs/universalbasecharacters.html
- https://quaternius.com/packs/universalanimationlibrary.html

Para regenerar os dois GLBs na raiz do projeto, use `python tools/elenco.py DIRETORIO` com os dois arquivos `universal-base-characters.zip` e `universal-animation-library.zip` nesse diretório. Os cinco figurinos, materiais e acessórios são montados por `src/story/cast.js`.

O arquivo `src/story/roteiro.js` é carregado diretamente pelo HTML. As tarefas seguem a ordem título, objetivo, pedido, agradecimento, nome do objeto e coordenadas U e V da vila. Preserve os identificadores para manter os saves compatíveis.
