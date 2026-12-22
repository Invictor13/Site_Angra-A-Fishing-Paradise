import asset from "./modelos/Personagens/Protagonista/Victor-Quaternius-ajuste.glb";
import {Scene,PerspectiveCamera,Vector3,MeshStandardMaterial,WebGLRenderer,Color,HemisphereLight,DirectionalLight} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import { MathUtils, Matrix4, Quaternion } from 'three';

const x = new Vector3(), y = new Vector3(), z = new Vector3();
const localY = new Vector3(), localZ = new Vector3();
const inverse = new Matrix4(), basis = new Matrix4();
const rotation = new Quaternion();
const pivot = new Quaternion(), correction = new Quaternion();
const origin = new Vector3(), line = new Vector3(), bend = new Vector3();
const upper = new Vector3(), lower = new Vector3();
const target = new Vector3(), pole = new Vector3(), dorsal = new Vector3(), upperDorsal = new Vector3();
const along = new Vector3(), across = new Vector3(), index = new Vector3(), pinky = new Vector3();
const fingers = ['Indicador', 'Medio', 'Anelar', 'Minimo', 'Polegar'];

function frame(longAxis, back, out) {
  y.copy(longAxis).normalize();
  x.crossVectors(y, back);
  if (x.lengthSq() < 1e-8) x.crossVectors(y, z.set(Math.abs(y.x) < .8 ? 1 : 0, 0, Math.abs(y.x) < .8 ? 0 : 1));
  x.normalize();
  z.crossVectors(x, y);
  return out.setFromRotationMatrix(basis.makeBasis(x, y, z));
}

// The Blender armature has a mirrored parent. Build both axes in parent space
// before taking their cross product, retaining the roll of the wrist and elbow.
function bind(bone, axisWorld, backWorld) {
  inverse.copy(bone.matrixWorld).invert();
  localY.copy(axisWorld).transformDirection(inverse);
  localZ.copy(backWorld).transformDirection(inverse);
  return { bone, fromFrame: frame(localY, localZ, new Quaternion()).invert() };
}

function orient(joint, axisWorld, backWorld) {
  const bone = joint.bone;
  bone.parent.updateWorldMatrix(true, false);
  inverse.copy(bone.parent.matrixWorld).invert();
  localY.copy(axisWorld).transformDirection(inverse);
  localZ.copy(backWorld).transformDirection(inverse);
  frame(localY, localZ, bone.quaternion).multiply(joint.fromFrame);
}

function chain(a, b, end, back) {
  const start = a.getWorldPosition(new Vector3());
  const mid = b.getWorldPosition(new Vector3());
  const tip = end.getWorldPosition(new Vector3());
  return {
    upper: bind(a, upper.subVectors(mid, start), back),
    lower: bind(b, lower.subVectors(tip, mid), back),
    a: start.distanceTo(mid), b: mid.distanceTo(tip),
  };
}

// Analytic two-link IK. Keep the bind lengths even at full extension.
function solve(limb, goal, poleHint, upperBack, lowerBack) {
  limb.upper.bone.getWorldPosition(origin);
  line.subVectors(goal, origin);
  const distance = MathUtils.clamp(line.length(), Math.abs(limb.a - limb.b) + .004, limb.a + limb.b - .001);
  if (line.lengthSq() < 1e-8) line.set(0, -1, 0);
  line.normalize();
  bend.copy(poleHint).addScaledVector(line, -poleHint.dot(line));
  if (bend.lengthSq() < 1e-8) {
    bend.set(Math.abs(line.y) > .8 ? 1 : 0, Math.abs(line.y) > .8 ? 0 : -1, 0);
    bend.addScaledVector(line, -bend.dot(line));
  }
  const alongBone = (limb.a * limb.a + distance * distance - limb.b * limb.b) / (2 * distance);
  upper.copy(line).multiplyScalar(alongBone).addScaledVector(bend.normalize(), Math.sqrt(Math.max(0, limb.a * limb.a - alongBone * alongBone)));
  lower.copy(line).multiplyScalar(distance).sub(upper);
  orient(limb.upper, upper, upperBack);
  orient(limb.lower, lower, lowerBack);
}

