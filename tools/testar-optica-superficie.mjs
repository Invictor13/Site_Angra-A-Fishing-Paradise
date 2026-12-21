import assert from 'node:assert/strict';
import { PerspectiveCamera,Vector3 } from 'three';
import { residentSurfaceRadius,surfaceClearWindow } from '../src/world/surface-optics.js';
import { tourStations } from '../src/core/auto-tour.js';

const sample={depth:1.5,lookY:.91,range:3,coverage:32,visibility:1,density:1,rain:0,sea:.12};
const clear=overrides=>surfaceClearWindow({...sample,...overrides});
assert(clear({})>.65,'nearby rocks and fish should remain visible');
assert(clear({lookY:.08})===0,'no grazing-ray holes');
assert(clear({lookY:.30})<.26,'oblique water is not glass');
assert(clear({range:14.6})===0,'fade out before far culling');
assert(clear({depth:9})===0,'deep sea is opaque');
assert(clear({density:2})<clear({}),'murky settings reduce transmission');
assert(clear({rain:.9,sea:.8})<clear({}),'weather reduces transmission');
assert(clear({coverage:0})===0,'never show absent terrain');
assert(clear({coverage:4})===0,'never see past the resident radius');
assert(clear({depth:.25,lookY:.9,range:2})>.9,'thin nearby shallows stay transparent');
for(let depth=.25;depth<13;depth+=.25){
  for(let lookY=.05;lookY<=1;lookY+=.05){
    for(let range=.5;range<20;range+=.5){
      const r=clear({depth,lookY,range});
      assert(r>=0&&r<=1&&Number.isFinite(r));
      assert(clear({depth,lookY,range:range+.5})<=r+1e-10);
    }
  }
}

const tiles=new Map();
const eye={x:31,z:31};
assert.equal(residentSurfaceRadius(eye,tiles,32),0);
tiles.set('0,0',{});
assert.equal(residentSurfaceRadius(eye,tiles,32),1);
tiles.set('1,0',{});tiles.set('0,1',{});
assert(Math.abs(residentSurfaceRadius(eye,tiles,32)-Math.sqrt(2))<1e-9,'unloaded diagonal is respected');
tiles.set('1,1',{});
assert.equal(residentSurfaceRadius(eye,tiles,32),31);
assert.equal(residentSurfaceRadius(eye,tiles,32,false),0);
for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)tiles.set(`${x},${z}`,{});
assert.equal(residentSurfaceRadius(eye,tiles,32),32);

const station=tourStations.find(s=>s.id==='bonfim-optica');
const camera=new PerspectiveCamera(),dir=new Vector3();
station.pose(camera,1,0);camera.getWorldDirection(dir);assert(dir.y<-.75);
station.pose(camera,12,0);camera.getWorldDirection(dir);assert(Math.abs(dir.y)<.04);
station.pose(camera,21,0);camera.getWorldDirection(dir);assert(dir.y<-.75);
console.log('Surface optics: near clarity, grazing opacity, depth, weather, tile coverage and review camera OK');
