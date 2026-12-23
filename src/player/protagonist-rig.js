import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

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
// Flexion in radians, proximal to distal. The opposed thumb has two joints.
const corkPose = [
  [.372, .72, 1.064], [.148, .932, 1.09], [.148, .888, .958],
  [.152, .796, .922], [1.194, 1.386],
];
const crankPose = [
  [.584, 1.274, 1.382], [.316, 1.182, 1.408], [.90, 1.1, 1.2],
  [.93, 1.14, 1.2], [.676, .754],
];
const castPose = [
  [.42, .93, 1.05], [.29, .91, 1.12], [.61, .86, .98],
  [.69, .94, 1.08], [.51, .63],
];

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
      if (thumb) toward.multiplyScalar(.45).addScaledVector(across, .9);
      return Array.from({length: thumb ? 2 : 3}, (_, j) => curlJoint(bone(name + (j + 1)), toward));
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

  curl(tool, gesture = 0, offCrank = 0) {
    let grip = .19, thumb = .17;
    const right = this.side === 'R';
    switch (tool) {
      case 'run': grip = .45; thumb = .29; break;
      case 'compass': grip = .34; thumb = .12; break;
      case 'gps': grip = .90; thumb = .36 + gesture * .30; break;
      case 'map': grip = .35; thumb = .48; break;
      case 'camera': grip = .92; thumb = .52; break;
      case 'tiller': grip = .96; thumb = .76; break;
      case 'swim': grip = .04; thumb = .15; break;
    }
    for (let i = 0; i < this.digits.length; i++) {
      let amount = grip * (.90 + i * .055);
      if (tool === 'camera' && right && i === 0) amount *= .47;
      const joints = this.digits[i];
      for (let j = 0; j < joints.length; j++) {
        const {bone, rest, hinge} = joints[j];
        const bend = j === 0 ? .78 : j === 1 ? 1.12 : .68;
        let angle = i === 4 ? thumb * (j ? .73 : 1) : amount * bend;
        if (tool === 'rod') {
          angle = right ? MathUtils.lerp(crankPose[i][j], castPose[i][j], offCrank)
            : corkPose[i][j];
        }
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

    let reader, offCrank = 0;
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
      // Keep the grip fixed in rod space. The knob spins freely on its axle.
      const rod = source.gear.rod.matrixWorld;
      if (this.side === 'L') {
        along.set(1,.08,0).transformDirection(rod);
        dorsal.set(0,0,-1).transformDirection(rod);
        target.set(-.07175,.142,-.041075).applyMatrix4(rod);
      } else {
        along.set(-.54,.57,.62).transformDirection(rod);
        dorsal.set(.78,.06,.62).transformDirection(rod);
        source.gear.crankKnob.getWorldPosition(target);
        // Clear the handle before opening the fingers, then close before contact.
        const lift = source.gear.crankRelease ?? 0;
        offCrank = MathUtils.smoothstep(lift, .24, 1);
        line.set(.097 + .048*lift, -.0303125 - .028*lift, -.029 + .009*lift);
        target.add(line.applyMatrix4(rod).sub(origin.setFromMatrixPosition(rod)));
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
    if (tool === 'rod' && this.side === 'L' && source.equip >= 1) {
      // Pivot the wrist around the cork, keeping the grip fixed as the rod tilts.
      const grip = index.set(0,.125,.004).applyMatrix4(source.gear.rod.matrixWorld);
      for (let pass = 0; pass < 4; pass++) {
        solve(this.arm, target, pole, upperDorsal, dorsal);
        const flex = along.angleTo(lower);
        if (flex <= .49) break;
        pivot.setFromUnitVectors(along, lower.normalize());
        correction.identity().slerp(pivot, 1 - .48 / flex);
        target.sub(grip).applyQuaternion(correction).add(grip);
        along.applyQuaternion(correction);
        dorsal.applyQuaternion(correction);
      }
    }
    this.armTo(target, pole, along, dorsal, upperDorsal);
    this.curl(tool, gesture, offCrank);
  }
}

