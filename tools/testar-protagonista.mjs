import assert from 'node:assert/strict';
import { Matrix4, PerspectiveCamera, Scene, Vector3 } from 'three';
import { Input } from '../src/player/input.js';
import { Player } from '../src/player/player.js';
import { loadProtagonist } from '../src/player/protagonist.js';
import { loadPlayerBody } from '../src/player/body.js';
import { loadFishingGear } from '../src/fishing/gear.js';

async function test() {
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({width:1,height:1,close(){}});
  const collision = {
    blocksView: () => false,
    ground: () => 0,
    resolve: p => { p.y = Math.max(0,p.y); return p.y <= .006; },
  };
  const scene = new Scene(), camera = new PerspectiveCamera(64,16/9,.045,1600);
  const player = new Player(camera, collision, new Vector3(), -2, 0);
  player.pitch = 0;
  const gear = await loadFishingGear(scene,camera);
  const guide = await loadPlayerBody(scene,camera,gear,null);
  const hero = await loadProtagonist(scene,camera,collision);
  hero.attachFishingArm(guide);
  const session = {state:'idle',tension:0,rod:{lift:0,side:0}};
  const ocean = {time:0,uniforms:{}};
  const dt = 1/60;
  const position = name => hero.joint(name).getWorldPosition(new Vector3());
  function advance(frames, slot = 0, movement) {
    for (let i = 0; i < frames; i++) {
      if (movement) player.move(dt, movement, -2);
      player.syncCamera(dt);
      camera.updateMatrixWorld(true);
      ocean.time += dt;
      gear.update(dt,session,ocean,slot === 1,player);
      guide.update(dt,{mode:'play',player,gear,slot,oceanTime:ocean.time});
      hero.update(dt,player,true,ocean.time,guide);
    }
    hero.root.updateMatrixWorld(true);
  }
  advance(40, 1);
  assert(hero.fishingArm.visible && !hero.rightArm.visible);
  assert.equal(hero.fishingArm.skeleton, guide.root.getObjectByName('Pescador_Pele_Mesh').skeleton);
  assert(!hero.leftArm.visible);
  const bones = new Set(Array.from(hero.fishingArm.geometry.index.array, i =>
    hero.fishingArm.skeleton.bones[hero.fishingArm.geometry.attributes.skinIndex.getX(i)].name));
  assert(bones.has('Hand_L') && bones.has('Hand_R'));
  hero.thirdPerson = true;
  advance(1, 1);
  assert(!hero.fishingArm.visible && hero.rightArm.visible && hero.leftArm.visible);
  hero.thirdPerson = false;
  advance(1, 1);
  assert(hero.fishingArm.visible && !hero.rightArm.visible);
  advance(40, 0);
  assert(!hero.fishingArm.visible && hero.rightArm.visible);
  assert.equal(hero.leftArm.material, hero.leftSkin);
  const iris = hero.eyeParts.find(part => part.morphTargetDictionary.OlharEsquerda !== undefined);
  assert(iris && hero.mouthParts.length);
  hero.nextBlink = ocean.time;
  hero.nextGlance = Infinity;
  hero.gazeTarget = .8;
  hero.talkUntil = ocean.time + 1;
  advance(6);
  assert(iris.morphTargetInfluences[iris.morphTargetDictionary.Piscar] > .95);
  advance(15);
  assert(iris.morphTargetInfluences[iris.morphTargetDictionary.OlharEsquerda] > .6);
  hero.gazeTarget = -.8;
  advance(12);
  assert(iris.morphTargetInfluences[iris.morphTargetDictionary.OlharDireita] > .6);
  assert(hero.mouthParts.some(part => part.morphTargetInfluences[part.morphTargetDictionary.Fala] > 0));
  hero.talkUntil = 0;
  const input = Object.assign(Object.create(Input.prototype),{
    keys:new Set(),touchHeld:new Set(),touchMove:{forward:0,strafe:0,sprint:false},
  });
  for (const ctrl of ['ControlLeft','ControlRight']) {
    input.keys.add(ctrl);
    const movement = input.movement();
    hero.controls({},movement,player,false);
    advance(2,0,movement);
    assert(player.crouched && player.eye.y - player.feet.y < 1.40);
    input.keys.delete(ctrl);
    advance(2,0,input.movement());
    assert(!player.crouched && player.eye.y - player.feet.y > 1.60);
  }
  hero.controls({view:true},input.movement(),player,false);
  assert(hero.thirdPerson);
  input.keys.add('KeyD');
  advance(40,0,input.movement());
  const anchor = new Map();
  let supports = 0, lifts = 0;
  for (let i = 0; i < 100; i++) {
    advance(1,0,input.movement());
    for (const limb of hero.limbs) {
      const pos = position('Pe'+limb.side);
      if (limb.planted && anchor.has(limb.side)) {
        assert(pos.distanceTo(anchor.get(limb.side)) < .006, 'o pé de apoio escorregou');
        supports++;
      }
      if (limb.planted) anchor.set(limb.side,pos);
      else {
        anchor.delete(limb.side);
        if (pos.y > player.feet.y+.155) lifts++;
      }
    }
    assert(position('PeL').distanceTo(position('PeR')) < .73, 'abertura excessiva no passo lateral');
  }
  assert(supports > 50 && lifts > 12);
  input.keys.clear(); input.keys.add('KeyW'); input.keys.add('ShiftRight');
  advance(35,0,input.movement());
  assert(player.sprinting);
  player.requestJump();
  advance(6,0,input.movement());
  assert.equal(hero.state,'air');
  advance(65,0,input.movement());
  assert(player.grounded);
  input.keys.clear();
  advance(30,0,input.movement());

  // Check the visible V6 palm and actual skinned fingertips at the dial.
  const handMesh = hero.root.getObjectsByProperty('isSkinnedMesh',true).find(o=>o.name.includes('braço') && o.name.endsWith('R'));
  const local = new Matrix4(), vertex = new Vector3();
  for (const external of [true,false]) {
    hero.thirdPerson = external;
    for (const slot of [1,2,3]) {
      for (const pitch of [-1.05,0,1.12]) {
        player.pitch = pitch;
        advance(32,slot);
        for (const s of slot === 2 ? ['R'] : ['L','R']) {
          if (slot === 1 && !external) {
            assert(hero.fishingArm.visible && !hero.leftArm.visible && !hero.rightArm.visible);
            const axis = name => new Vector3(0,1,0).transformDirection(guide.bones.get(name+'_'+s).matrixWorld);
            assert(axis('Hand').angleTo(axis('Forearm')) < .5, 'flexão em primeira pessoa '+s);
          }
          const wrist = position('Mao'+s);
          const palm = position('Indicador1'+s).add(position('Minimo1'+s)).multiplyScalar(.5).sub(wrist);
          const forearm = wrist.clone().sub(position('Antebraco'+s));
          assert(palm.angleTo(forearm) < .65, 'flexão excessiva no punho '+slot+s);
          if (slot === 1) {
            const grip = s === 'R' ? gear.crankKnob.getWorldPosition(new Vector3())
              : new Vector3(0,.125,.004).applyMatrix4(gear.rod.matrixWorld);
            assert(wrist.distanceTo(grip) < .107, `mão ${s} a ${wrist.distanceTo(grip).toFixed(3)} m da vara, pitch=${pitch}, terceira pessoa=${external}`);
          }
        }
        if (slot === 2) {
          local.copy(guide.compass.matrixWorld).invert().multiply(handMesh.matrixWorld);
          for (let i = 0; i < handMesh.geometry.attributes.position.count; i += 5) {
            handMesh.getVertexPosition(i,vertex).applyMatrix4(local);
            assert(vertex.y < .010 || Math.hypot(vertex.x,vertex.z) > .034, 'dedo sobre a agulha');
          }
        }
      }
    }
  }
  assert(hero.headMeshes.every(m=>!m.visible));
  player.pitch = 0;
  player.swimming = true;
  player.grounded = false;
  player.pace = 2.1;
  advance(90);
  assert(hero.swimMeshes.every(m=>!m.visible));
  let low = Infinity, high = -Infinity, handsVisible = 0;
  for (let i = 0; i < 90; i++) {
    advance(1);
    const difference = position('PeL').y - position('PeR').y;
    low = Math.min(low,difference); high = Math.max(high,difference);
    if (['L','R'].some(s=>{
      const p = position('Medio1'+s).project(camera);
      return Math.abs(p.x)<1 && Math.abs(p.y)<1 && p.z>-1 && p.z<1;
    })) handsVisible++;
  }
  assert(low < -.18 && high > .18, 'pernadas sem alternância');
  assert(handsVisible > 25, 'braçadas fora da câmera dos olhos');
  player.pace = 0;
  advance(120);
  assert(hero.root.rotation.x < .53, 'flutuação parada');
  hero.crossingPose(dt,new Vector3(0,.2,0),.04,.3,.07,1,0);
  assert(hero.root.visible && hero.headMeshes.every(m=>m.visible));
  assert.equal(guide.root.parent,null);
  console.log('Protagonista: câmeras, agachamento, corrida, salto, apoio dos pés, empunhaduras, nado e travessia OK');
}
test().catch(e=>{console.error(e);process.exitCode=1;});

