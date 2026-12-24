import { CatmullRomCurve3, Color, Float32BufferAttribute, Group, MathUtils, MeshLambertMaterial, Quaternion, Ray, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ProtagonistLimb } from './protagonist-rig.js';
import { Idle_Loop, Idle_Talking_Loop } from './quaternius-motion.js';
import asset from '../../modelos/Personagens/Protagonista/protagonista-jogo.glb';
import headAsset from '../../modelos/Personagens/Protagonista/rosto-uv-v4/cabeca.glb';

const tau = Math.PI * 2;
const {clamp, damp, lerp, smoothstep} = MathUtils;
const shortest = a => Math.atan2(Math.sin(a), Math.cos(a));
const worldUp = new Vector3(0, 1, 0);
const facing = new Vector3(), right = new Vector3(), travel = new Vector3();
const foot = new Vector3(), home = new Vector3(), toes = new Vector3();
const thigh = new Vector3(), shin = new Vector3(), pole = new Vector3();
const arm = new Vector3(), forearm = new Vector3(), hand = new Vector3(), back = new Vector3();
const shoulder = new Vector3(), bodyUp = new Vector3(), chestFront = new Vector3();
const turnAround = new Quaternion().setFromAxisAngle(worldUp, Math.PI);
// Only transfer relative chest and head rotations. The rod controls both wrists.
function applyMotion(track, time, weight, chest, head) {
  if (weight < .001) return;
  const frame = time * 30 % (track.length / 6);
  const a = Math.floor(frame) * 6, b = (a + 6) % track.length;
  const sample = i => weight * lerp(track[a+i], track[b+i], frame % 1);
  chest.rotateX(sample(0));
  chest.rotateY(sample(1));
  chest.rotateZ(sample(2));
  head.rotateX(sample(3));
  head.rotateY(sample(4));
  head.rotateZ(sample(5));
}
const crawl = new CatmullRomCurve3([
  [-.085,.46,.08], [.035,.39,.19], [.18,.08,.34], [.14,-.25,.23],
  [.10,-.40,.02], [.21,-.28,-.12], [.27,.03,-.16], [.09,.33,-.08],
].map(p => new Vector3(...p)), true);

// Trimmed mean of forehead and both cheeks in the approved V4 albedo.
const skinTone = new Color(0xf19350);

function matchSkin(model) {
  const bodyBase = new Color(.715694, .346700, .165133);
  const neckBase = new Color(0xef9454);
  // The face atlas already contains soft shading. Compensate for the
  // brighter response of the exposed, uniformly coloured skin in daylight.
  const limbs = skinTone.clone().multiply(new Color(.72, .61, .65));
  const neck = skinTone.clone().multiply(new Color(.84, .75, .79));
  model.traverse(part => {
    if (!part.isSkinnedMesh) return;
    const { material, geometry } = part;
    if (material.name === 'pele' && part.name.startsWith('Pele')) {
      // Multiply in linear space, keeping the original vertex shading.
      material.color.setRGB(limbs.r / bodyBase.r, limbs.g / bodyBase.g, limbs.b / bodyBase.b);
      material.roughness = .8;
      if (part.name.includes('perna')) {
        // Soften the bright instep against the shaded ankle, retaining detail.
        const { color, position, normal } = geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          const height = position.getY(i);
          const ankle = smoothstep(height, .035, .09) * (1 - smoothstep(height, .12, .19));
          const instep = smoothstep(normal.getY(i), .03, .65);
          const factor = lerp(.73, 1, smoothstep(height, .075, .16))
            * (1 + ankle * lerp(.32, -.59, instep));
          color.setXYZ(i, color.getX(i)*factor, color.getY(i)*factor, color.getZ(i)*factor);
        }
      }
    } else if (material.name === 'Rosto') {
      // White leaves the shared atlas untouched from the jaw upwards.
      const position = geometry.getAttribute('position');
      const tint = new Float32BufferAttribute(new Float32Array(position.count * 3), 3);
      for (let i = 0; i < position.count; i++) {
        const fade = smoothstep(position.getY(i), 1.405, 1.478);
        tint.setXYZ(i, lerp(neck.r / neckBase.r, 1, fade),
          lerp(neck.g / neckBase.g, 1, fade), lerp(neck.b / neckBase.b, 1, fade));
      }
      geometry.setAttribute('color', tint);
      material.vertexColors = true;
    }
  });
}

