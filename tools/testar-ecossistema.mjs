import assert from 'node:assert/strict';
import { species } from '../src/fishing/species.js';
import { migrateRecords } from '../src/fishing/progression.js';
import { marineGeometry } from '../src/world/marine-models.js';
import { encounterLimits } from '../src/world/encounters.js';
import {
  beachFaunaConfig, chooseShoreSpots, ghostCrabGeometry,
  swashPhaseAt, tatuiraVisibility,
} from '../src/world/beach-fauna.js';

function finite(geometry){
  for(const a of ['position','color','normal']){
    assert(geometry.attributes[a],a+' ausente');
    assert(geometry.attributes[a].array.every(Number.isFinite),a+' com NaN');
  }
}

// Regressão da Fase 0: o antigo 'Robalo' virou 'Agulhao' em todo o jogo.
assert(species.some(f=>f.id==='Agulhao'&&f.name==='Agulhão'),'Agulhao não registrado');
assert(!species.some(f=>f.id==='Robalo'),'Robalo ainda existe');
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

console.log('testar-ecossistema: OK');
