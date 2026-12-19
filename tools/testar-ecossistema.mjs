import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { species } from '../src/fishing/species.js';
import { baits, activity } from '../src/fishing/tackle.js';
import { speciesReefIndex } from '../src/world/reef-fish.js';
import { migrateRecords } from '../src/fishing/progression.js';
import { marineGeometry } from '../src/world/marine-models.js';
import {
  encounterLimits, siriBehavior, linguadoBehavior, ermitaoBehavior,
  pufferBehavior, papagaioBehavior, baitBallConfig, baitBallOffset,
} from '../src/world/encounters.js';
import {
  beachFaunaConfig, chooseShoreSpots, ghostCrabGeometry,
  swashPhaseAt, tatuiraVisibility,
} from '../src/world/beach-fauna.js';
import { FAUNA_REGISTRY, faunaEntry, faunaRadius } from '../src/world/fauna-registry.js';

function finite(geometry){
  for(const a of ['position','color','normal']){
    assert(geometry.attributes[a],a+' ausente');
    assert(geometry.attributes[a].array.every(Number.isFinite),a+' com NaN');
  }
}

// Regressão da Fase 0: o antigo 'Robalo' virou 'Agulhao' em todo o jogo.
assert(species.some(f=>f.id==='Agulhao'&&f.name==='Agulhão'),'Agulhao não registrado');
{
  const records={Robalo:{count:3,kept:1,best:2.1,recordAt:'Píer',longest:50,longestAt:'Píer'}};
  migrateRecords(records);
  assert.equal(records.Robalo,undefined,'migração não removeu a chave antiga');
  assert.equal(records.Agulhao.count,3,'migração não moveu a contagem');
  assert.equal(records.Agulhao.longest,50,'migração não moveu o recorde');
  const merged={Robalo:{count:2,kept:0,best:1,longest:40},Agulhao:{count:4,kept:1,best:3,longest:44}};
  migrateRecords(merged);
  assert.equal(merged.Agulhao.count,6,'merge de saves somou errado');
  assert.equal(merged.Agulhao.best,3,'merge não ficou com o maior peixe');
  // A migração do nome antigo roda uma única vez: com a marca presente,
  // um registro de 'Robalo' é o robalo verdadeiro da Fase 3 e fica intacto.
  const atual={Robalo:{count:2,kept:1,best:3.4,longest:61},legacyRobaloMigrated:true};
  migrateRecords(atual);
  assert.equal(atual.Robalo.count,2,'migração moveu o robalo verdadeiro');
  assert.equal(atual.Agulhao,undefined,'migração criou agulhão a partir do robalo');
}

// Fase 3 — o robalo verdadeiro: espécie pescável registrada, com as
// tabelas indexadas pelo id consistentes e a pele reserva do recife.
{
  const robalo=species.find(f=>f.id==='Robalo');
  assert(robalo,'Robalo não registrado em species');
  assert.equal(robalo.name,'Robalo');
  assert(robalo.mass[0]>=1&&robalo.mass[1]<=6.1,'massa do robalo fora da faixa: '+robalo.mass);
  assert(robalo.power>.41&&robalo.power<.54,
    'força do robalo fora da faixa (acima da garoupa, abaixo do fantasma): '+robalo.power);
  assert(baits.find(b=>b.name==='Camarão').fav.includes('Robalo'),'camarão não favorece o robalo');
  assert(baits.find(b=>b.name==='Isca de meia-água').fav.includes('Robalo'),
    'isca de meia-água não favorece o robalo');
  const crepusculo=activity('Robalo',{daylight:.1,twilight:1,rain:0});
  const meioDia=activity('Robalo',{daylight:1,twilight:0,rain:0});
  const chuva=activity('Robalo',{daylight:.4,twilight:0,rain:1});
  assert(Number.isFinite(crepusculo)&&crepusculo>meioDia,'robalo não é mais ativo no crepúsculo');
  assert(chuva>meioDia,'robalo não responde à chuva');
  assert.equal(speciesReefIndex.Robalo,5,'robalo sem a pele reserva do recife (snapper)');
  assert.equal(speciesReefIndex.Agulhao,7,'índice 7 precisa continuar com o agulhão');
  const sessao=readFileSync(new URL('../src/fishing/session.js',import.meta.url),'utf8');
  assert(/Robalo:\[38,92\]/.test(sessao),'comprimentos do robalo fora de session.js');
}