function attachVictorHead(model, head) {
  const previous = [];
  model.traverse(part => {
    if (part.isSkinnedMesh && /^(Rosto|Orelha)/.test(part.name)) previous.push(part);
  });
  const { parent, skeleton, bindMatrix } = previous[0];
  const skull = skeleton.bones.findIndex(b => b.name === 'Cabeca');
  const chest = skeleton.bones.findIndex(b => b.name === 'Torax');
  if (skull < 0 || chest < 0) throw new Error('Juntas da cabeça ausentes');
  head.traverse(part => {
    if (!part.isMesh) return;
    const { geometry, material } = part;
    // The body's mirrored root reverses front-face selection, while its
    // inverse bind matrices already cancel the mirror on skinned positions.
    const index = geometry.index;
    for (let i = 0; i < index.count; i += 3) {
      const second = index.getX(i+1);
      index.setX(i+1, index.getX(i+2));
      index.setX(i+2, second);
    }
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const n = new Vector3();
    const indices = new Uint16Array(position.count * 4);
    const weights = new Float32Array(indices.length);
    // Keep the base of the neck inside the collar when the head turns.
    for (let i = 0; i < position.count; ++i) {
      const y = position.getY(i);
      const blend = MathUtils.smoothstep(y, 1.425, 1.54);
      // Shorten the exposed neck while leaving its lower rim under the shirt.
      const rise = MathUtils.smoothstep(y, 1.375, 1.525);
      position.setY(i, y - .036 * rise);
      if (y < 1.56) {
        const t = MathUtils.clamp((y - 1.375) / .15, 0, 1);
        n.fromBufferAttribute(normal, i);
        n.y /= 1 - 1.44 * t * (1-t);
        const jaw = MathUtils.smoothstep(y,1.455,1.51) * (1-MathUtils.smoothstep(y,1.515,1.56));
        n.y *= 1 - .48 * jaw;
        n.normalize();
        normal.setXYZ(i,n.x,n.y,n.z);
      }
      indices[4*i] = skull;
      indices[4*i+1] = chest;
      weights[4*i] = blend;
      weights[4*i+1] = 1 - blend;
    }
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
    // Diffuse hair avoids a hard specular band at grazing angles.
    const surface = material.name === 'Corte' ? new MeshLambertMaterial({
      map: material.map, transparent: true, alphaTest: .035, side: material.side,
    }) : material;
    const mesh = new SkinnedMesh(geometry, surface);
    mesh.name = part.name;
    mesh.morphTargetDictionary = part.morphTargetDictionary;
    mesh.bind(skeleton, bindMatrix);
    parent.add(mesh);
  });
  for (const part of previous) part.removeFromParent();
}

export async function loadProtagonist(scene, camera, collision) {
  const loader = new GLTFLoader();
  const [{scene: model}, {scene: head}] = await Promise.all(
    [asset, headAsset].map(data => loader.parseAsync(data.buffer, ''))
  );
  attachVictorHead(model, head);
  matchSkin(model);
  const root = new Group();
  root.add(model);
  scene.add(root);
  return new Protagonist(root, model, camera, collision);
}

class Protagonist {
  constructor(root, model, camera, collision) {
    this.root = root;
    this.camera = camera;
    this.view = camera.clone(false);
    this.collision = collision;
    this.ray = new Ray();
    this.boom = new Vector3();
    this.lastFeet = new Vector3();
    this.travel = new Vector3();
    this.headMeshes = [];
    this.swimMeshes = [];
    this.mouthParts = [];
    this.eyeParts = [];
    this.bagParts = [];
    this.nextBlink = 2;
    this.nextGlance = 1;
    this.gaze = 0;
    this.gazeTarget = 0;
    this.joints = new Map();
    model.traverse(part => {
      if (part.isBone) this.joints.set(part.name, part);
      if (part.morphTargetDictionary?.Fala !== undefined) this.mouthParts.push(part);
      if (part.morphTargetDictionary?.Balanco !== undefined) this.bagParts.push(part);
      if (part.morphTargetDictionary?.Piscar !== undefined) this.eyeParts.push(part);
      if (!part.isMesh) return;
      part.frustumCulled = false;
      let parent = part;
      while (parent && !parent.isBone) parent = parent.parent;
      if (parent?.name === 'Cabeca' || /^(Pescoço|Camisa_•_gola|Rosto|Cabelo_•_|Orelha)/.test(part.name)) this.headMeshes.push(part);
      else if (!/^(Pele_•_braço|Camisa_•_(?:manga|dobra))/.test(part.name)) this.swimMeshes.push(part);
    });
    root.updateMatrixWorld(true);
    this.limbs = ['L', 'R'].map(s => new ProtagonistLimb(model, s));
    this.torsoRest = this.joint('Torax').quaternion.clone();
    this.headRest = this.joint('Cabeca').quaternion.clone();
    this.transitions = [...this.joints.values()].map(bone => ({
      bone, from: new Quaternion(), arm: /^(Braco|Antebraco|Mao|Indicador|Medio|Anelar|Minimo|Polegar)/.test(bone.name),
    }));
    this.gait = 0;
    this.swimPhase = 0;
    this.swimEffort = 0;
    this.breathPhase = 0;
    this.motionTime = this.idleWeight = this.speechWeight = 0;
    this.speed = 0;
    this.reachDrop = 0;
    this.headTurn = 0;
    this.lowering = 0;
    this.landing = 0;
    this.lieBlend = 0;
    this.talkUntil = 0;
    this.thirdPerson = false;
    this.posture = 'stand';
    root.visible = false;
  }

