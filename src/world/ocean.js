import { Frustum, Sphere, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MathUtils, Matrix4, Mesh, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { oceanFragment, oceanVertex } from './ocean-surface.js';
import { createBathymetryMap, createOceanAtlas } from './ocean-atlas.js';
import { bedHeight } from './seabed-field.js';
import { createSky } from './sky.js';
import { coastalLift, createSplashPool, createSpray } from './breakers.js';
import { waveHeight } from './waves.js';
import { Wake } from './wake.js';

const clearWater = new Color('#148ca5');
const deepWater = new Color('#07356b');
const nightWater = new Color('#152334');
const stormWater = new Color('#254f60');

function oceanGrid(radius, limited = false, light = false) {
  // High-resolution world-snapped Cartesian inner surf grid (0.38 m cells -> crisp sculpted breaking waves,
  // zero vertex swimming while walking) + seamless watertight outer rings to the horizon.
  const cell = light ? 0.43 : limited ? 0.36 : 0.31;
  const n = light ? 80 : limited ? 100 : 128;
  const half = (n * cell) * 0.5;
  const stride = n + 1;
  const vertices = [];
  const indices = [];

  for (let iz = 0; iz <= n; iz++) {
    const z = -half + iz * cell;
    for (let ix = 0; ix <= n; ix++) {
      vertices.push(-half + ix * cell, 0, z);
    }
  }
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      indices.push(a, d, c, a, c, b);
    }
  }

  let prevRing = [];
  const perimXY = [];
  for (let ix = 0; ix < n; ix++) prevRing.push(ix);
  for (let iz = 0; iz < n; iz++) prevRing.push(iz * stride + n);
  for (let ix = n; ix > 0; ix--) prevRing.push(n * stride + ix);
  for (let iz = n; iz > 0; iz--) prevRing.push(iz * stride);
  for (const idx of prevRing) {
    perimXY.push([vertices[idx * 3], vertices[idx * 3 + 2]]);
  }

  const outerRings = light ? 13 : limited ? 16 : 20;
  const growth = Math.log(1 + Math.max(1, radius - half) * 0.35);
  const perimLen = prevRing.length;
  for (let r = 1; r <= outerRings; r++) {
    const t = r / outerRings;
    const ringRadius = half + Math.expm1(growth * t) / 0.35;
    // Round corners only as fast as the radius grows, avoiding inverted strips.
    const roundBlend = 1 - half / ringRadius;
    const nextRing = [];
    for (let k = 0; k < perimLen; k++) {
      const [px, pz] = perimXY[k];
      const sx = (px / half) * ringRadius;
      const sz = (pz / half) * ringRadius;
      const len = Math.hypot(px, pz) || 1;
      const cx = (px / len) * ringRadius;
      const cz = (pz / len) * ringRadius;
      const vx = sx + (cx - sx) * roundBlend;
      const vz = sz + (cz - sz) * roundBlend;
      nextRing.push(vertices.length / 3);
      vertices.push(vx, 0, vz);
    }
    for (let k = 0; k < perimLen; k++) {
      const k2 = (k + 1) % perimLen;
      const a = prevRing[k], b = prevRing[k2], c = nextRing[k2], d = nextRing[k];
      indices.push(a, b, c, a, c, d);
    }
    prevRing = nextRing;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  // Aerial mesh shares the vertex buffer and every outer ring. Keep the
  // full perimeter so the coarser grid never opens cracks at the horizon.
  const aerial=new BufferGeometry();
  aerial.setAttribute('position',geometry.attributes.position);
  const coarse=[];
  for(let z=0;z<n;z+=2)for(let x=0;x<n;x+=2){
    const a=z*stride+x,b=a+2,c=b+2*stride,d=a+2*stride;
    if(x && z && x<n-2 && z<n-2){
      coarse.push(a,d,c,a,c,b);
      continue;
    }
    const ring=[a];
    if(!x)ring.push(a+stride);
    ring.push(d);
    if(z===n-2)ring.push(d+1);
    ring.push(c);
    if(x===n-2)ring.push(b+stride);
    ring.push(b);
    if(!z)ring.push(a+1);
    for(let k=0;k<ring.length;k++)coarse.push(a+stride+1,ring[k],ring[(k+1)%ring.length]);
  }
  aerial.setIndex(coarse.concat(indices.slice(n*n*6)));
  return { geometry, aerial, snapStep: cell };
}

