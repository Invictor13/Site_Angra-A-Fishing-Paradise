# Ecossistema — padrão oficial para novas espécies

Este documento registra como uma espécie pescável é definida no jogo e o que
precisa mudar, em conjunto, para adicionar ou renomear uma espécie sem quebrar
saves, enciclopédia, fotos de troféu nem os peixes do recife. Ele nasce da
Fase 0 do ecossistema do Bonfim (renomeação Robalo → Agulhão).

## 1. Registro central — `src/fishing/species.js`

Toda espécie pescável é um item do array `species`:

```js
{ id: 'Carapau', name: 'Carapau', weight: 32, mass: [.24, .78], window: 1.32, power: .24, tempo: 3.7, stamina: .14 }
```

- `id` — chave sem acentos usada em todo o código, nas tabelas abaixo e no
  save do jogador. Nunca muda sem migração (ver §4).
- `name` — nome exibido ao jogador; pode ter acentos.
- `weight` — peso relativo no sorteio da fisgada (`chooseSpecies`).
- `mass` — faixa de massa do exemplar, em kg: `[mín, máx]`.
- `window` — janela de tempo da fisgada (s).
- `power`, `tempo`, `stamina` — força, ritmo da corrida e fôlego na briga.
- `rarity` — opcional. Sem o campo, a espécie é **Comum** (padrão). Os outros
  valores usados são `'Raro'` e `'Lendário'` (ex.: `DouradoMar` e `Fantasma`).

## 2. Tabelas indexadas pelo `id` — atualizar sempre em conjunto

Cinco pontos do código são indexados pelo `id` da espécie. Ao criar ou
renomear uma espécie, todos precisam acompanhar:

| Onde | O quê |
| --- | --- |
| `src/fishing/tackle.js` — `baits[].fav` | Iscas que favorecem a espécie (bônus de sorteio). |
| `src/fishing/tackle.js` — `activity(id, weather)` | Curva de atividade da espécie conforme luz, entardecer e chuva (`case '<id>':`). Sem um `case`, cai no `default`. |
| `src/fishing/session.js` — `lengths` | Faixa de comprimento do exemplar, em cm: `[mín, máx]`. **Obrigatório**: a sessão lê `lengths[f.id]` para todo peixe fisgado. |
| `src/fishing/gear.js` — `photoScales` | Escala `[x, y, z]` do modelo na foto de troféu. Só entram as espécies com índice no recife (§3). |
| `src/world/reef-fish.js` — `speciesReefIndex` | Índice da pele/geometria procedural do recife (§3). |

## 3. Aparência — geometria procedural do recife

As espécies comuns **não têm GLB próprio**. O peixe 3D é gerado
proceduralmente em `src/world/reef-fish.js`:

- `speciesReefIndex` liga o `id` a um índice de pele em `reefSkinKeys`
  (`skin`, `yellowtail`, `chromis`, `jack`, `grunt`, `snapper`, `grouper`,
  `needle`).
- `reefFish(index)` monta a geometria e `studioFishMaterial` aplica a pele —
  o mesmo modelo serve ao cardume do recife e à foto de troféu em `gear.js`.
- As exceções com GLB dedicado são as espécies de raridade —
  `DouradoMar` (`modelos/Peixes/DouradoMar/Fauna_DouradoMar.glb`) e
  `Fantasma` (`modelos/Peixes/Fantasma/Fauna_Fantasma.glb`), carregadas em
  `gear.js` como troféus — e, desde a Fase 3, o `Robalo`
  (`modelos/Peixes/Robalo/Fauna_Robalo.glb`). O Robalo mantém o índice 5
  (`snapper`) em `speciesReefIndex` como **reserva procedural**: se o GLB
  faltar no repositório, o build exporta `null` para o import (ver
  `tools/build-game.mjs`) e o jogo usa o peixe procedural, sem quebrar.

## 4. Save do jogador — registros por `id` + migrações