  joint(name) { return this.joints.get(name.replace('.', '')); }

  controls(commands, movement, player, locked) {
    if (commands.view) this.thirdPerson = !this.thirdPerson;
    const moving = Math.abs(movement.forward) + Math.abs(movement.strafe) > .08;
    if (locked || player.aboard || player.swimming || !player.grounded || commands.jump) {
      this.posture = 'stand';
      movement.crouch = false;
      return;
    }
    if (moving && (this.posture === 'sit' || this.posture === 'lie')) this.posture = 'stand';
    for (const pose of ['crouch', 'sit', 'lie']) {
      if (commands[pose]) this.posture = this.posture === pose ? 'stand' : pose;
    }
    if (movement.crouch && this.posture !== 'crouch') this.posture = 'stand';
    movement.crouch ||= this.posture === 'crouch';
    movement.resting = this.posture === 'sit' || this.posture === 'lie' ? this.posture : '';
  }

  attachFishingArm(source) {
    source.root.removeFromParent();
    source.referenceOnly = true;
    this.rightArm = this.root.getObjectByName('Pele_•_braço_e_mãoR');
    this.leftArm = this.root.getObjectByName('Pele_•_braço_e_mãoL');
    this.leftSkin = this.leftArm.material;
    const skin = source.root.getObjectByName('Pescador_Pele_Mesh');
    // Both arms share the guide skeleton. Exclude the legs from the fishing view.
    const geometry = skin.geometry.clone();
    const armBones = skin.skeleton.bones.map(b =>
      /^(UpperArm|Forearm|Hand|Thumb|Index|Middle|Ring|Pinky)\d*_[LR]$/.test(b.name));
    const indices = geometry.index.array;
    const triangles = [];
    for (let i = 0; i < indices.length; i += 3) {
      if (armBones[geometry.attributes.skinIndex.getX(indices[i])])
        triangles.push(indices[i], indices[i+1], indices[i+2]);
    }
    geometry.setIndex(triangles);
    this.guideSkin = skin;
    const arm = this.fishingArm = skin.clone(false);
    arm.name = 'FishingArms';
    arm.material = this.leftSkin.clone();
    arm.material.vertexColors = false;
    arm.material.color.multiply(new Color().fromBufferAttribute(this.leftArm.geometry.attributes.color, 0));
    arm.geometry = geometry;
    arm.visible = false;
    arm.matrixAutoUpdate = false;
    source.scene.add(arm);
  }

  visibility(active, external, swimming, fishing = false) {
    this.root.visible = active;
    for (const part of this.headMeshes) part.visible = external;
    for (const part of this.swimMeshes) part.visible = external || !swimming;
    if (this.fishingArm) {
      const useArm = active && !external && fishing;
      this.rightArm.visible = !useArm;
      this.leftArm.visible = !useArm;
      this.fishingArm.visible = useArm;
      if (useArm) {
        this.fishingArm.matrix.copy(this.guideSkin.matrixWorld);
        this.fishingArm.matrixWorldNeedsUpdate = true;
      }
    }
  }

  // Anatomical right, up the spine, and out of the chest. The GLB faces +Z.
  direction(out, r, u, f) {
    return out.set(-r, u, f).applyQuaternion(this.root.quaternion);
  }