// Preguiari registrado nos encontros de cenário, com geometria barata.
assert(encounterLimits.preguari>0,'preguari fora dos limites de encounters');
for(const detail of [0,1,2]){
  const shell=marineGeometry('preguari',detail);
  finite(shell);
  const triangles=(shell.index?.count??shell.attributes.position.count)/3;
  assert(triangles<1600,'preguari detalhe '+detail+' pesou '+triangles+' triângulos');
}

// Maria-farinha: teto de indivíduos e geometria dentro do orçamento.
assert(beachFaunaConfig.crabs<=6,'maria-farinha acima do teto de 6');
{
  const crab=ghostCrabGeometry();
  finite(crab);
  const triangles=(crab.index?.count??crab.attributes.position.count)/3;
  assert(triangles<=600,'maria-farinha pesou '+triangles+' triângulos');
}

// Plantio das tocas numa praia sintética: plano inclinado que desce para
// a água em +z. Toda toca tem de cair na faixa seca, com o espaçamento.
{
  const heightAt=(x,z)=>1.0-(z+30)*.045;
  const burrows=chooseShoreSpots(heightAt,
    {band:beachFaunaConfig.burrowBand,count:beachFaunaConfig.crabs,spacing:3.4,seed:7331});
  assert(burrows.length>0,'nenhuma toca plantada na praia sintética');
  assert(burrows.length<=beachFaunaConfig.crabs,'tocas acima do teto');
  for(const b of burrows){
    assert(b.y>=beachFaunaConfig.burrowBand[0]&&b.y<=beachFaunaConfig.burrowBand[1],
      'toca fora da faixa seca: '+b.y);
  }
  for(let i=0;i<burrows.length;i++)for(let j=i+1;j<burrows.length;j++){
    assert(Math.hypot(burrows[i].x-burrows[j].x,burrows[i].z-burrows[j].z)>=3.4-1e-9,
      'tocas coladas demais');
  }
  const swash=chooseShoreSpots(heightAt,
    {band:beachFaunaConfig.swashBand,count:beachFaunaConfig.tatuiraMarks,spacing:1.05,seed:7332});
  assert(swash.length>0,'nenhum ponto de tatuíra na praia sintética');
  for(const s of swash){
    assert(s.y>=beachFaunaConfig.swashBand[0]&&s.y<=beachFaunaConfig.swashBand[1],
      'tatuíra fora da zona do swash: '+s.y);
  }
}

// Tatuíra lê a mesma fase do swash do shader: aparece e some ao longo
// do tempo, nunca fica permanentemente visível nem invisível.
{
  let max=0,min=1;
  for(let t=0;t<40;t+=.05){
    const phase=swashPhaseAt(3,-12,t,.4);
    assert(phase>=0&&phase<1,'fase do swash fora de [0,1)');
    const v=tatuiraVisibility(3,-12,t,.4);
    assert(v>=0&&v<=1,'visibilidade fora de [0,1]');
    max=Math.max(max,v); min=Math.min(min,v);
  }
  assert(max>.5,'tatuíra nunca aparece');
  assert(min===0,'tatuíra nunca se enterra');
}

// Fase 2 — siri-azul: a exibição de ameaça vem antes do enterro, e o
// enterro é profundo o bastante para só olhos e garras ficarem de fora.
assert(encounterLimits.siri>0,'siri fora dos limites de encounters');
assert(siriBehavior.threatRange>0&&siriBehavior.buryRange>0,'siri sem faixas de ameaça/enterro');
assert(siriBehavior.buryRange<siriBehavior.threatRange,'siri enterra antes de ameaçar');
assert(siriBehavior.buryDepth>0&&siriBehavior.buryDepth<.12,
  'profundidade de enterro do siri fora da faixa: '+siriBehavior.buryDepth);
assert(siriBehavior.buriedMin>=3,'siri fica pouco tempo enterrado');

// Fase 2 — linguado registrado, com fuga configurada e geometria
// camuflada, barata e de verdade achatada.
assert(encounterLimits.linguado>0,'linguado fora dos limites de encounters');
assert(linguadoBehavior.fleeRange>2&&linguadoBehavior.fleeDistance>3,
  'linguado sem fuga configurada');
for(const detail of [0,1,2]){
  const flat=marineGeometry('linguado',detail);
  finite(flat);
  const triangles=(flat.index?.count??flat.attributes.position.count)/3;
  assert(triangles<1200,'linguado detalhe '+detail+' pesou '+triangles+' triângulos');
  flat.computeBoundingBox();
  const height=flat.boundingBox.max.y-flat.boundingBox.min.y;
  assert(height<.05,'linguado não é achatado: '+height);
}