export class Ocean {
  constructor(scene, seaLevel, far, weather, coast, limited = false, light = false) {
    this.baseSeaLevel = seaLevel;
    this.seaLevel = seaLevel;
    this.tide = 0;
    this.tideRate = 0;
    this.limited = limited;
    this.light = light;
    this.time = 0;
    this.weather = weather;
    this.wake = new Wake();
    this.wakePosition = new Vector3();
    this.uniforms = {
      ...weather.uniforms,
      ...coast,
      oceanAtlas: { value: createOceanAtlas(limited ? 256 : 512) },
      bathymetry: { value: createBathymetryMap(bedHeight) },
      seaLevel: { value: seaLevel },
      tide: { value: 0 },
      tideFlow: { value: 0 },
      time: { value: 0 },
      diveDepth: { value: 0 },
      opticalDensity: { value: 1 },
      immersed: { value: 0 },
      surfaceVisibility: { value: 0 },
      surfaceCoverage: { value: 0 },
      waterFog: { value: new Color() },
      motor: { value: 0 },
      boatCenter: { value: new Vector2(1e9, 1e9) },
      worldToHull: { value: new Matrix4() },
      practiceLure: { value: new Vector3(0,-10000,0) },
      schoolCenter: { value: new Vector2(1e9, 1e9) },
      wadePose: { value: new Vector4(0, 0, 0, 0) },
      waveOffset: { value: new Vector2(Math.random() * 320, Math.random() * 320) },
      wakeActive: {value:0},
      surfScale: {value:1},
      wakeEvents: { value: this.wake.events },
      boatTrail: { value: this.wake.boatTrail },
      boatTrailMeta: { value: this.wake.boatTrailMeta },
      boatWakeBounds: { value: this.wake.boatBounds },
      boatTravel: { value: 0 },
      uMgRoots: { value: Array.from({ length: 20 }, () => new Vector4(0, -9999, 0, 0)) },
      uMgSurge: { value: 0 },
      uMgFlowDir: { value: new Vector2(-0.42, -0.91) },
      uRiverCutA: { value: new Vector4(0, -9999, 0, -9999) },
      uRiverCutR: { value: 0 },
    };

    this.spray=createSpray(scene,this.uniforms,seaLevel);
    this.splash=createSplashPool(scene,this.uniforms,seaLevel);
    this.wadeStride = 0;
    this.prevTrackTime = 0;
    this.prevFeetY = null;
    this.impacts=(coast.impactSites?.value??[]).sort((a,b)=>Number(b.pier)-Number(a.pier));
    this.impactFrustum=new Frustum();
    this.impactBounds=new Sphere(new Vector3(),4);
    this.viewProjection=new Matrix4();
    this.impactEye=new Vector3(0,1000,0);
    this.nextImpactCheck=0;
    this.nextBoatSpray = 0;
    this.nextSwimSpray = 0;
    this.sky = createSky(far, this.uniforms);
    const grid = oceanGrid(far * 1.3, limited, light);
    this.grid=grid;
    this.snapStep = grid.snapStep;
    this.mesh = new Mesh(grid.geometry, new ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      vertexShader: oceanVertex,
      fragmentShader: oceanFragment,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.sky, this.mesh);
    this.scene = scene;
  }

  surface(x, z) {
    const offset = this.uniforms.waveOffset.value;
    const swell = waveHeight(x + offset.x, z + offset.y, this.time, this.uniforms.seaState.value,this.uniforms.gust.value);
    return this.seaLevel + swell + coastalLift(this.uniforms,x,z,this.time,swell)
      + this.wake.heightAt(x, z, this.time);
  }

  updateTide(dt = 0) {
    const hour = this.weather?.hour ?? 9.7;
    const rain = this.uniforms.rain.value;
    const gust = this.uniforms.gust.value;
    const phase = ((hour - 2.5) / 12) * Math.PI * 2;
    // Calibrated to Bonfim's natural beach elevation (+0.00 to +0.259 m) so high tide & storm surge
    // shift the waterline realistically along the sand without flooding the upper beach or chapel stairs.
    const targetTide = Math.sin(phase) * 0.065 + rain * 0.025;
    const targetFlow = Math.cos(phase);
    this.tide = dt > 0 ? MathUtils.damp(this.tide, targetTide, 2.5, dt) : targetTide;
    this.tideRate = dt > 0 ? MathUtils.damp(this.tideRate, targetFlow, 2.5, dt) : targetFlow;
    this.seaLevel = this.baseSeaLevel + this.tide;
    this.uniforms.seaLevel.value = this.seaLevel;
    this.uniforms.tide.value = this.tide;
    this.uniforms.tideFlow.value = this.tideRate;
  }