function curlJoint(bone, toward) {
  inverse.copy(bone.matrixWorld).invert();
  localZ.copy(toward).transformDirection(inverse);
  return { bone, rest: bone.quaternion.clone(), hinge: new Vector3(0, 1, 0).cross(localZ).normalize() };
}

export class ProtagonistLimb {
  constructor(model, side) {
    this.side = side;
    this.sign = side === 'R' ? 1 : -1;
    const bone = name => model.getObjectByName(name + side);
    const hand = bone('Mao'), foot = bone('Pe');
    bone('Indicador1').getWorldPosition(index);
    bone('Minimo1').getWorldPosition(pinky);
    along.addVectors(index, pinky).multiplyScalar(.5).sub(hand.getWorldPosition(origin)).normalize();
    across.subVectors(pinky, index).normalize();
    dorsal.crossVectors(across, along).multiplyScalar(this.sign).normalize();
    this.arm = chain(bone('Braco'), bone('Antebraco'), hand, dorsal);
    this.hand = bind(hand, along, dorsal);
    this.digits = fingers.map((name, i) => {
      const thumb = i === 4;
      const toward = dorsal.clone().negate();
      if (thumb) toward.multiplyScalar(this.side==="R"?-.14:.45).addScaledVector(across, .9);
      return Array.from({length: 3}, (_, j) => curlJoint(bone(name + (j + 1)), toward));
    });
    const front = new Vector3(0, 0, 1);
    this.leg = chain(bone('Coxa'), bone('Canela'), foot, front);
    this.foot = bind(foot, front, new Vector3(0, 1, 0));
    this.anchor = new Vector3();
    this.takeoff = new Vector3();
    this.planted = false;
    this.onGround = false;
  }

  legTo(goal, forward, up, toeDirection, kneePole = forward) {
    solve(this.leg, goal, kneePole, forward, forward);
    orient(this.foot, toeDirection, up);
  }

  legDirections(thigh, shin, toes, forward, up) {
    orient(this.leg.upper, thigh, forward);
    orient(this.leg.lower, shin, forward);
    orient(this.foot, toes, up);
  }

  armTo(goal, elbowPole, handDirection, handBack, armBack) {
    solve(this.arm, goal, elbowPole, armBack, handBack);
    orient(this.hand, handDirection, handBack);
  }

  armDirections(arm, forearm, handDirection, back) {
    orient(this.arm.upper, arm, back);
    orient(this.arm.lower, forearm, back);
    orient(this.hand, handDirection, back);
  }

  curl(tool, release = 0, load = 0, gesture = 0) {
    let grip = .19, thumb = .17;
    const right = this.side === 'R';
    switch (tool) {
      case 'run': grip = .45; thumb = .29; break;
      case 'rod': grip = (right ? 1.03 : 1.12) + .08 * load; thumb = right ? .69 : .74; break;
      case 'compass': grip = .34; thumb = .12; break;
      case 'gps': grip = .90; thumb = .36 + gesture * .30; break;
      case 'map': grip = .35; thumb = .48; break;
      case 'camera': grip = .92; thumb = .52; break;
      case 'tiller': grip = .96; thumb = .76; break;
      case 'swim': grip = .04; thumb = .15; break;
    }
    for (let i = 0; i < this.digits.length; i++) {
      let amount = grip * (.90 + i * .055);
      if (tool === 'rod' && !right && i === 0) amount *= 1 - .85 * release;
      if (tool === 'rod' && right && i >= 2) amount *= i === 2 ? .83 : .74;
      if (tool === 'camera' && right && i === 0) amount *= .47;
      const joints = this.digits[i];
      for (let j = 0; j < joints.length; j++) {
        const {bone, rest, hinge} = joints[j];
        const crank = tool === 'rod' && right;
        const bend = crank ? [1.12, 1.32, 1.04][j] : (j === 0 ? .78 : j === 1 ? 1.12 : .68);
        const angle = i === 4 ? thumb * (j ? .73 : 1) : amount * bend;
        bone.quaternion.copy(rest).multiply(rotation.setFromAxisAngle(hinge, angle));
      }
    }
  }