// Fase 2 — ermitão registrado, com as faixas de fechar/reabrir e a
// geometria (concha do preguiari + caranguejo) dentro do orçamento.
assert(encounterLimits.ermitao>0,'ermitão fora dos limites de encounters');
assert(ermitaoBehavior.shutRange>0&&ermitaoBehavior.recoverRange>ermitaoBehavior.shutRange,
  'ermitão sem faixas de fechar/reabrir');
for(const detail of [0,1,2]){
  const hermit=marineGeometry('ermitao',detail);
  finite(hermit);
  const triangles=(hermit.index?.count??hermit.attributes.position.count)/3;
  assert(triangles<2600,'ermitão detalhe '+detail+' pesou '+triangles+' triângulos');
}

// Fase 4 — baiacu: infla rápido e perto, murcha longe e com calma;
// a escala cheia fica no tamanho de um baiacu inflado de verdade.
assert(encounterLimits.puffer>0,'baiacu fora dos limites de encounters');
assert(pufferBehavior.inflateRange>=1&&pufferBehavior.inflateRange<=1.5,
  'faixa de inflação do baiacu fora do esperado: '+pufferBehavior.inflateRange);
assert(pufferBehavior.deflateRange>pufferBehavior.inflateRange,
  'baiacu murcha antes de inflar');
assert(pufferBehavior.inflateTime>=.3&&pufferBehavior.inflateTime<=.5,
  'inflação do baiacu fora de ~0,4 s: '+pufferBehavior.inflateTime);
assert(pufferBehavior.maxScale>=1.7&&pufferBehavior.maxScale<=1.9,
  'escala do baiacu inflado fora da faixa: '+pufferBehavior.maxScale);
assert(pufferBehavior.calmTime>=1.5,'baiacu murcha cedo demais');

// Fase 4 — peixe-papagaio: registrado, com o ciclo de raspagem
// configurado e a geometria robusta dentro do orçamento.
assert(encounterLimits.papagaio>0,'papagaio fora dos limites de encounters');
assert(papagaioBehavior.peckTime<papagaioBehavior.peckPeriod,
  'bicada do papagaio não cabe no ciclo');
assert(papagaioBehavior.peckDip>.3&&papagaioBehavior.peckDip<.7,
  'mergulho da bicada fora da faixa: '+papagaioBehavior.peckDip);
assert(papagaioBehavior.wanderSpeed>0&&papagaioBehavior.wanderRadius>1,
  'papagaio sem passeio entre rochas');
for(const detail of [0,1,2]){
  const parrot=marineGeometry('papagaio',detail);
  finite(parrot);
  const triangles=(parrot.index?.count??parrot.attributes.position.count)/3;
  assert(triangles<2600,'papagaio detalhe '+detail+' pesou '+triangles+' triângulos');
}

// Fase 4 — cardume-baita: evento raro, curto e barato; a bola nunca
// escapa do raio configurado e o cardume cabe no lote 'shoal'.
assert(baitBallConfig.duration>=30&&baitBallConfig.duration<=45,
  'duração do cardume-baita fora da faixa: '+baitBallConfig.duration);
assert(baitBallConfig.minInterval>=120&&baitBallConfig.maxInterval>baitBallConfig.minInterval,
  'intervalo do cardume-baita apertado demais');
assert(baitBallConfig.firstDelay>=60,'primeiro cardume-baita cedo demais');
assert(baitBallConfig.fish<=encounterLimits.shoal,'cardume-baita estoura o lote shoal');
assert(baitBallConfig.birds>=2&&baitBallConfig.birds<=3,'aves do evento fora de 2–3');
for(let t=0;t<40;t+=.37)for(let i=0;i<baitBallConfig.fish;i++){
  const o=baitBallOffset(i,t);
  assert(Number.isFinite(o.x+o.y+o.z+o.yaw),'offset do cardume-baita não finito');
  assert(Math.hypot(o.x,o.z)<=baitBallConfig.radius*1.01,
    'peixe fora da bola: '+Math.hypot(o.x,o.z));
  assert(Math.abs(o.y)<=baitBallConfig.radius,'bola alta demais: '+o.y);
}