  advance(dt) {
    this.time += dt;
    this.uniforms.time.value = this.time;
    this.updateTide(dt);
    this.splash?.update(dt);
    if(this.time<this.nextImpactCheck||this.uniforms.immersed.value>.6)return;
    this.nextImpactCheck=this.time+.04;
    const state=this.uniforms.seaState.value;
    let bursts=0;
    for(const site of this.impacts){
      const {x,z,pier}=site;
      const distance2=(x-this.impactEye.x)**2+(z-this.impactEye.z)**2+(this.seaLevel-this.impactEye.y)**2;
      const projected2=distance2/this.uniforms.surfScale.value**2;
      if(projected2>=32**2||this.time<site.next)continue;
      this.impactBounds.center.set(x,this.seaLevel+1,z);
      if(!this.impactFrustum.intersectsSphere(this.impactBounds))continue;
      const h=this.surface(x,z)-this.seaLevel;
      const rise=(h-(site.last??h))/Math.max(.035,this.time-(site.sample??this.time));
      site.last=h;site.sample=this.time;
      if(rise<.055||h<.025||bursts>=4)continue;
      // A rising sheet on dry sand is not a breaking wave.
      const incoming=this.surface(x+site.dx*.85,z+site.dz*.85)-this.seaLevel;
      if(incoming<.055||incoming<h*.58)continue;
      bursts++;
      const energy=Math.min(1,.13+state*.44+rise*.60+h*.35);
      this.wakePosition.set(x,this.seaLevel+h,z);
      this.splash.emit(this.wakePosition,Math.ceil((pier?34:48)*energy*(1-MathUtils.smoothstep(projected2,12**2,32**2))),1.35+energy*2.9,pier?.13:.19,1.08,1.35+energy*1.9,site);
      site.next=this.time+.68+Math.random()*.45;
    }
  }

  trackBoat(position, yaw, speed, hull) {
    this.uniforms.motor.value = Math.min(1, Math.abs(speed) / 3.4);
    this.uniforms.boatCenter.value.set(position.x, position.z);
    hull.updateWorldMatrix(true, false);
    this.uniforms.worldToHull.value.copy(hull.matrixWorld).invert();
    this.wake.trackBoat(position, yaw, speed, this.time);
    this.uniforms.boatTravel.value = this.wake.boatTravel;
    if (Math.abs(speed) > 1.9 && this.time >= this.nextBoatSpray) {
      this.nextBoatSpray = this.time + 0.085;
      this.wakePosition.set(
        position.x + Math.sin(yaw) * 1.82,
        0,
        position.z + Math.cos(yaw) * 1.82,
      );
      this.wakePosition.y = this.surface(this.wakePosition.x, this.wakePosition.z);
      this.splash?.emit(this.wakePosition, 6, 0.95 + Math.abs(speed) * 0.18, 0.24, 0.72, 0.75);
    }
  }