  upperBodyLean(pitch, roll, headPitch, headTurn) {
    const chest = this.joint('Torax'), head = this.joint('Cabeca');
    chest.quaternion.copy(this.torsoRest);
    chest.rotateX(pitch);
    chest.rotateZ(roll);
    head.quaternion.copy(this.headRest);
    head.rotateX(headPitch);
    head.rotateY(headTurn);
  }

  planFoot(limb, stride, lateral, running, crouching, dt) {
    const phase = (this.gait + (limb.sign > 0 ? .5 : 0)) % 1;
    const stance = running ? .48 : .59;
    const width = .118 + lateral * .073;
    home.copy(this.lastFeet).addScaledVector(right, width * limb.sign);
    const floor = this.lastFeet.y;
    home.y += .13;
    if (!limb.onGround) {
      limb.anchor.copy(home);
      limb.takeoff.copy(home);
      limb.planted = true;
      limb.onGround = true;
      limb.soleHeading = this.heading;
    }
    const moving = this.speed > .09;
    let roll = 0;
    if (!moving) {
      foot.copy(limb.anchor);
      if (!this.turnFoot && (!limb.planted || foot.distanceToSquared(home) > .085 ** 2 ||
          Math.abs(shortest(this.heading - limb.soleHeading)) > .55)) {
        this.turnFoot = limb;
        this.turnTime = 0;
        limb.takeoff.copy(foot);
      }
      if (this.turnFoot === limb) {
        this.turnTime = Math.min(1, this.turnTime + dt / .25);
        foot.lerpVectors(limb.takeoff, home, smoothstep(this.turnTime,0,1));
        foot.y += .032 * Math.sin(Math.PI * this.turnTime);
        limb.anchor.copy(foot);
        limb.planted = this.turnTime === 1;
        limb.soleHeading += shortest(this.heading - limb.soleHeading) * (1 - Math.exp(-18 * dt));
        if (limb.planted) this.turnFoot = null;
      }
    } else if (phase < stance) {
      if (!limb.planted) {
        limb.anchor.y = limb.floor + .13;
        limb.planted = true;
      }
      foot.copy(limb.anchor);
    } else {
      const u = (phase - stance) / (1 - stance);
      if (limb.planted) {
        limb.takeoff.copy(limb.anchor);
        // Probe once per step so stairs and uneven ground have a landing.
        foot.copy(home).addScaledVector(this.travel, stride * (1 - phase + stance * .5));
        foot.y = floor;
        limb.floor = this.collision.ground?.(foot, .29, .37) ?? floor;
        limb.planted = false;
      }
      foot.copy(home).addScaledVector(this.travel, stride * (1 - phase + stance * .5));
      foot.y = limb.floor + .13;
      const arch = Math.sin(Math.PI * u);
      foot.lerpVectors(limb.takeoff, foot, u * u * (3 - 2 * u));
      foot.y += arch * arch * (crouching ? .045 : running ? .115 : lerp(.071,.036,lateral));
      limb.soleHeading += shortest(this.heading - limb.soleHeading) * (1 - Math.exp(-18 * dt));
      roll = arch * (.24 - .42 * u) * travel.dot(facing);
      limb.anchor.copy(foot);
    }
    limb.toeRoll = roll;
    limb.leg.upper.bone.getWorldPosition(home);
    const dx = home.x - foot.x, dz = home.z - foot.z;
    const reach = limb.leg.a + limb.leg.b - .007;
    return Math.max(0, home.y - foot.y - Math.sqrt(Math.max(.12, reach * reach - dx * dx - dz * dz)));
  }

  landArms(limb, wave, running, crouch, talk, airborne, rising) {
    const s = limb.sign;
    const stride = wave * s * smoothstep(this.speed, .03, 1.8);
    const bend = running ? 1.14 : crouch ? .80 : .38;
    const idle = airborne ? 0 : (1-smoothstep(this.speed,.02,.45)) * Math.sin(this.breathPhase + .7*s);
    const swing = airborne ? (rising ? 1.08 : .57) : stride * (running ? .68 : .42) + .043*idle;
    const gesturing = talk && s > 0;
    this.direction(arm, s * (airborne ? (rising ? .48 : .87) : .17+.018*idle), -Math.cos(swing), Math.sin(swing));
    const elbow = .027*idle + swing * .78 + (airborne ? (rising ? 1.10 : .71) : bend) + (gesturing ? .53 + .12 * Math.sin(this.breathPhase * 4) : 0);
    this.direction(forearm, s * (running ? -.12 : .015), -Math.cos(elbow), Math.sin(elbow));
    hand.copy(forearm);
    this.direction(back, s, .04, -.12);
    limb.armDirections(arm, forearm, hand, back);
    limb.curl(running ? 'run' : '');
  }

