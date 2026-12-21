import { Group, Matrix4, MathUtils, Quaternion, Ray, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import asset from '../../modelos/Personagens/Protagonista/protagonista-jogo.glb';

// GLB bone names carry dots ('Coxa.L'), but callers use both 'Coxa.L' and
// 'CoxaL'. The old code keyed the map by the raw name and looked up
// PropertyBinding.sanitizeNodeName(name), which strips the dot, so nearly
// every pose/aim lookup missed silently. Normalize both sides to one key.
const jointKey = name => name.replace(/[\s\[\].:\/]/g, '');

// GLTFLoader rewrites node names at load time ('Camisa • gola' arrives as
// 'Camisa_•_gola', 'Coxa.L' as 'CoxaL'), so mesh-name tests must compare a
// punctuation-free form — comparing the raw Blender names silently never
// matches (this is why the collar test collected nothing).
const nameKey = name => name.replace(/[\s\[\].:\/_•]/g, '');

const X_AXIS = new Vector3(1, 0, 0);
const Z_AXIS = new Vector3(0, 0, 1);

// Procedural finger grips. The old body's finger choreography reaches the
// protagonist only as bone directions (copyDirection/aim), and a direction
// copy carries no roll around the finger, so the fingers landed stiff,
// splayed and clipping through the compass case and the rod. These profiles
// pose every finger joint directly from rest, per tool and per hand:
// curl = flexion of segments 1..3, mult = per-finger weight
// (index, middle, ring, pinky), thumb = flexion of segments 1..2,
// thumbZ = opposition swing of the thumb base.
const GRIP_PROFILES = {
  // Rod, handle hand: full wrap around the cork grip.
  wrap: { curl: [1.02, 1.28, .88], mult: [.94, 1, 1.04, 1.08], thumb: [.62, .50], thumbZ: .34 },
  // Rod, reel hand: fingers pinch the crank knob, pinky looser.
  reel: { curl: [1.12, 1.22, .78], mult: [1.05, 1, .85, .72], thumb: [.66, .52], thumbZ: .38 },
  // Compass / map: flat cradle underneath, thumb resting along the side of
  // the case, never curled over the dial.
  cradle: { curl: [.60, .70, .48], mult: [.90, 1, 1.05, 1.10], thumb: [.16, .12], thumbZ: .42 },
  // Camera: both hands hold the sides of the body.
  hold: { curl: [.82, .95, .62], mult: [.95, 1, 1.03, 1.05], thumb: [.48, .38], thumbZ: .30 },
  // Tiller: loose wrap on the handle.
  tiller: { curl: [.90, 1.05, .70], mult: [.95, 1, 1.03, 1.05], thumb: [.55, .45], thumbZ: .32 },
  // Empty hands: a soft natural curl, never stiff straight fingers.
  relaxed: { curl: [.30, .38, .27], mult: [.92, 1, 1.04, 1.08], thumb: [.30, .24], thumbZ: .16 },
};
const GRIP_FINGERS = [['Indicador', 0], ['Medio', 1], ['Anelar', 2], ['Minimo', 3]];

export async function loadProtagonist(scene, camera, collision) {
  const root = new Group();
  const { scene: model } = await new GLTFLoader().parseAsync(asset.buffer, '');
  root.add(model);
  scene.add(root);
  return new Protagonist(root, model, camera, collision);
}

class Protagonist {
  constructor(root, model, camera, collision) {
    this.root = root;
    this.camera = camera;
    this.view = camera.clone();
    this.collision = collision;
    this.ray = new Ray();
    this.boom = new Vector3();
    this.axis = new Vector3();
    this.up = new Vector3(0, 1, 0);
    for (const name of ['direction', 'origin', 'localDirection', 'boneDirection', 'shoulder', 'elbow', 'wrist', 'reach']) this[name] = new Vector3();
    this.parentInverse = new Matrix4();
    this.targetRotation = new Quaternion();
    this.rotation = new Quaternion();
    this.joints = new Map();
    this.headMeshes = [];
    this.swimMeshes = [];
    root.updateMatrixWorld(true);
    model.traverse(node => {
      if (node.isBone) {
        this.joints.set(jointKey(node.name), {
          node,
          rotation: node.quaternion.clone(),
        });
      }
      if (node.morphTargetDictionary?.Fala !== undefined) this.mouth = node;
      if (node.isMesh) {
        node.frustumCulled = false;
        for (let part = node; part; part = part.parent) {
          const partKey = nameKey(part.name);
          if (partKey === 'Cabeca' || partKey.startsWith('Pescoço') || partKey.startsWith('Camisagola')) {
            this.headMeshes.push(node);
            break;
          }
        }
        // Trunk, hips, legs, boots and everything worn on the torso: hidden
        // in first person while swimming, when the pitched body would fill
        // the bottom of the frame. Arm and hand meshes are kept (the swim
        // strokes need them), as are the head meshes handled above.
        if (nameKey(node.name) === 'Camisacorpo' || nameKey(node.name).startsWith('Calça')) {
          this.swimMeshes.push(node);
        } else {
          for (let part = node.parent; part; part = part.parent) {
            const partKey = nameKey(part.name);
            if (partKey === 'Cabeca' || partKey.startsWith('Braco') || partKey.startsWith('Antebraco') || partKey.startsWith('Mao')) break;
            if (partKey === 'Torax' || partKey === 'Pelve' || partKey === 'PeL' || partKey === 'PeR'
              || partKey.startsWith('Canela') || partKey.startsWith('Coxa')) {
              this.swimMeshes.push(node);
              break;
            }
          }
        }
      }
    });
    this.phase = 0;
    this.swimPhase = 0;
    this.stride = 0;
    this.lowering = 0;
    this.talkUntil = 0;
    this.thirdPerson = false;
    this.fingerState = new Map();
    this.armState = new Map();
    this.qx = new Quaternion();
    this.qz = new Quaternion();
    this.breathPhase = 0;
    this.life = 1;
    this.seatSettle = false;
    this.posture = 'stand';
    root.visible = false;
  }

  controls(commands, movement, player, locked) {
    if (commands.view) this.thirdPerson = !this.thirdPerson;
    if (locked || player.aboard || player.swimming || !player.grounded) {
      this.posture = 'stand';
      return;
    }
    const moving = Math.abs(movement.forward) + Math.abs(movement.strafe) > .08;
    if (commands.jump || (moving && ['sit', 'lie'].includes(this.posture))) this.posture = 'stand';
    for (const pose of ['crouch', 'sit', 'lie']) {
      if (commands[pose]) this.posture = this.posture === pose ? 'stand' : pose;
    }
    movement.crouch = this.posture === 'crouch';
  }

  pose(name, angle, axis = 'x') {
    const joint = this.joints.get(jointKey(name));
    if (!joint) return;
    this.axis.set(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
    this.rotation.setFromAxisAngle(this.axis, angle);
    this.targetRotation.copy(joint.rotation).multiply(this.rotation);
    joint.node.quaternion.slerp(this.targetRotation, this.poseBlend);
  }

  joint(name) {
    return this.joints.get(jointKey(name))?.node;
  }

  aim(name, direction) {
    const bone = this.joint(name);
    if (!bone || direction.lengthSq() < 1e-8) return;
    bone.quaternion.copy(this.joints.get(jointKey(bone.name)).rotation);
    bone.parent.updateWorldMatrix(true, false);
    this.localDirection.copy(direction).transformDirection(this.parentInverse.copy(bone.parent.matrixWorld).invert());
    this.boneDirection.set(0, 1, 0).applyQuaternion(bone.quaternion);
    this.rotation.setFromUnitVectors(this.boneDirection, this.localDirection);
    bone.quaternion.premultiply(this.rotation);
    bone.updateWorldMatrix(false, true);
  }

  copyDirection(source, from, to, target, align) {
    const start = source.bones.get(from);
    const end = source.bones.get(to);
    if (!start || !end) return;
    end.getWorldPosition(this.direction).sub(start.getWorldPosition(this.origin));
    this.direction.applyAxisAngle(this.up, align);
    this.aim(target, this.direction);
  }

  holdTool(source, side) {
    const shoulder = this.joint('Braco' + side);
    const elbow = this.joint('Antebraco' + side);
    const wrist = this.joint('Mao' + side);
    const oldElbow = source.bones.get('Forearm_' + side[1]);
    const oldWrist = source.bones.get('Hand_' + side[1]);
    if (!shoulder || !elbow || !wrist || !oldElbow || !oldWrist) return;
    shoulder.getWorldPosition(this.shoulder);
    oldWrist.getWorldPosition(this.wrist);
    oldElbow.getWorldPosition(this.elbow);
    const a = elbow.position.length(), b = wrist.position.length();
    this.reach.subVectors(this.wrist, this.shoulder);
    const distance = MathUtils.clamp(this.reach.length(), Math.abs(a - b) + .005, a + b - .004);
    this.reach.normalize();
    this.elbow.sub(this.shoulder).addScaledVector(this.reach, -this.elbow.dot(this.reach));
    if (this.elbow.lengthSq() < 1e-6) this.elbow.set(0, -1, 0);
    this.elbow.normalize();
    const offset = (a*a + distance*distance - b*b) / (2*distance);
    this.elbow.multiplyScalar(Math.sqrt(Math.max(0, a*a - offset*offset))).addScaledVector(this.reach, offset);
    this.aim('Braco' + side, this.elbow);
    this.direction.copy(this.reach).multiplyScalar(distance).sub(this.elbow);
    this.aim('Antebraco' + side, this.direction);
    this.copyDirection(source, 'Hand_' + side[1], 'Middle1_' + side[1], 'Mao' + side, 0);
    for (const [from, to, count] of [['Index','Indicador',3], ['Middle','Medio',3], ['Ring','Anelar',3], ['Pinky','Minimo',3], ['Thumb','Polegar',2]]) {
      for (let i = 1; i <= count; i++) {
        if (i < count) this.copyDirection(source, from+i+'_'+side[1], from+(i+1)+'_'+side[1], to+i+side, 0);
        else this.pose(to+i+side, .24);
      }
    }
  }

  // Sets a joint to rest * Rx(x) * Rz(z), with x/z damped in a persistent
  // state map so the pose eases in and fully overrides whatever the mirror
  // or IK pass wrote this frame (those passes reset the bone every frame,
  // so a plain slerp would never converge).
  dampedPose(stateMap, name, x, z, rate, dt) {
    const joint = this.joints.get(jointKey(name));
    if (!joint) return;
    const key = jointKey(name);
    let state = stateMap.get(key);
    if (!state) {
      state = { x: 0, z: 0 };
      stateMap.set(key, state);
    }
    const k = 1 - Math.exp(-rate * dt);
    state.x += (x - state.x) * k;
    state.z += (z - state.z) * k;
    this.qx.setFromAxisAngle(X_AXIS, state.x);
    this.qz.setFromAxisAngle(Z_AXIS, state.z);
    joint.node.quaternion.copy(joint.rotation).multiply(this.qx).multiply(this.qz);
  }

  gripProfile(tool, side) {
    if (this.seatSettle) return GRIP_PROFILES.relaxed;
    switch (tool) {
      case 'rod': return side === '.L' ? GRIP_PROFILES.wrap : GRIP_PROFILES.reel;
      case 'compass': return side === '.R' ? GRIP_PROFILES.cradle : GRIP_PROFILES.relaxed;
      case 'camera': return GRIP_PROFILES.hold;
      case 'map': return GRIP_PROFILES.cradle;
      case 'tiller': return side === '.R' ? GRIP_PROFILES.tiller : GRIP_PROFILES.relaxed;
      default: return GRIP_PROFILES.relaxed;
    }
  }

  applyGrip(source, dt) {
    const tool = source?.tool ?? '';
    for (const side of ['.L', '.R']) {
      const profile = this.gripProfile(tool, side);
      const s = side === '.R' ? 1 : -1;
      for (const [finger, fi] of GRIP_FINGERS) {
        for (let seg = 1; seg <= 3; seg++) {
          this.dampedPose(this.fingerState, finger + seg + side, profile.curl[seg - 1] * profile.mult[fi], 0, 14, dt);
        }
      }
      this.dampedPose(this.fingerState, 'Polegar1' + side, profile.thumb[0], -s * profile.thumbZ, 14, dt);
      this.dampedPose(this.fingerState, 'Polegar2' + side, profile.thumb[1], -s * profile.thumbZ * .45, 14, dt);
    }
  }

  followMotion(source, player, custom, airborne) {
    const swimming = player.swimming && !player.aboard;
    const equipped = ['rod', 'compass', 'camera', 'tiller'].includes(source.tool);
    if (swimming) {
      this.root.rotation.x = .98 + MathUtils.clamp(player.pitch * .55, -.43, .43);
      this.root.position.copy(player.eye);
      this.direction.set(0, 1.54, 0).applyQuaternion(this.root.quaternion);
      this.root.position.sub(this.direction).y -= .14;
    } else if (player.aboard) {
      this.root.position.copy(source.root.position);
      this.root.position.y -= .03;
    }
    this.root.updateMatrixWorld(true);
    const align = this.heading - source.bodyYaw;
    for (const side of ['.L','.R']) {
      const s = '_' + side[1];
      for (const [finger, count] of [['Indicador',3],['Medio',3],['Anelar',3],['Minimo',3],['Polegar',2]]) {
        for(let i=1;i<=count;i++)this.pose(finger+i+side,0);
      }
      if (!custom && !airborne) {
        if (!equipped || swimming) {
          this.copyDirection(source,'UpperArm'+s,'Forearm'+s,'Braco'+side,align);
          this.copyDirection(source,'Forearm'+s,'Hand'+s,'Antebraco'+side,align);
          this.copyDirection(source,'Hand'+s,'Middle1'+s,'Mao'+side,align);
        }
        const lateral = !swimming && !player.aboard && Math.abs(source.strafe)>.12;
        if (lateral) {
          const phase = Math.sin(source.gait * Math.PI * 2) * source.strafe;
          const sign = side === '.L' ? -1 : 1;
          this.pose('Coxa'+side,sign*.12+phase*.27,'z');
          this.pose('Canela'+side,Math.max(0,phase*sign)*.5);
        } else {
          this.copyDirection(source,'Thigh'+s,'Shin'+s,'Coxa'+side,align);
          this.copyDirection(source,'Shin'+s,'Foot'+s,'Canela'+side,align);
          this.copyDirection(source,'Foot'+s,'Toe'+s,'Pe'+side,align);
        }
      }
      if (equipped && !swimming) this.holdTool(source,side);
    }
  }

  update(dt, player, active, now, source) {
    this.poseBlend = 1 - Math.exp(-15 * dt);
    this.root.visible = active;
    // While swimming in first person the pitched trunk and legs swing into
    // the bottom of the frame; hide them and keep only the stroking arms.
    const swimFP = !this.thirdPerson && player.swimming && !player.aboard;
    for (const part of this.swimMeshes) part.visible = !swimFP;
    for (const part of this.headMeshes) part.visible = this.thirdPerson;
    this.root.position.copy(player.feet);
    if (player.swimming) this.root.position.copy(player.eye).y -= .55;
    const viewYaw = player.aboard ? player.rideYaw : player.yaw;
    // The exported figure faces +Z, while gameplay forward is -Z.
    const movingOnLand = player.pace > .25;
    const heading = this.thirdPerson && !movingOnLand && !player.aboard && !player.swimming && !source?.tool
      ? this.heading ?? viewYaw : viewYaw;
    const previous = this.heading ?? heading;
    const turn = Math.atan2(Math.sin(heading - previous), Math.cos(heading - previous));
    this.heading = this.thirdPerson ? previous + turn * (1 - Math.exp(-14 * dt)) : heading;
    this.root.rotation.set(0, this.heading + Math.PI, 0, 'YXZ');
    if (!this.thirdPerson) {
      // Leave room between the eye and the collar when looking straight down.
      const gap = MathUtils.lerp(.08, .24, MathUtils.smoothstep(-player.pitch, .40, 1.42));
      this.root.position.x += Math.sin(viewYaw) * gap;
      this.root.position.z += Math.cos(viewYaw) * gap;
    }
    const running = player.sprinting;
    const moving = player.pace > .15;
    this.phase += dt * (running ? 11 : 7) * Math.min(1, player.pace / 1.2);
    this.stride = MathUtils.damp(this.stride, moving ? (running ? .72 : .40) : 0, 12, dt);
    const sitting = this.posture === 'sit';
    const lying = this.posture === 'lie';
    const crouching = this.posture === 'crouch';
    const dip = sitting ? .42 : lying ? .82 : crouching ? .27 : 0;
    this.lowering = MathUtils.damp(this.lowering, dip, 9, dt);
    this.lieBlend = MathUtils.damp(this.lieBlend ?? 0, Number(lying), 8, dt);
    const wave = Math.sin(this.phase);
    const talk = now < this.talkUntil;
    if (this.mouth) {
      this.mouth.morphTargetInfluences[this.mouth.morphTargetDictionary.Fala] = talk
        ? Math.pow(.5 + .5 * Math.sin(now * 27 + Math.sin(now * 9)), 1.7) : 0;
    }
    const airborne = !player.grounded && !player.aboard && !player.swimming;
    const rising = player.verticalVelocity > 0;
    const stride = airborne || (dip && !crouching) ? 0 : this.stride;
    this.root.position.y -= this.lowering * (1 - this.lieBlend);
    this.root.position.y += .19 * this.lieBlend + Math.abs(wave) * stride * .04;
    // Procedural breathing: a slow chest cycle (~13 breaths/min) with the
    // head lagging a beat behind, blended under every state so the figure
    // never stands frozen. Full at idle, softer while moving or swimming.
    this.breathPhase += dt * (Math.PI * 2 / 4.6);
    const lifeTarget = player.swimming && !player.aboard ? .3 : moving ? .45 : player.aboard ? .85 : 1;
    this.life = MathUtils.damp(this.life, lifeTarget, 4, dt);
    const breath = Math.sin(this.breathPhase) * this.life;
    if (!moving) this.root.position.y += breath * .0025;
    this.root.rotation.x = -Math.PI / 2 * this.lieBlend;
    for (const [side, sign] of [['L', 1], ['R', -1]]) {
      const step = wave * sign * stride;
      const bend = sitting ? 1.47 : crouching ? .62 : 0;
      this.pose('Coxa' + side, step - bend);
      this.pose('Canela' + side, Math.max(0, -step) * 1.2 + (sitting ? 1.48 : crouching ? 1.17 : 0));
      this.pose('Pe' + side, crouching ? -.28 : -step * .25);
      this.pose('Braco' + side, -step * .8 - (sitting ? .28 : 0) - (talk ? .23 : 0) - breath * .022);
      this.pose('Antebraco' + side, .12 + Math.max(0, step) + (running ? .45 : 0) + (talk ? .38 + .22 * Math.sin(now * 7 + sign) : 0));
    }
    this.pose('Torax', (crouching ? -.28 : running ? -.13 : 0) + breath * .02);
    const torax = this.joint('Torax');
    if (torax) torax.scale.setScalar(1 + breath * .016);
    this.pose('Cabeca', (talk ? .06 * Math.sin(now * 9) : 0) + (crouching ? .18 : 0) + .016 * Math.sin(this.breathPhase - .55) * this.life);
    this.pose('Pelve', Math.sin(now * .5) * .012 * this.life, 'z');
    if (airborne) {
      this.root.updateMatrixWorld(true);
      for (const [side, sign] of [['.L', -1], ['.R', 1]]) {
        this.aim('Braco'+side, this.direction.set(sign*.34, -.72, rising ? -.48 : -.18).applyAxisAngle(this.up, this.heading));
        this.aim('Antebraco'+side, this.direction.set(sign*.18, -.25, -.78).applyAxisAngle(this.up, this.heading));
        this.aim('Coxa'+side, this.direction.set(sign*.10, -.88, rising ? -.28 + sign*.13 : -.09).applyAxisAngle(this.up, this.heading));
        this.aim('Canela'+side, this.direction.set(sign*.06, -.89, rising ? .52 : .18).applyAxisAngle(this.up, this.heading));
      }
    }
    if (source && active) this.followMotion(source, player, dip > 0, airborne);
    if (player.swimming && !player.aboard) {
      // The protagonist has no swim clip of his own: give him a procedural
      // flutter kick (opposite phase per leg, driven by swim pace) instead
      // of depending only on the mirrored body for leg motion.
      const effort = Math.min(1, player.pace / 2);
      this.swimPhase += dt * (4.5 + effort * 4);
      const kick = Math.sin(this.swimPhase);
      const amp = .30 + .34 * effort;
      for (const [side, sign] of [['.L', 1], ['.R', -1]]) {
        const s = kick * sign;
        this.pose('Coxa' + side, s * amp);
        this.pose('Canela' + side, Math.max(0, -s) * amp * 1.15 + .12);
        this.pose('Pe' + side, -s * amp * .5);
      }
    }
    // Aboard with empty hands, both arms used to go through the mirrored
    // tiller IK: the free hand inherited the Boat_Sit wrist target with no
    // roll control and hung twisted like a broken arm. Settle both arms
    // into a natural seated rest instead — free hand forward onto the
    // thigh, tiller hand dropped back beside the hip.
    this.seatSettle = Boolean(player.aboard && source && (source.tool === 'tiller' || source.tool === ''));
    if (this.seatSettle) {
      this.dampedPose(this.armState, 'Braco.L', -.34, .10, 10, dt);
      this.dampedPose(this.armState, 'Antebraco.L', .58, 0, 10, dt);
      this.dampedPose(this.armState, 'Mao.L', .14, 0, 10, dt);
      this.dampedPose(this.armState, 'Braco.R', .30, -.10, 10, dt);
      this.dampedPose(this.armState, 'Antebraco.R', .38, 0, 10, dt);
      this.dampedPose(this.armState, 'Mao.R', .10, 0, 10, dt);
    }
    if (active) this.applyGrip(source, dt);
  }

  cameraFor(dt) {
    const view = this.view;
    view.copy(this.camera, false);
    this.camera.getWorldDirection(this.boom);
    this.boom.multiplyScalar(-3.0);
    this.boom.y += .60;
    this.ray.origin.copy(this.camera.position);
    this.ray.origin.y -= this.lowering * .65;
    this.ray.direction.copy(this.boom).normalize();
    let far = this.boom.length();
    let near = 0;
    if (this.collision.blocksView(this.ray, far)) {
      for (let i = 0; i < 8; i++) {
        const mid = (near + far) * .5;
        if (this.collision.blocksView(this.ray, mid)) far = mid;
        else near = mid;
      }
      far = Math.max(0, near - .15);
    }
    this.distance = Math.min(far, MathUtils.damp(this.distance ?? far, far, 12, dt));
    view.position.copy(this.ray.origin).addScaledVector(this.ray.direction, this.distance);
    this.root.visible &&= this.distance > .55;
    view.updateMatrixWorld(true);
    return view;
  }
}