  trackSwimmer(player) {
    const dt = Math.max(0.008, this.time - this.prevTrackTime);
    this.prevTrackTime = this.time;
    if (player.aboard) {
      this.inWater = false;
      this.prevFeetY = null;
      this.uniforms.wadePose.value.w = 0;
      return;
    }

    const pos = player.swimming ? player.eye : player.feet;
    const surfY = this.surface(pos.x, pos.z);
    const wadeDepth = player.swimming ? 1.2 : surfY - player.feet.y;
    const inWater = player.swimming || wadeDepth > 0.03;
    const fallSpeed = this.prevFeetY !== null
      ? Math.max(Math.abs(player.verticalVelocity), (this.prevFeetY - player.feet.y) / dt)
      : Math.abs(player.verticalVelocity);
    this.prevFeetY = player.feet.y;

    if (!inWater) {
      this.inWater = false;
      this.wadeStride = 0;
      this.uniforms.wadePose.value.w = 0;
      return;
    }

    if (!this.inWater) {
      this.inWater = true;
      const impact = Math.min(1.65, Math.max(0.45, fallSpeed * 0.24));
      this.wakePosition.set(pos.x, surfY, pos.z);
      this.wake.emit('entry', this.wakePosition, this.time, Math.min(1.5, 0.65 + impact * 0.75), 0.30);
      this.splash?.emit(this.wakePosition, Math.round(18 + impact * 24), 1.45 + impact * 1.85, 0.38 + impact * 0.25, 1.15, 0.95);
    }

    const pace = player.pace ?? 0;
    if (!player.swimming) {
      const subBlend = Math.min(1, wadeDepth / 0.24);
      const act = Math.min(1.2, (0.18 + pace * 0.30) * subBlend);
      this.uniforms.wadePose.value.set(player.feet.x, player.feet.z, this.wadeStride * 2.4, act);
      this.wadeStride += pace * dt;
      if (pace > 0.25 && this.wadeStride >= 0.42) {
        this.wadeStride = 0;
        this.wakePosition.set(player.feet.x, surfY, player.feet.z);
        this.wake.emit('swimmer', this.wakePosition, this.time, Math.min(0.48, (0.14 + pace * 0.09) * subBlend), 0.16);
        this.splash?.emit(this.wakePosition, 8, 0.85 + pace * 0.22, 0.26, 0.85, 0.68);
      }
      return;
    }

    this.uniforms.wadePose.value.w = 0;
    const { x, y, z } = player.eye;
    const surfaceContact = Math.max(0, 1 - Math.abs(y - surfY) / 0.55);
    this.wakePosition.copy(player.eye).addScaledVector(player.velocity, -0.24);
    this.wakePosition.y = surfY;
    this.wake.emit('swimmer', this.wakePosition, this.time, Math.min(0.32, pace * 0.15) * surfaceContact, 0.34);
    if (pace > 0.5 && surfaceContact > 0.25 && this.time >= this.nextSwimSpray) {
      this.nextSwimSpray = this.time + 0.22;
      this.splash?.emit(this.wakePosition, 5, 0.78 + pace * 0.18, 0.28, 0.7, 0.62);
    }
  }

  trackSchool(center) {
    this.uniforms.schoolCenter.value.set(center.x, center.z);
  }

  follow(camera) {
    this.impactEye.copy(camera.position);
    camera.updateWorldMatrix(true,false);
    this.impactFrustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    this.uniforms.wakeActive.value=Number(this.time<=this.wake.activeUntil);
    // Relative projected size for a 64 degree vertical field of view.
    this.uniforms.surfScale.value=MathUtils.clamp((camera.projectionMatrix?.elements[5]??1.6)/1.6,.5,2);
    const { x, y, z } = camera.position;
    const altitude=(y-this.seaLevel)/this.uniforms.surfScale.value;
    // Swap only after the projected surf displacement has fully faded.
    if(altitude>72)this.mesh.geometry=this.grid.aerial;
    else if(altitude<60)this.mesh.geometry=this.grid.geometry;
    const snap = this.snapStep;
    this.mesh.position.set(Math.round(x / snap) * snap, this.seaLevel, Math.round(z / snap) * snap);
    this.sky.position.copy(camera.position);
    const depth = this.surface(x, z) - y;
    const immersion = Math.min(1, Math.max(0, (depth + 0.020) / 0.13));
    this.uniforms.immersed.value = immersion;
    // Opaque scenery and fish are already drawn. Above water, keep the
    // nearest face of the rolling crest in front of its back slope.
    this.mesh.material.depthWrite=immersion===0;
    if(this.spray)this.spray.visible=immersion<.8 && x*x+z*z<10000;
    this.uniforms.diveDepth.value = Math.max(0,this.seaLevel-y);
    const rain = this.uniforms.rain.value;
    const daylight = this.uniforms.daylight.value;
    const waterFog = this.uniforms.waterFog.value.copy(clearWater).lerp(deepWater, 1-Math.exp(-Math.max(0,depth)*.14))
      .lerp(stormWater, rain * 0.75).lerp(nightWater, (1 - daylight) * 0.86);
    this.scene.fog.color.copy(this.weather.horizon).lerp(waterFog, immersion);
    this.scene.fog.density = 0.0018 + rain * 0.0014 + this.uniforms.mist.value * 0.0024 + (0.037 + rain * 0.023 + Math.min(0.034, Math.max(0, depth) * 0.003)) * immersion;
  }
}