  swimLimb(limb, tool, source) {
    const s = limb.sign, effort = this.swimEffort;
    const kick = this.swimPhase * 2 + (s > 0 ? Math.PI : 0);
    const hip = lerp(.32 + .19 * Math.sin(kick), .36 * Math.sin(kick), effort);
    const knee = lerp(.62 + .24 * Math.cos(kick), .23 + .23 * Math.sin(kick - .95), effort);
    const spread = lerp(.17 + .12 * Math.cos(kick), .055, effort);
    this.direction(thigh, s * spread, -Math.cos(hip), Math.sin(hip));
    this.direction(shin, -s * spread * .46, -Math.cos(hip - knee), Math.sin(hip - knee));
    this.direction(toes, s * spread * .5, -.86, .28 + .21 * Math.sin(kick - 1.2));
    limb.legDirections(thigh, shin, toes, chestFront, bodyUp);

    if (this.toolHand(tool, s)) return this.equipment(limb, source, tool);
    const cycle = this.swimPhase / tau + (s > 0 ? .5 : 0);
    crawl.getPoint(cycle % 1, arm);
    const sweep = Math.sin(tau * cycle);
    this.direction(hand, s * lerp(.15 + .095 * sweep, arm.x, effort),
      lerp(-.18, arm.y, effort), lerp(.29 + .044 * Math.cos(tau * cycle), arm.z, effort));
    limb.arm.upper.bone.getWorldPosition(shoulder);
    hand.add(shoulder);
    this.direction(pole, s * .9, -.28, -.42);
    this.direction(forearm, s * (.18 - .34 * sweep), lerp(-.23, arm.y * 2.1 + .45, effort), .65);
    this.direction(back, s * .27, .12, -.95);
    limb.armTo(hand, pole, forearm, back, back);
    limb.curl('swim');
  }

  toolHand(tool, sign) {
    return tool === 'rod' || tool === 'camera' || tool === 'map'
      || (sign > 0 && (tool === 'compass' || tool === 'gps' || tool === 'tiller'));
  }

  equipment(limb, source, tool) {
    limb.hold(source, tool, tool === 'gps' ? Math.sin(Math.PI * smoothstep(source.equip, .35, 1)) : 0);
  }

  seated(limb, amount, wave = 0) {
    const s = limb.sign;
    const hip = lerp(wave * s * .4, 1.52, amount);
    const knee = lerp(.14 + Math.max(0, wave * s) * .45, 1.66, amount);
    this.direction(thigh, s * .12, -Math.cos(hip), Math.sin(hip));
    this.direction(shin, s * .06, -Math.cos(hip - knee), Math.sin(hip - knee));
    this.direction(toes, s * .06, -.13, 1);
    limb.legDirections(thigh, shin, toes, chestFront, bodyUp);
    this.direction(arm, s * .15, -.95, lerp(wave * s * .35, .31, amount));
    this.direction(forearm, -s * .23, lerp(-.87, -.38, amount), lerp(.36, .85, amount));
    this.direction(hand, -s * .18, -.38, .85);
    this.direction(back, s * (1 - .64 * amount), amount, -.03);
    limb.armDirections(arm, forearm, hand, back);
    limb.curl('');
  }

  crossingPose(dt, position, pitch, yaw, roll, seated, walk) {
    this.root.position.copy(position);
    this.root.rotation.set(pitch, yaw, roll, 'YXZ');
    this.root.quaternion.multiply(turnAround);
    this.visibility(true, true, false);
    this.direction(chestFront, 0, 0, 1);
    this.direction(bodyUp, 0, 1, 0);
    this.upperBodyLean(.07 * seated, 0, -.04 * seated, 0);
    this.gait = (this.gait + dt * 1.6 * walk) % 1;
    this.heading = yaw;
    this.posture = 'stand';
    for (const limb of this.limbs) this.seated(limb, seated, Math.sin(tau * this.gait) * walk);
    this.state = 'crossing';
  }