  hold(source, tool, gesture = 0) {
    const oldHand = source.bones.get('Hand_' + this.side);
    const oldForearm = source.bones.get('Forearm_' + this.side);
    const oldUpper = source.bones.get('UpperArm_' + this.side);
    oldHand.getWorldPosition(target);
    along.set(0, 1, 0).transformDirection(oldHand.matrixWorld);
    dorsal.set(0, 0, 1).transformDirection(oldHand.matrixWorld);
    oldForearm.getWorldPosition(pole).sub(oldUpper.getWorldPosition(origin));
    upperDorsal.set(0, 0, 1).transformDirection(oldForearm.matrixWorld);

    let reader;
    if (tool === 'compass') {
      // Support the brass case from below, with the thumb outside the dial.
      reader = source.compass;
      const m = reader.matrixWorld;
      along.set(-.54, .02, -.84).transformDirection(m);
      dorsal.set(0, -1, 0).transformDirection(m);
      target.set(.014, -.029, -.005).applyMatrix4(m).addScaledVector(along, -.048);
    } else if (tool === 'gps') {
      reader = source.gps.model;
      const m = reader.matrixWorld;
      along.set(-.24, .46, -.86).transformDirection(m);
      dorsal.set(.92, -.1, .38).transformDirection(m);
      target.set(.043, -.051, -.017).applyMatrix4(m).addScaledVector(along, -.072);
    } else if (tool === 'rod' && source.equip >= 1) {
      // Anchor the socket to the moving cork/crank even when the guide arm
      // has reached its extension limit. The V6 palm is narrower at the MCPs.
      if (this.side === 'L') {
        target.set(0, .125, .004).applyMatrix4(source.gear.rod.matrixWorld);
        target.addScaledVector(along, -.094).addScaledVector(dorsal, .023);
      } else {
        source.gear.crankKnob.getWorldPosition(target);
        across.crossVectors(along, dorsal).normalize();
        target.addScaledVector(across, -.011).addScaledVector(along, -.106).addScaledVector(dorsal, .046);
      }
    }
    if (reader) {
      this.arm.upper.bone.getWorldPosition(origin);
      line.subVectors(target, origin);
      const reach = this.arm.a + this.arm.b - .012;
      if (line.lengthSq() > reach * reach) {
        origin.add(line.setLength(reach)).sub(target);
        reader.position.add(origin);
        target.add(origin);
      }
      pole.set(.67,-.72,.18).transformDirection(source.camera.matrixWorld);
      upperDorsal.copy(dorsal);
      solve(this.arm, target, pole, upperDorsal, dorsal);
      // Rotate the device with the palm about the wrist. The dial remains in
      // the same socket while the forearm limits flexion at steep view angles.
      const flex = along.angleTo(lower);
      if (flex > .43) {
        pivot.setFromUnitVectors(along, lower.normalize());
        correction.identity().slerp(pivot, 1 - .43 / flex);
        reader.position.sub(target).applyQuaternion(correction).add(target);
        reader.quaternion.premultiply(correction);
        along.applyQuaternion(correction);
        dorsal.applyQuaternion(correction);
      }
      reader.updateMatrixWorld(true);
    }
    this.armTo(target, pole, along, dorsal, upperDorsal);
    this.curl(tool, source.gear?.releaseFinger, source.gear?.load, gesture);
  }
}