// Fase 4 — dressing orgânico: contagens esparsas na faixa molhada.
assert(beachFaunaConfig.sargassum>0&&beachFaunaConfig.sargassum<=14,
  'sargaço fora da faixa esparsa: '+beachFaunaConfig.sargassum);
assert(beachFaunaConfig.leaves>=10&&beachFaunaConfig.leaves<=40,
  'folhas de mangue fora da faixa: '+beachFaunaConfig.leaves);
assert(beachFaunaConfig.foamFlecks>=10&&beachFaunaConfig.foamFlecks<=40,
  'flocos de espuma fora da faixa: '+beachFaunaConfig.foamFlecks);
assert(beachFaunaConfig.dressingBand[0]>=0&&beachFaunaConfig.dressingBand[1]<=.6,
  'faixa do dressing fora da areia molhada: '+beachFaunaConfig.dressingBand);
{
  const heightAt=(x,z)=>1.0-(z+30)*.045;
  const spots=chooseShoreSpots(heightAt,
    {band:beachFaunaConfig.dressingBand,count:beachFaunaConfig.sargassum,spacing:2.6,seed:7335});
  assert(spots.length>0,'nenhum ponto de dressing na praia sintética');
  for(const s of spots){
    assert(s.y>=beachFaunaConfig.dressingBand[0]&&s.y<=beachFaunaConfig.dressingBand[1],
      'dressing fora da faixa molhada: '+s.y);
  }
}

// Registro de observação da Enciclopédia: todo encontro de cenário e
// toda a fauna da praia têm verbete, com nome e nota no tom do jogo;
// a migração cria records.observed sem apagar o que já foi visto.
{
  for(const id of Object.keys(encounterLimits)){
    assert(faunaEntry(id),'encontro sem verbete na Enciclopédia: '+id);
  }
  for(const id of ['maria-farinha','tatuira']){
    assert(faunaEntry(id),'fauna da praia sem verbete: '+id);
  }
  const ids=new Set();
  for(const f of FAUNA_REGISTRY){
    assert(!ids.has(f.id),'verbete duplicado: '+f.id);
    ids.add(f.id);
    assert(f.name.length>2&&f.note.length>20,'verbete incompleto: '+f.id);
    assert(faunaRadius(f.id)>=5&&faunaRadius(f.id)<=15,
      'raio de observação fora da faixa: '+f.id);
  }
  assert.equal(FAUNA_REGISTRY.length,Object.keys(encounterLimits).length+2,
    'registro não cobre encontros + praia');
  assert.equal(faunaRadius('desconhecido'),6,'raio padrão de observação');
  const antigo={};
  migrateRecords(antigo);
  assert.deepEqual(antigo.observed,{},'migração não criou records.observed');
  const atual={observed:{siri:true}};
  migrateRecords(atual);
  assert.equal(atual.observed.siri,true,'migração apagou observação existente');
  const enc=readFileSync(new URL('../src/world/encounters.js',import.meta.url),'utf8');
  assert(enc.includes('onObserve'),'encounters sem o gancho onObserve');
  const praia=readFileSync(new URL('../src/world/beach-fauna.js',import.meta.url),'utf8');
  assert(praia.includes("onObserve?.('maria-farinha')"),'praia sem observação da maria-farinha');
  assert(praia.includes("onObserve?.('tatuira')"),'praia sem observação da tatuíra');
  const diario=readFileSync(new URL('../src/fishing/journal.js',import.meta.url),'utf8');
  assert(diario.includes("this.page==='fauna'"),'diário sem a página de animais');
  const principal=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  assert(principal.includes('beachFauna.onObserve'),'main sem ligar a observação da praia');
  assert(principal.includes('encounters.onObserve'),'main sem ligar a observação dos encontros');
}

// Botão de tela cheia no celular: presente no HUD do index.html, com
// o alternador (requestFullscreen + fullscreenchange) ligado no hud.js.
{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert(html.includes('id="hud-fullscreen-btn"'),'botão de tela cheia fora do index.html');
  assert(html.includes('data-page="fauna"'),'aba de animais fora do index.html');
  const hud=readFileSync(new URL('../src/ui/hud.js',import.meta.url),'utf8');
  assert(hud.includes('requestFullscreen'),'hud.js sem requestFullscreen');
  assert(hud.includes('exitFullscreen'),'hud.js sem exitFullscreen');
  assert(hud.includes('fullscreenchange'),'hud.js sem fullscreenchange');
}

console.log('testar-ecossistema: OK');