- O progresso vive no `localStorage`, chave **`angra-fishing-journal-v1`**.
- Dentro de `records`, cada espécie tem um registro indexado pelo `id`:
  `{ count, kept, first, best, recordAt, longest, longestAt }`
  (ver `addCatch` em `src/fishing/progression.js`).
- **Renomear um `id` exige migração** em `migrateRecords(records)`, no mesmo
  arquivo: mover o registro antigo para o novo id (somando `count`/`kept` e
  ficando com os maiores `best`/`longest` quando os dois existirem) e apagar
  a chave antiga. Sem isso, quem já pescou a espécie perde o histórico.
- **Reusar um `id` aposentado exige portão de uso único.** Quando a Fase 3
  reciclou o id `Robalo` para a espécie nova, a migração da Fase 0 ganhou a
  marca `records.legacyRobaloMigrated`: ela roda uma única vez e nunca mais
  move registros — sem o portão, todo registro do robalo novo seria somado
  ao agulhão a cada carregamento.

## 5. Fauna de cenário (não pescável)

Peixes e criaturas que só povoam o mundo — não entram em `species.js` —
seguem o padrão de `src/world/encounters.js`: encontros/observações de
cenário, sem registro de captura, sem isca e sem foto de troféu.

## 6. Exemplo trabalhado — Fase 0: Robalo vira Agulhão

O peixe de índice 7 no recife sempre teve pele e geometria de **agulhão**
(`needle`), mas era registrado como "Robalo". A Fase 0 corrigiu a identidade
sem tocar no comportamento:

- `species.js`: `id`/`name` `Robalo` → `Agulhao`/`Agulhão`, com peso, massa,
  janela, força, ritmo e fôlego **idênticos**.
- `tackle.js` (`fav` das iscas Camarão e Isca de meia-água + `case` em
  `activity`), `session.js` (`lengths`), `gear.js` (`photoScales`) e
  `reef-fish.js` (`speciesReefIndex`) acompanharam o novo id.
- O índice **7 continua com o Agulhão** — pele e geometria não mudaram.
- `progression.js`: `migrateRecords` move `records.Robalo` para
  `records.Agulhao`, preservando o histórico dos saves existentes.
- README atualizado nos trechos voltados ao jogador.

> **Atenção, futuro Robalo de verdade:** quando o robalo real for criado
> (modelo novo), ele será uma espécie **nova** — novo registro em
> `species.js`, novas entradas nas cinco tabelas e um **novo índice** em
> `speciesReefIndex`. O índice 7 fica com o Agulhão.
>
> Cumprido na Fase 3 — ver §7.

## 7. Exemplo trabalhado — Fase 3: o Robalo verdadeiro

O robalo real (`Centropomus`) entrou como espécie nova, sem tocar no
Agulhão:

- `species.js`: novo registro `Robalo` — predador valorizado (peso de
  sorteio 9, massa 1–6 kg, força acima da garoupa e abaixo do Fantasma).
- Tabelas: `fav` de Camarão e Isca de meia-água, `case 'Robalo'` em
  `activity` (forte no crepúsculo e após a chuva) e `lengths` 38–92 cm.
- `progression.js`: a migração da Fase 0 ganhou o portão de uso único
  `legacyRobaloMigrated` (§4), para o id reciclado não comer os registros
  novos.
- Aparência: GLB dedicado `modelos/Peixes/Robalo/Fauna_Robalo.glb`
  (0,85 m, cabeça em +X girada para +Z no carregamento), exibido em
  `gear.js`/`specimen.js` como os troféus; o índice 5 do recife fica como
  reserva procedural enquanto o GLB não está no repositório.
- Mundo: dois robalos de emboscada guardam a sombra do píer da Bonfim em
  `wildlife.js` (templates montados por `assembleRobalo` em
  `procedural-seabed.js`, no padrão do `assembleBarracuda`): patrulha
  lenta, arranque atrás de cardume próximo ou para longe do mergulhador,
  e retorno ao posto.