import {loadPlayerBody} from "./src/player/body.js";
import {loadFishingGear} from "./src/fishing/gear.js";
import {Player} from "./src/player/player.js";
(async () => {
  const scene = new Scene(), camera = new PerspectiveCamera(64, 16 / 9, 0.045, 1600);
  const player = new Player(camera, { ground: () => 0 }, new Vector3(), -2, 0);
  const gear = await loadFishingGear(scene, camera), guide = await loadPlayerBody(scene, camera, gear, null);
  guide.root.removeFromParent();
  guide.referenceOnly = true;
  const { scene: model } = await new GLTFLoader().parseAsync(asset.buffer, "");
  scene.add(model);
  player.yaw=0;
  model.rotation.y = Math.PI;
  model.updateMatrixWorld(true);
  const names = { Mao: "hand", Braco: "upperarm", Antebraco: "lowerarm", Coxa: "thigh", Canela: "calf", Pe: "foot", Indicador: "index", Medio: "middle", Anelar: "ring", Minimo: "pinky", Polegar: "thumb" };
  const rig2 = { getObjectByName(n) {
    const [, base, num, s] = n.match(/^([A-Za-z]+?)(\d?)([LR])$/);
    return model.getObjectByName(names[base] + (num ? "_0" + num : "") + "_" + s.toLowerCase());
  } };
  const limbs = ["L", "R"].map((s) => new ProtagonistLimb(rig2, s));
  let time = 0;
  player.grounded = true;
  for (const pitch of [0]) {
    player.pitch = pitch;
    for (let i = 0; i < 65; i++) {
      time += 1 / 60;
      player.syncCamera(1 / 60);
      camera.updateMatrixWorld(true);
      gear.update(1 / 60, { state: "idle", tension: 0, rod: { lift: 0, side: 0 } }, { time, uniforms: {} }, true, player);
      guide.update(1 / 60, { mode: "play", player, gear, slot: 1, oceanTime: time });
      model.position.copy(player.feet);
      model.updateMatrixWorld(true);
      for (const limb of limbs) limb.hold(guide, "rod");
    }

  }
  const r=new WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  r.setSize(1152,648);scene.background=new Color(0xb8d5df);scene.add(new HemisphereLight(0xfff8ef,0x9aa1a6,1.5));
  const sun=new DirectionalLight(0xffeedc,2);sun.position.set(-2,4,2);scene.add(sun);

  const out=async()=>{const img=new Image();img.src=r.domElement.toDataURL();await img.decode();document.body.append(img)};
  const copy=model.getObjectByName("SuperHero_Male");
  const whole=copy.geometry;copy.geometry=whole.clone();
  const g=copy.geometry,idx=g.index.array,keep=[];
  for(let i=0;i<idx.length;i+=3)if(Math.abs(g.attributes.position.getX(idx[i]))>.27)keep.push(idx[i],idx[i+1],idx[i+2]);
  g.setIndex(keep);
  model.traverse(o=>{if(o.isMesh)o.visible=o===copy || /manga|dobra/.test(o.name)});
  r.render(scene,camera);await out();
  camera.setViewOffset(1152,648,642,304,510,344);r.setSize(1020,688);r.render(scene,camera);window.closeHand=r.domElement.toDataURL().split(",")[1];camera.clearViewOffset();
  copy.geometry=whole;model.traverse(o=>{if(o.isMesh)o.visible=true});
  camera.visible=false;sun.position.set(-2,3,-4);sun.intensity=2.2;
  for(const limb of limbs){
    const s=limb.sign;
    limb.armDirections(new Vector3(.19*s,-1,.06),new Vector3(.09*s,-1,-.19),new Vector3(.01*s,-1,-.14),new Vector3(s,0,-.12));limb.curl("run");
  }
  model.position.set(0,0,0);scene.background=new Color(0xefe3d0);
  const ref=new Image();ref.src="ref.png";await ref.decode();
  const panel=document.createElement("canvas");panel.width=1680;panel.height=800;
  const ctx=panel.getContext("2d");ctx.fillStyle="#efe3d0";ctx.fillRect(0,0,1680,800);ctx.drawImage(ref,358,0,884,1600,0,0,420,760);
  const view=new PerspectiveCamera(18,420/760,.01,30);
  r.setSize(420,760);
  for(const [i,angle] of [0,-1.57,-.46].entries()){
    view.position.set(6.26*Math.sin(angle),1.27,-6.26*Math.cos(angle));view.lookAt(0,.903,0);r.render(scene,view);ctx.drawImage(r.domElement,420*(i+1),0)
  }
  ctx.font="20px Segoe UI";ctx.textAlign="center";ctx.fillStyle="#3d3429";
  ["Arte enviada","Frente","Perfil","3/4"].forEach((t,i)=>ctx.fillText(t,210+420*i,787));
  window.panel=panel.toDataURL().split(",")[1];const faces=document.createElement("canvas");faces.width=1440;faces.height=560;
  const context=faces.getContext("2d");view.aspect=480/560;view.zoom=3.05;view.updateProjectionMatrix();r.setSize(480,560);
  for(const [i,a] of [-.36,-1.57,-2.92].entries()){
   view.position.set(6.26*Math.sin(a),1.64,-6.26*Math.cos(a));view.lookAt(0,1.54,0);
   r.render(scene,view);context.drawImage(r.domElement,480*i,0)
  }
  window.neck=faces.toDataURL().split(",")[1];window.ready=true;
})().catch(e=>{document.body.innerText=e.stack;window.error=e.stack})