  update(dt, player, active, now, source, paused = false, activeClimb = null) {
    const swimming = player.swimming && !player.aboard;
    this.visibility(active, this.thirdPerson, swimming, source?.tool === 'rod' && source.root.visible);
    if (!active) { this.state = ''; return; }
    const tool = source?.tool || '';
    const climbing = activeClimb ? (activeClimb.climb.kind === 'rope' ? 'climb_rope' : 'climb_ladder') : '';
    const pose = climbing || (player.aboard ? 'boat' : swimming ? 'swim' : !player.grounded ? 'air'
      : player.crouched ? 'crouch' : this.posture);
    const changed = this.state !== pose;
    if (changed || this.lastTool !== tool) {
      this.blendTime = this.state ? .15 : 0;
      this.blendBody = changed;
      if (changed) this.reachDrop = 0;
      for (const p of this.transitions) if (changed || p.arm) p.from.copy(p.bone.quaternion);
      if (this.state === 'air' && player.grounded) this.landing = .065;
      this.state = pose;
      this.lastTool = tool;
    }
    const groundGait = pose === 'stand' || pose === 'crouch';
    const run = player.sprinting && groundGait;
    const pace = paused ? 0 : player.pace;
    this.speed = damp(this.speed, pace, 15, dt);
    const viewYaw = player.aboard ? source.bodyYaw : player.yaw;
    right.set(Math.cos(viewYaw),0,-Math.sin(viewYaw));
    facing.set(-Math.sin(viewYaw),0,-Math.cos(viewYaw));
    travel.copy(player.velocity).setY(0);
    if (travel.lengthSq() > 1e-6) travel.normalize();
    const side = travel.dot(right), forward = travel.dot(facing);
    const steer = (run ? .86 : tool ? .30 : .49) * Math.atan2(side, Math.abs(forward));
    const bias = tool === 'rod' && !player.aboard ? -.32 : 0;
    let desired = viewYaw + bias;
    if (groundGait && pace > .09) desired -= steer;
    else if (this.thirdPerson && groundGait && !tool) desired = this.heading ?? viewYaw;
    this.heading = (this.heading ?? desired) + shortest(desired - (this.heading ?? desired)) * (1 - Math.exp(-13 * dt));
    right.set(Math.cos(this.heading),0,-Math.sin(this.heading));
    facing.set(-Math.sin(this.heading),0,-Math.cos(this.heading));
    const lateral = Math.abs(travel.dot(right));
    const stride = Math.min(lerp(pose === 'crouch' ? .90 : run ? 1.95 : 1.37, run ? 1.55 : .81, lateral), .53 / Math.max(.01,lateral));
    const dx = player.feet.x - this.lastFeet.x, dz = player.feet.z - this.lastFeet.z;
    const step = Math.hypot(dx, dz);
    if (changed || step > 1.25) for (const limb of this.limbs) limb.onGround = false;
    if (changed || this.speed > .09) this.turnFoot = null;
    if (step > .0001 && step < 1.25 && groundGait && !paused) {
      this.travel.set(dx / step, 0, dz / step);
      this.gait = (this.gait + step / stride) % 1;
    }
    this.lastFeet.copy(player.feet);
    const wave = Math.cos(this.gait * tau);
    this.breathPhase = (this.breathPhase + dt * 1.4) % tau;
    const breath = Math.sin(this.breathPhase);
    const sway = .5 + .5*Math.sin(this.breathPhase - .55);
    for (const part of this.bagParts) part.morphTargetInfluences[part.morphTargetDictionary.Balanco] = sway;
    if (now > this.nextBlink + .21) this.nextBlink = now + 2.2 + Math.random()*3.1;
    const phase = clamp((now-this.nextBlink)/.21, 0, 1);
    const blink = Math.sin(Math.PI*phase)**1.4;
    if (now >= this.nextGlance) {
      this.gazeTarget = this.gazeTarget === 0 ? (Math.random() < .5 ? -.8 : .8) : 0;
      this.nextGlance = now + (this.gazeTarget ? .45 : 2) + Math.random();
    }
    this.gaze = damp(this.gaze, this.gazeTarget, 19, dt);
    for (const part of this.eyeParts) {
      const keys = part.morphTargetDictionary, weights = part.morphTargetInfluences;
      weights[keys.Piscar] = blink;
      if (keys.OlharEsquerda !== undefined) {
        weights[keys.OlharEsquerda] = Math.max(0,this.gaze)*(1-blink);
        weights[keys.OlharDireita] = Math.max(0,-this.gaze)*(1-blink);
      }
    }
    const talk = now < this.talkUntil;
    const talkWeight = talk ? (.5 + .5 * Math.sin(now * 27 + Math.sin(now * 9))) ** 1.7 : 0;
    for (const part of this.mouthParts) part.morphTargetInfluences[part.morphTargetDictionary.Fala] = talkWeight;
    this.landing = damp(this.landing, 0, 10, dt);
    this.lowering = damp(this.lowering, pose === 'crouch' ? .25 : pose === 'sit' ? .42 : 0, 12, dt);
    this.lieBlend = damp(this.lieBlend, Number(pose === 'lie'), 10, dt);
    this.root.position.copy(player.feet);
    this.root.rotation.set(0, this.heading + Math.PI, 0, 'YXZ');
    this.gearVisuals?.setFirstPerson(!this.thirdPerson);
    if (swimming) {
      const effort = smoothstep(pace + .42 * Math.abs(player.verticalVelocity), .12, 1.55);
      this.swimEffort = damp(this.swimEffort, effort, 4, dt);
      this.swimPhase = (this.swimPhase + dt * lerp(2.65,5.45,this.swimEffort)) % tau;
      const trim = clamp(-player.pitch * .48 - player.verticalVelocity * .08, -.62, .62);
      this.root.rotation.x = lerp(.36, 1.39 + trim, this.swimEffort);
      this.root.rotation.z = .095 * this.swimEffort * Math.cos(this.swimPhase);
      this.root.position.copy(player.eye).sub(this.direction(arm, 0, 1.53, .055));
      this.root.position.y -= .055;
    } else if (player.aboard) {
      this.root.position.copy(source.root.position);
      this.root.position.y -= .07; // V6 hip pivot is 7 cm higher than the seat reference.
      this.root.quaternion.copy(source.root.quaternion).multiply(turnAround);
    } else {
      const gap = this.thirdPerson ? 0 : lerp(tool ? .012 : .06, tool ? .095 : .17, smoothstep(-player.pitch,.43,1.44));
      this.root.position.addScaledVector(facing, -gap);
      this.root.position.y += -.025 - this.lowering - this.landing
        + .14 * this.lieBlend + smoothstep(this.speed, .12, 2) * (.5 - wave * wave) * .022;
      this.root.rotation.x = -Math.PI / 2 * this.lieBlend;
      this.root.position.addScaledVector(facing, 1.53 * Math.sin(Math.PI / 2 * this.lieBlend));
    }
    if (activeClimb) {
      this.heading = activeClimb.climb.yaw;
      this.root.rotation.set(0, this.heading + Math.PI, 0, 'YXZ');
    }
    this.direction(chestFront, 0, 0, 1);
    this.direction(bodyUp, 0, 1, 0);
    const lean = activeClimb ? 0.18 : ((pose === 'crouch' ? .25 : run ? .14 : 0) + .009 * breath);
    this.headTurn = damp(this.headTurn, activeClimb ? 0 : .38 * clamp(shortest(viewYaw - this.heading), -.85, .85), 9, dt);
    this.upperBodyLean(lean, groundGait ? .023 * wave * smoothstep(this.speed,0,2) : 0,
      activeClimb ? -0.45 : (swimming ? -.43 * this.swimEffort : -lean * .65),
      this.headTurn);
    if (!paused) this.motionTime += dt;
    const resting = pose === 'stand' ? 1 - smoothstep(this.speed,.04,.65) : 0;
    const strength = tool === 'rod' ? .55 : 1;
    this.idleWeight = damp(this.idleWeight, talk ? 0 : resting * strength, 8, dt);
    this.speechWeight = damp(this.speechWeight, talk ? resting * strength : 0, 8, dt);
    const chest = this.joint('Torax'), head = this.joint('Cabeca');
    applyMotion(Idle_Loop, this.motionTime, this.idleWeight, chest, head);
    applyMotion(Idle_Talking_Loop, this.motionTime, this.speechWeight, chest, head);

    if (groundGait) {
      let drop = 0;
      for (const limb of this.limbs) drop = Math.max(drop, this.planFoot(limb, stride, lateral, run, pose === 'crouch', dt));
      this.reachDrop = damp(this.reachDrop, Math.min(.16, drop), 20, dt);
      this.root.position.y -= this.reachDrop;
      this.joint('Torax').rotateY(.072 * Math.sin(this.gait * tau) * smoothstep(this.speed,.15,2));
    }
    for (const limb of this.limbs) {
      if (activeClimb) {
        const s = limb.sign;
        const isRope = climbing === 'climb_rope';
        const cycle = (activeClimb.t * Math.max(4, Math.round(activeClimb.duration * 2.2)) * (activeClimb.dir > 0 ? 1 : -1)) * tau;
        const ph = cycle + (s > 0 ? Math.PI : 0);
        const reach = Math.sin(ph);
        const lift = Math.max(0, Math.cos(ph));
        // Alternating hand-over-hand gripping rungs or braided rope!
        this.direction(arm, s * (isRope ? 0.08 : 0.28), 0.35 + reach * 0.55, isRope ? 0.58 : 0.48);
        this.direction(forearm, s * (isRope ? -0.06 : 0.06), 0.72 + reach * 0.22, isRope ? 0.28 : 0.36);
        this.direction(hand, 0, 0.55, 0.65);
        this.direction(back, s * 0.15, 0.15, -0.95);
        limb.armDirections(arm, forearm, hand, back);
        limb.curl('hold');
        // Alternating stepping knees pushing up the rock/rungs!
        const hip = 0.22 + lift * 0.72;
        const knee = 0.35 + lift * 0.95;
        this.direction(thigh, s * (isRope ? 0.14 : 0.18), -Math.cos(hip), Math.sin(hip));
        this.direction(shin, s * 0.04, -Math.cos(hip - knee), Math.sin(hip - knee));
        this.direction(toes, 0, -0.25, 0.95);
        limb.legDirections(thigh, shin, toes, chestFront, bodyUp);
      } else if (swimming) this.swimLimb(limb, tool, source);
      else {
        if (pose === 'boat' || pose === 'sit') this.seated(limb, 1);
        else {
          if (groundGait) {
            toes.set(-Math.sin(limb.soleHeading),0,-Math.cos(limb.soleHeading))
              .multiplyScalar(Math.cos(limb.toeRoll)).addScaledVector(worldUp, Math.sin(limb.toeRoll));
            pole.copy(facing).addScaledVector(right, limb.sign * .14);
            limb.legTo(limb.anchor, facing, worldUp, toes, pole);
          }
          else {
            const air = pose === 'air', launch = smoothstep(player.verticalVelocity, -2, 2);
            const hip = air ? .14 + launch * (.33 + limb.sign * .17) : .04;
            this.direction(thigh, limb.sign * .08, -Math.cos(hip), Math.sin(hip));
            this.direction(shin, limb.sign * .025, -.95, air ? -.23 - .41 * launch : -.04);
            this.direction(toes, 0, air ? -.29 : -.13, 1);
            limb.legDirections(thigh, shin, toes, chestFront, bodyUp);
          }
          this.landArms(limb, wave * (forward < -.12 ? -1 : 1) * (1 - .53 * lateral), run, pose === 'crouch', talk, pose === 'air', player.verticalVelocity > 0);
        }
        if (this.toolHand(tool, limb.sign)) this.equipment(limb, source, tool);
        else if (source?.doorReach && limb.sign > 0) limb.hold(source, '');
      }
    }
    if (this.blendTime > 0) {
      this.blendTime = Math.max(0, this.blendTime - dt);
      const weight = smoothstep(this.blendTime, 0, .15);
      for (const {bone,from,arm} of this.transitions) if (this.blendBody || arm) bone.quaternion.slerp(from, weight);
    }
  }

  cameraFor(dt) {
    const view = this.view;
    view.copy(this.camera, false);
    this.camera.getWorldDirection(this.boom).multiplyScalar(-3);
    this.boom.y += .55;
    this.ray.origin.copy(this.camera.position);
    this.ray.direction.copy(this.boom).normalize();
    let far = this.boom.length(), near = 0;
    if (this.collision.blocksView(this.ray, far)) {
      for (let i = 0; i < 8; i++) {
        const mid = (near + far) * .5;
        if (this.collision.blocksView(this.ray, mid)) far = mid;
        else near = mid;
      }
      far = Math.max(0, near - .15);
    }
    this.distance = Math.min(far, damp(this.distance ?? far, far, 12, dt));
    view.position.copy(this.ray.origin).addScaledVector(this.ray.direction, this.distance);
    this.root.visible = this.distance > .85;
    this.gearVisuals?.setFirstPerson(!this.thirdPerson || this.distance <= .85);
    view.updateMatrixWorld(true);
    return view;
  }
}
