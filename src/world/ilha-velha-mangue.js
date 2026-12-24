import {
  BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter,
  Matrix4, Mesh, MeshLambertMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping,
  SRGBColorSpace, TextureLoader, TubeGeometry, Vector3
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { riverRows } from './ilha-velha-aguas.js';
import { randomAt } from './seabed-field.js';

import barkUrl from '../../modelos/Ambientes/ilha-velha/mata/casca-musgo.jpg';
import canopyUrl from '../../modelos/Ambientes/ilha-velha/mata/dossel-manaca.png';
import shrubUrl from '../../modelos/Ambientes/ilha-velha/mata/arbusto-mata.png';
import palmUrl from '../../modelos/Ambientes/ilha-velha/mata/palmeira-jucara.png';
import { getSharedTexture } from './shared-textures.js';

const { sin, cos, max, min, PI } = Math;

function loadTex(url, repeat = false) {
  return getSharedTexture(url, { srgb: true, repeat, anisotropy: 4 });
}

function prep(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv'].includes(attr)) g.deleteAttribute(attr);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

/**
 * Builds the coastal red-mangrove (Rhizophora mangle) ecosystem framing the
 * Ilha Velha beach inlet / river mouth (u = 86..134, refs #3, #4, #5).
 * Leaves the central navigable river channel open for swimming and boats.
 */
export function buildMangrove(forest, maps, tideUniform = null) {
  const root = new Group();
  root.name = 'Ilha Velha · Mangue da Foz';
  const { origin: O, forward: F, sea, survey } = forest;

  const barkTex = loadTex(barkUrl, true);
  const canopyTex = loadTex(canopyUrl, false);
  const shrubTex = loadTex(shrubUrl, false);
  const palmTex = loadTex(palmUrl, false);

  const barkClock = { value: 0 };
  const swayClock = { value: 0 };

  const rootParts = [];
  const canopySites = [];
  const pneumatoSites = [];
  const transitionPalmSites = [];
  const waterRoots = []; // ALL submerged mangrove root clusters; tick() dynamically picks the 36 closest!

  // Sample river mouth corridor from u=132 (inner estuary) down to u=82 (beach portal)
  const mouthRows = riverRows.filter(([u]) => u >= 82 && u <= 133);
  const toWorld = (u, v) => [
    O.x + (v - 46) * F.x - (u - 429) * F.z,
    O.z + (v - 46) * F.z + (u - 429) * F.x,
  ];
  const worldNormal = (nx, nz) => [
    nz * F.x - nx * F.z,
    nz * F.z + nx * F.x,
  ];

  // Tapered organic tube builder (flared base/origin -> slender tip entering seabed/mud; zero constant-radius pipe look!)
  const pushTube = (pts, segs, radius, radial, rEnd = radius * 0.56) => {
    const curve = new CatmullRomCurve3(pts);
    const frames = curve.computeFrenetFrames(segs, false);
    const pos = [], norm = [], uv = [], idx = [];
    const ring = radial + 1;
    const tmp = new Vector3();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const c = curve.getPointAt(t);
      const r = radius + (rEnd - radius) * t;
      const N = frames.normals[i], B = frames.binormals[i];
      for (let j = 0; j <= radial; j++) {
        const a = (j / radial) * PI * 2;
        const ca = cos(a), sa = sin(a);
        tmp.set(ca * N.x + sa * B.x, ca * N.y + sa * B.y, ca * N.z + sa * B.z).normalize();
        pos.push(c.x + r * tmp.x, c.y + r * tmp.y, c.z + r * tmp.z);
        norm.push(tmp.x, tmp.y, tmp.z);
        uv.push(j / radial, t * 2.0);
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * ring + j;
        const b = a + ring;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    rootParts.push(prep(geo));
    geo.dispose();
  };

  // Build individual red mangrove trees along both river mouth banks
  let treeId = 0;
  for (let i = 0; i < mouthRows.length; i += 8) {
    const [u, v, nx, nz, _waterH, halfR] = mouthRows[i];
    const [cx, cz] = toWorld(u, v);
    const [dx, dz] = worldNormal(nx, nz);
    const outer = u < 104;

    for (const side of [-1, 1]) {
      const tiers = outer ? [0.95, 1.55] : [0.98, 1.72];
      for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
        const seed = treeId * 17 + side * 3 + tIdx * 11;
        if (outer && tIdx === 1 && randomAt(i, seed, 701) < 0.25) continue;

        const lat = side * halfR * (tiers[tIdx] + (randomAt(i, seed, 703) - 0.5) * 0.22);
        const tx = cx + dx * lat + (randomAt(i, seed, 704) - 0.5) * 1.4;
        const tz = cz + dz * lat + (randomAt(i, seed, 705) - 0.5) * 1.4;
        const groundY = survey(tx, tz);
        if (groundY === null || groundY < -2.45 || groundY > 2.45) continue;

        const baseY = sea + max(groundY, -0.10);
        const trunkFoot = sea + min(groundY - 1.25, -2.25); // Firmly anchored DEEP into the seabed!
        const heightVar = randomAt(i, seed, 706);
        const treeH = (outer ? 2.8 : 4.3) + heightVar * heightVar * (outer ? 2.9 : 3.2);
        const leanMag = (tIdx === 0 ? 1.25 : 0.6) * (outer ? 1.2 : 0.9);
        const leanX = -dx * side * leanMag + (randomAt(i, seed, 707) - 0.5) * 1.1;
        const leanZ = -dz * side * leanMag + (randomAt(i, seed, 708) - 0.5) * 1.1;
        const trunkR = (outer ? 0.19 : 0.22) + randomAt(i, seed, 709) * 0.06;

        pushTube([
          new Vector3(tx, trunkFoot, tz),
          new Vector3(tx + leanX * 0.18, baseY + treeH * 0.18, tz + leanZ * 0.18),
          new Vector3(tx + leanX * 0.52, baseY + treeH * 0.54, tz + leanZ * 0.52),
          new Vector3(tx + leanX, baseY + treeH, tz + leanZ),
        ], 4, trunkR, 5);

        if (groundY < 0.18) {
          waterRoots.push([tx, tz, 1.35 + trunkR * 2.2]);
        }

        const boughCount = 2;
        for (let b = 0; b < boughCount; b++) {
          const ba = (b / boughCount) * PI * 2 + randomAt(i, seed + b, 710) * 1.6;
          const bLen = 1.6 + randomAt(i, seed + b, 711) * 1.3;
          const bx0 = tx + leanX * 0.68, by0 = baseY + treeH * 0.68, bz0 = tz + leanZ * 0.68;
          const bx1 = bx0 + cos(ba) * bLen, by1 = by0 + 1.0 + randomAt(i, seed + b, 712) * 0.75, bz1 = bz0 + sin(ba) * bLen;
          pushTube([
            new Vector3(bx0, by0, bz0),
            new Vector3((bx0 + bx1) * 0.5, (by0 + by1) * 0.5 + 0.18, (bz0 + bz1) * 0.5),
            new Vector3(bx1, by1, bz1),
          ], 3, 0.082 + randomAt(i, seed + b, 715) * 0.024, 4);
          canopySites.push([bx1, by1 + 0.15, bz1, 1.6 + randomAt(i, seed + b, 713) * 0.85, seed + b]);
        }
        canopySites.push([tx + leanX, baseY + treeH + 0.25, tz + leanZ, 1.9 + randomAt(i, seed, 714) * 1.0, seed]);

        // Heavy, varied-thickness Red Mangrove arched prop roots plunging solidly into the seabed!
        const archCount = tIdx === 0 ? 7 : 5;
        for (let a = 0; a < archCount; a++) {
          const ang = (a / archCount) * PI * 2 + randomAt(i, seed + a, 720) * 0.62;
          const isPrimary = a % 2 === 0;
          const reach = (isPrimary ? 1.45 : 1.05) + randomAt(i, seed + a, 721) * (tIdx === 0 ? 1.45 : 1.15);
          const rxEnd = tx + cos(ang) * reach;
          const rzEnd = tz + sin(ang) * reach;
          const centerDist = Math.abs((rxEnd - cx) * dx + (rzEnd - cz) * dz);
          if (tIdx === 0 && centerDist < halfR * 0.58) continue;

          // Strong height variety so roots layer organically like a real estuary tangle!
          const startH = (isPrimary ? 1.05 : 0.58) + randomAt(i, seed + a, 722) * (isPrimary ? 1.25 : 0.95);
          const endBed = sea + min(survey(rxEnd, rzEnd) - 0.55, -0.85);
          const mid1X = tx + cos(ang) * reach * 0.42, mid1Z = tz + sin(ang) * reach * 0.42;
          const mid2X = tx + cos(ang) * reach * 0.78, mid2Z = tz + sin(ang) * reach * 0.78;
          const rThick = (isPrimary ? 0.095 : 0.062) + randomAt(i, seed + a, 723) * (isPrimary ? 0.048 : 0.028);
          pushTube([
            new Vector3(tx + leanX * 0.14, baseY + startH, tz + leanZ * 0.14),
            new Vector3(mid1X, max(baseY + startH * 0.88, sea + 0.55), mid1Z),
            new Vector3(mid2X, max(baseY + startH * 0.36, sea + 0.22), mid2Z),
            new Vector3(rxEnd, max(endBed, sea - 3.6), rzEnd),
          ], 4, rThick, 4);

          // Secondary branching aerial prop root curving down smoothly from mid-arch
          if (isPrimary) {
            const fx = mid2X + (randomAt(i, seed + a, 724) - 0.5) * 0.75;
            const fz = mid2Z + (randomAt(i, seed + a, 725) - 0.5) * 0.75;
            const fBed = sea + min(survey(fx, fz) - 0.45, -0.75);
            pushTube([
              new Vector3(mid1X, max(baseY + startH * 0.82, sea + 0.52), mid1Z),
              new Vector3((mid1X + fx) * 0.5, max(sea + 0.30, (baseY + startH * 0.45) * 0.5), (mid1Z + fz) * 0.5),
              new Vector3(fx, max(fBed, sea - 3.4), fz),
            ], 3, 0.048 + randomAt(i, seed + a, 726) * 0.022, 3);
          }
        }

        const pCount = groundY > -0.35 && groundY < 1.55 ? 9 : 3;
        for (let p = 0; p < pCount; p++) {
          const pa = randomAt(i, seed + p, 740) * PI * 2;
          const pr = 0.5 + randomAt(i, seed + p, 741) * 2.5;
          const px = tx + cos(pa) * pr;
          const pz = tz + sin(pa) * pr;
          const pg = survey(px, pz);
          if (pg < -0.4 || pg > 1.6) continue;
          const ph = 0.22 + randomAt(i, seed + p, 742) * 0.30;
          pneumatoSites.push([px, sea + pg + ph * 0.32, pz, ph]);
        }

        treeId++;
      }
    }
  }

  // Full coastal mangrove bay: mudflat forest + red mangroves wading FAR OUT into the open shallow sea/estuary!
  const puddleSites = [];
  const crabData = [];
  for (let u = 36; u <= 164; u += 7) {
    for (let v = 136; v <= 226; v += 7) {
      const seed = treeId * 19 + u * 7 + v * 3;
      const ju = (randomAt(u, v, 801) - 0.5) * 4.5, jv = (randomAt(u, v, 802) - 0.5) * 4.5;
      const su = u + ju, sv = v + jv;
      if (su > 70 && su < 118 && sv > 170 && sv < 185 && Math.abs(sv - 178) < 4.5) continue;
      // Keep Ramp A, north bridgehead and river bridge entry unobstructed!
      if (su > 150 && su < 169 && sv > 189 && sv < 202) continue;
      // Keep the rocky river channel open (u >= 114) so mangrove trunks sit on muddy banks, never mid-river!
      if (su >= 114) {
        const nearRow = riverRows.reduce((b, r) => Math.abs(r[0] - su) < Math.abs(b[0] - su) ? r : b, riverRows[0]);
        if (Math.hypot(su - nearRow[0], sv - nearRow[1]) < nearRow[5] * 1.02) continue;
      }
      const [tx, tz] = toWorld(su, sv);
      const gy = survey(tx, tz);
      if (gy === null || gy < -3.15 || gy > 3.15) continue;
      if (gy < -1.1) {
        const isletNoise = sin(su * 0.21 + sv * 0.14) * cos(sv * 0.19 - su * 0.11);
        if (isletNoise < -0.18 && randomAt(u, v, 829) < 0.65) continue;
      }
      if (gy >= 0.0 && randomAt(u, v, 803) < 0.16) {
        puddleSites.push([tx, sea + gy + 0.05, tz, 1.5 + randomAt(u, v, 804) * 1.6, seed]);
        continue;
      }
      if (gy > 0.02 && gy < 1.65 && crabData.length < 20 && randomAt(u, v, 841) < 0.35) {
        crabData.push({ x: tx, y: sea + gy + 0.04, z: tz, phase: randomAt(u, v, 842) * 6.28, ang: randomAt(u, v, 843) * 6.28, amp: 0.45 + randomAt(u, v, 844) * 0.55 });
      }
      const inWater = gy < 0.10;
      const baseY = sea + max(gy, 0.0);
      const treeH = (inWater ? 3.2 : 4.5) + randomAt(u, v, 805) * (inWater ? 2.6 : 2.9);
      const leanX = (randomAt(u, v, 806) - 0.5) * 1.15;
      const leanZ = (randomAt(u, v, 807) - 0.5) * 1.15;
      // ALWAYS sink main trunk solidly into the ocean/bank floor (NEVER cut off floating on carved edges!)
      const rootFloor = sea + min(gy - 1.25, -1.6);
      const trunkR = (inWater ? 0.18 : 0.16) + randomAt(u, v, 808) * 0.08;
      pushTube([
        new Vector3(tx, max(rootFloor, sea - 4.2), tz),
        new Vector3(tx + leanX * 0.15, baseY + treeH * 0.18, tz + leanZ * 0.15),
        new Vector3(tx + leanX * 0.50, baseY + treeH * 0.52, tz + leanZ * 0.50),
        new Vector3(tx + leanX, baseY + treeH, tz + leanZ),
      ], 4, trunkR, 5);

      if (inWater) {
        waterRoots.push([tx, tz, 1.45 + (gy < -1.2 ? 0.55 : 0.25)]);
        // Thick, curved, varied-height Rhizophora stilt-root basket plunging deep into the seabed!
        const aCount = gy < -1.4 ? 8 : 7;
        for (let a = 0; a < aCount; a++) {
          const ang = (a / aCount) * PI * 2 + randomAt(u, v + a, 820) * 0.62;
          const isPrimary = a % 2 === 0;
          const reach = (gy < -1.4 ? 1.65 : 1.25) + randomAt(u, v + a, 821) * (isPrimary ? 1.35 : 0.95);
          const rx = tx + cos(ang) * reach, rz = tz + sin(ang) * reach;
          const topY = baseY + (isPrimary ? 1.15 : 0.62) + randomAt(u, v + a, 822) * (isPrimary ? 1.15 : 0.72);
          const endY = sea + min(survey(rx, rz) - 0.65, -1.15);
          const m1x = tx + cos(ang) * reach * 0.44, m1z = tz + sin(ang) * reach * 0.44;
          const m2x = tx + cos(ang) * reach * 0.78, m2z = tz + sin(ang) * reach * 0.78;
          const rThick = (isPrimary ? 0.095 : 0.058) + randomAt(u, v + a, 824) * (isPrimary ? 0.048 : 0.028);
          pushTube([
            new Vector3(tx + leanX * 0.14, topY, tz + leanZ * 0.14),
            new Vector3(m1x, max(topY * 0.88 + sea * 0.12, sea + 0.62), m1z),
            new Vector3(m2x, sea + 0.24 + randomAt(u, v + a, 823) * 0.28, m2z),
            new Vector3(rx, max(endY, sea - 4.0), rz),
          ], 4, rThick, 4);
          if (isPrimary && gy < -0.6) {
            const fx = m2x + (randomAt(u, v + a, 825) - 0.5) * 0.65;
            const fz = m2z + (randomAt(u, v + a, 826) - 0.5) * 0.65;
            const fBed = sea + min(survey(fx, fz) - 0.55, -1.05);
            pushTube([
              new Vector3(m1x, max(topY * 0.75 + sea * 0.25, sea + 0.52), m1z),
              new Vector3((m1x + fx) * 0.5, sea + 0.22, (m1z + fz) * 0.5),
              new Vector3(fx, max(fBed, sea - 3.8), fz),
            ], 3, 0.046 + randomAt(u, v + a, 827) * 0.022, 3);
          }
        }
      } else {
        for (let a = 0; a < 4; a++) {
          const ang = (a / 4) * PI * 2 + randomAt(u, v + a, 809) * 0.8;
          const rLen = 0.95 + randomAt(u, v + a, 810) * 1.05;
          const ex = tx + cos(ang) * rLen, ez = tz + sin(ang) * rLen;
          const mx = tx + cos(ang + 0.22) * rLen * 0.52, mz = tz + sin(ang + 0.22) * rLen * 0.52;
          pushTube([
            new Vector3(tx, baseY + 0.62, tz),
            new Vector3(mx, sea + survey(mx, mz) + 0.08, mz),
            new Vector3(ex, sea + survey(ex, ez) - 0.14, ez),
          ], 3, 0.078 + randomAt(u, v + a, 815) * 0.028, 4);
        }
        for (let p = 0; p < 5; p++) {
          const pa = randomAt(u, v + p, 812) * PI * 2, pr = 0.4 + randomAt(u, v + p, 813) * 2.1;
          const px = tx + cos(pa) * pr, pz = tz + sin(pa) * pr;
          const pg = survey(px, pz);
          if (pg < -0.1 || pg > 2.4) continue;
          const ph = 0.20 + randomAt(u, v + p, 814) * 0.28;
          pneumatoSites.push([px, sea + pg + ph * 0.24, pz, ph]);
        }
        // Gracefully punctuate the sand -> mudflat -> Atlantic Forest transition with native juçara palms!
        if (gy > 0.75 && gy < 2.65 && transitionPalmSites.length < 18 && randomAt(u, v, 861) < 0.34) {
          transitionPalmSites.push([tx + (randomAt(u, v, 862) - 0.5) * 2.5, sea + gy - 0.22, tz + (randomAt(u, v, 863) - 0.5) * 2.5, 0.92 + randomAt(u, v, 864) * 0.48]);
        }
      }
      canopySites.push([tx + leanX, baseY + treeH + 0.14, tz + leanZ, 2.05 + randomAt(u, v, 811) * 1.15, seed]);
      treeId++;
    }
  }
  root.waterRoots = waterRoots;

  // 1. Merged Red Mangrove trunks, boughs, and arched prop roots (single draw call!)
  if (rootParts.length) {
    const mergedRoots = mergeGeometries(rootParts);
    for (const g of rootParts) g.dispose();
    const barkMat = new MeshStandardMaterial({
      color: 0xffffff,
      map: barkTex,
      roughness: 0.86,
      metalness: 0.02,
    });
    barkMat.customProgramCacheKey = () => 'mangrove-bark-tide-v2';
    barkMat.onBeforeCompile = shader => {
      shader.uniforms.seaRef = { value: sea };
      shader.uniforms.tideRef = tideUniform ?? { value: 0 };
      shader.uniforms.clock = barkClock;
      shader.vertexShader = 'varying float mWorldY; varying vec3 mWorldPos;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec4 mw = modelMatrix * vec4(transformed, 1.0);
        mWorldY = mw.y;
        mWorldPos = mw.xyz;
      `);
      shader.fragmentShader = 'uniform float seaRef; uniform float tideRef; uniform float clock; varying float mWorldY; varying vec3 mWorldPos;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', `
        #include <color_fragment>
        // Dynamic tide-line collar following ocean.tide (dark wet silt -> olive algae -> pale crusty barnacles/cracas!)
        float h = mWorldY - (seaRef + tideRef);
        float wet = 1.0 - smoothstep(-0.18, 0.46, h);
        float algae = smoothstep(-0.12, 0.16, h) * (1.0 - smoothstep(0.24, 0.62, h));
        float barnacleBand = smoothstep(0.08, 0.28, h) * (1.0 - smoothstep(0.42, 0.72, h));
        float speck = sin(mWorldPos.x * 16.0 + mWorldPos.z * 13.0) * cos(mWorldY * 26.0 + mWorldPos.x * 7.0);
        float speck2 = sin(mWorldPos.z * 28.0 - mWorldPos.x * 21.0 + mWorldY * 14.0);
        vec3 base = diffuseColor.rgb * vec3(0.76, 0.54, 0.40);
        base = mix(base, vec3(0.14, 0.20, 0.10), algae * 0.58);
        base = mix(base, vec3(0.68, 0.65, 0.56), smoothstep(0.32, 0.85, speck * 0.65 + speck2 * 0.45) * barnacleBand * 0.62);
        diffuseColor.rgb = mix(base, base * vec3(0.54, 0.56, 0.50), wet * 0.72);
      `)
        .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        float rWet = 1.0 - smoothstep(-0.16, 0.48, mWorldY - (seaRef + tideRef));
        roughnessFactor = mix(roughnessFactor, 0.16, rWet * 0.88);
      `);
    };
    const rootMesh = new Mesh(mergedRoots, barkMat);
    // Disabled castShadow on merged prop-root tubes to eliminate periodic shadow-pass freezes inside the mangrove!
    rootMesh.castShadow = false;
    rootMesh.receiveShadow = true;
    rootMesh.name = 'Ilha Velha · Raízes do Mangue';
    root.add(rootMesh);
  }

  // 2. Layered lush swaying Mangrove canopies with curved shells, spherical normals & warm solar translucency!
  if (canopySites.length) {
    const cards = [];
    const domeDefs = [
      { w: 2.9, h: 2.5, tilt: -0.22, yaw: 0.0, y: 0.12 },
      { w: 2.9, h: 2.5, tilt: -0.24, yaw: PI * 0.66, y: 0.10 },
      { w: 2.9, h: 2.5, tilt: -0.22, yaw: PI * 1.33, y: 0.12 },
      { w: 3.1, h: 2.8, tilt: -0.82, yaw: PI * 0.32, y: 0.48 }, // arched top canopy cap!
    ];
    for (let c = 0; c < domeDefs.length; c++) {
      const def = domeDefs[c];
      const p = new PlaneGeometry(def.w, def.h, 2, 2);
      const pp = p.attributes.position;
      for (let vi = 0; vi < pp.count; vi++) {
        const lx = pp.getX(vi) / (def.w * 0.5);
        const ly = pp.getY(vi) / (def.h * 0.5);
        pp.setZ(vi, 0.46 * (1 - Math.min(1, lx * lx * 0.5 + ly * ly * 0.5)));
      }
      p.rotateX(def.tilt);
      p.rotateY(def.yaw);
      p.translate(0, def.y, 0);
      p.computeVertexNormals();
      cards.push(prep(p));
      p.dispose();
    }
    const crownGeo = mergeGeometries(cards);
    for (const g of cards) g.dispose();
    // Apply spherical canopy normals pointing outward from crown center for lush 3D mangrove volume
    const cn = crownGeo.attributes.normal, cp = crownGeo.attributes.position;
    for (let vi = 0; vi < cp.count; vi++) {
      const sx = cp.getX(vi), sy = cp.getY(vi) + 0.65, sz = cp.getZ(vi);
      const len = Math.hypot(sx, sy, sz) || 1;
      cn.setXYZ(vi, sx / len, sy / len, sz / len);
    }
    cn.needsUpdate = true;

    const crownMat = new MeshLambertMaterial({
      color: 0xffffff,
      map: canopyTex,
      alphaTest: 0.42,
      side: DoubleSide,
    });
    crownMat.customProgramCacheKey = () => 'mangrove-canopy-sway-3d';
    crownMat.onBeforeCompile = shader => {
      shader.uniforms.swayTime = swayClock;
      shader.vertexShader = 'uniform float swayTime; varying vec3 vMgWorld; varying vec3 vMgNorm;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec4 cw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float gust = sin(swayTime * 1.15 + cw.x * 0.22 + cw.z * 0.19) * 0.15;
        transformed.x += gust * max(0.0, position.y + 1.0) * 0.46;
        transformed.z += gust * 0.6 * max(0.0, position.y + 1.0) * 0.46;
        vMgWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vMgNorm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
      `);
      shader.fragmentShader = 'varying vec3 vMgWorld; varying vec3 vMgNorm;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', `
        #include <color_fragment>
        diffuseColor.rgb *= mix(0.74, 1.14, clamp(vMgNorm.y * 0.5 + 0.5, 0.0, 1.0));
      `)
        .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        vec3 mgV = normalize(cameraPosition - vMgWorld);
        float mgBack = pow(max(0.0, dot(-mgV, normalize(vec3(0.48, 0.72, -0.45)))), 3.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.55, 0.78, 0.16) * (mgBack * 0.42);
      `);
    };
    const crowns = new InstancedMesh(crownGeo, crownMat, canopySites.length);
    const obj = new Object3D(), col = new Color();
    canopySites.forEach(([x, y, z, s, seed], i) => {
      obj.position.set(x, y, z);
      obj.rotation.set((randomAt(i, seed, 760) - 0.5) * 0.22, randomAt(i, seed, 761) * PI * 2, (randomAt(i, seed, 762) - 0.5) * 0.22);
      obj.scale.set(s * 1.08, s * 0.88, s * 1.08);
      obj.updateMatrix();
      crowns.setMatrixAt(i, obj.matrix);
      col.setHex(i % 3 === 0 ? 0x9ed44c : i % 2 ? 0x7cb838 : 0x8cc642);
      crowns.setColorAt(i, col);
    });
    crowns.castShadow = false;
    crowns.receiveShadow = true;
    crowns.computeBoundingSphere();
    crowns.name = 'Ilha Velha · Copas do Mangue';
    root.add(crowns);

    // Lower mangrove fringe foliage tucked near outer trunks (uses shrubTex)
    const fringeCount = Math.min(canopySites.length, 40);
    const fringeMat = new MeshLambertMaterial({
      color: 0xffffff,
      map: shrubTex,
      alphaTest: 0.44,
      side: DoubleSide,
    });
    const fringeGeo = new PlaneGeometry(1.75, 1.45);
    const fringe = new InstancedMesh(fringeGeo, fringeMat, fringeCount);
    for (let i = 0; i < fringeCount; i++) {
      const [x, y, z, s, seed] = canopySites[i];
      obj.position.set(x, y - s * 0.55, z);
      obj.rotation.set(-0.22, randomAt(i, seed, 770) * PI * 2, 0);
      obj.scale.setScalar(0.85 + randomAt(i, seed, 771) * 0.55);
      obj.updateMatrix();
      fringe.setMatrixAt(i, obj.matrix);
      col.setHex(i % 2 ? 0x649430 : 0x7aa838);
      fringe.setColorAt(i, col);
    }
    fringe.receiveShadow = true;
    fringe.computeBoundingSphere();
    fringe.name = 'Ilha Velha · Folhagem Baixa Mangue';
    root.add(fringe);
  }

  // 3. Organic weathered mossy-grey pneumatophores (clustered knotted roots, NOT stark black bowling pins!)
  if (pneumatoSites.length) {
    const pGeo = new CylinderGeometry(0.012, 0.044, 1.0, 5);
    const pMat = new MeshLambertMaterial({
      color: 0x6f6554,
      map: barkTex,
    });
    const pneumatos = new InstancedMesh(pGeo, pMat, pneumatoSites.length);
    const obj = new Object3D(), col = new Color();
    pneumatoSites.forEach(([x, y, z, h], i) => {
      obj.position.set(x, y, z);
      obj.rotation.set((randomAt(i, 1, 780) - 0.5) * 0.36, randomAt(i, 2, 781) * PI * 2, (randomAt(i, 3, 782) - 0.5) * 0.36);
      obj.scale.set(0.8 + randomAt(i, 4, 783) * 0.55, h * (0.75 + randomAt(i, 5, 784) * 0.55), 0.8 + randomAt(i, 6, 785) * 0.55);
      obj.updateMatrix();
      pneumatos.setMatrixAt(i, obj.matrix);
      col.setHex(i % 3 === 0 ? 0x7c745c : i % 2 ? 0x5c5340 : 0x695e47);
      pneumatos.setColorAt(i, col);
    });
    pneumatos.receiveShadow = true;
    pneumatos.computeBoundingSphere();
    pneumatos.name = 'Ilha Velha · Pneumatóforos';
    root.add(pneumatos);
  }

  // 4. Reflective dark shallow tidal puddles resting inside the muddy mangrove swamp floor (ref #2!)
  let puddles=null;
  if (puddleSites.length) {
    const pdParts = [];
    for (let i = 0; i < puddleSites.length; i++) {
      const [px, _py, pz, pr, seed] = puddleSites[i];
      const pg = new PlaneGeometry(1, 1, 3, 3);
      pg.rotateX(-PI / 2);
      const pos = pg.attributes.position;
      const ca = cos(seed), sa = sin(seed);
      for (let v = 0; v < pos.count; v++) {
        const lx = pos.getX(v) * pr, lz = pos.getZ(v) * pr * 0.72;
        const wx = px + lx * ca - lz * sa, wz = pz + lx * sa + lz * ca;
        pos.setXYZ(v, wx, sea + max(survey(wx, wz), -0.05) + 0.065, wz);
      }
      pg.computeVertexNormals();
      pdParts.push(prep(pg));
      pg.dispose();
    }
    const mergedPud = mergeGeometries(pdParts);
    for (const g of pdParts) g.dispose();
    const pdMat = new MeshStandardMaterial({
      color: 0x1d261f,
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    pdMat.customProgramCacheKey = () => 'mangrove-puddles-feather';
    pdMat.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 pUv;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\npUv=uv;');
      shader.fragmentShader = 'varying vec2 pUv;\n' + shader.fragmentShader.replace('#include <dithering_fragment>', `
        float edge = length(pUv - 0.5) * 2.0;
        gl_FragColor.a *= (1.0 - smoothstep(0.35, 0.98, edge)) * 0.76;
        #include <dithering_fragment>
      `);
    };
    puddles = new Mesh(mergedPud, pdMat);
    puddles.renderOrder = 2;
    puddles.name = 'Ilha Velha · Poças do Mangue';
    root.add(puddles);
  }

  // 4b. Full 3D Juçara palms (curved slender ringed trunk + radiating arching frond crown!)
  if (transitionPalmSites.length) {
    const trunkCurve = new CatmullRomCurve3([
      new Vector3(0, -1.85, 0),
      new Vector3(0.05, -0.3, 0.01),
      new Vector3(0.28, 2.2, 0.06),
      new Vector3(0.68, 4.9, 0.14),
      new Vector3(0.95, 7.2, 0.18),
    ]);
    const trunkGeo = new TubeGeometry(trunkCurve, 10, 0.135, 6, false);
    const tp = trunkGeo.attributes.position;
    for (let vi = 0; vi < tp.count; vi++) {
      const y = tp.getY(vi);
      const t = Math.max(0, Math.min(1, y / 7.2));
      const c = trunkCurve.getPointAt(t);
      const taper = 1.45 - 0.72 * t + Math.sin(t * 26.0) * 0.035;
      tp.setXYZ(vi, c.x + (tp.getX(vi) - c.x) * taper, c.y + (tp.getY(vi) - c.y) * taper, c.z + (tp.getZ(vi) - c.z) * taper);
    }
    trunkGeo.computeVertexNormals();
    const trunkMat = new MeshLambertMaterial({ color: 0x9c8870, map: barkTex });
    const palmTrunks = new InstancedMesh(trunkGeo, trunkMat, transitionPalmSites.length);

    // Build arched pinnate frond crown radiating from crown top (0.95, 7.2, 0.18)
    const frondParts = [];
    const tiers = [
      { count: 4, len: 2.55, wid: 1.05, pitch: 0.42, droop: 0.55 }, // upper rising fronds
      { count: 5, len: 3.15, wid: 1.25, pitch: 0.96, droop: 1.05 }, // wide spreading crown
      { count: 3, len: 2.85, wid: 1.15, pitch: 1.42, droop: 1.28 }, // drooping lower fronds
    ];
    for (let ti = 0; ti < tiers.length; ti++) {
      const tier = tiers[ti];
      for (let f = 0; f < tier.count; f++) {
        const yaw = (f / tier.count) * PI * 2 + ti * 0.68;
        const fg = new PlaneGeometry(tier.wid, tier.len, 2, 5);
        const fp = fg.attributes.position;
        for (let vi = 0; vi < fp.count; vi++) {
          const lx = fp.getX(vi);
          const ly = fp.getY(vi) + tier.len * 0.5;
          const u = ly / tier.len;
          const droopZ = tier.droop * u * u; // curves gracefully downward after rotateX(pitch)!
          const foldZ = Math.abs(lx) * 0.16 * (0.4 + 0.6 * u); // natural V-pleat on palm frond!
          fp.setXYZ(vi, lx, ly, droopZ + foldZ);
        }
        fg.rotateX(tier.pitch);
        fg.rotateY(yaw);
        fg.translate(0.95, 7.12, 0.18);
        fg.computeVertexNormals();
        frondParts.push(prep(fg));
        fg.dispose();
      }
    }
    const crownGeo = mergeGeometries(frondParts);
    for (const g of frondParts) g.dispose();
    const crownMat = new MeshLambertMaterial({ map: palmTex, alphaTest: 0.42, side: DoubleSide });
    const palmCrowns = new InstancedMesh(crownGeo, crownMat, transitionPalmSites.length);

    const pObj = new Object3D(), pCol = new Color();
    transitionPalmSites.forEach(([x, y, z, s], i) => {
      pObj.position.set(x, y, z);
      pObj.rotation.set((randomAt(i, 1, 868) - 0.5) * 0.08, randomAt(i, 2, 869) * PI * 2, (randomAt(i, 3, 870) - 0.5) * 0.08);
      pObj.scale.setScalar(s * (0.88 + randomAt(i, 4, 871) * 0.28));
      pObj.updateMatrix();
      palmTrunks.setMatrixAt(i, pObj.matrix);
      palmCrowns.setMatrixAt(i, pObj.matrix);
      pCol.setHex(i % 3 === 0 ? 0xcce2a8 : i % 2 ? 0xdff0c4 : 0xb8d492);
      palmCrowns.setColorAt(i, pCol);
    });
    palmTrunks.receiveShadow = true;
    palmCrowns.receiveShadow = true;
    palmTrunks.computeBoundingSphere();
    palmCrowns.computeBoundingSphere();
    palmTrunks.name = 'Ilha Velha · Troncos Palmeiras Mangue';
    palmCrowns.name = 'Ilha Velha · Palmeiras Mangue';
    root.add(palmTrunks, palmCrowns);
  }

  // === FASE 2: Fallen mossy logs, vertical Rhizophora propagules & weathered wooden canoe on the mudflat! ===
  {
    const logParts = [];
    for (const [lu, lv, len, rad, yaw] of [
      [88, 198, 4.4, 0.16, 0.52],
      [96, 189, 3.8, 0.14, -0.35],
      [112, 196, 4.8, 0.18, 0.88],
      [74, 206, 3.5, 0.13, 1.15],
      [104, 212, 4.1, 0.15, -0.78],
      [82, 184, 3.6, 0.12, 0.22],
    ]) {
      const [lx, lz] = toWorld(lu, lv);
      const ly = sea + max(survey(lx, lz), -0.32) + rad * 0.28;
      const g = new CylinderGeometry(rad * 0.72, rad, len, 6, 3);
      g.rotateZ(PI * 0.5);
      g.rotateY(yaw);
      g.translate(lx, ly, lz);
      logParts.push(prep(g));
      g.dispose();
    }
    const mergedLogs = mergeGeometries(logParts);
    for (const g of logParts) g.dispose();
    const logMesh = new Mesh(mergedLogs, new MeshLambertMaterial({ color: 0x7c6e5c, map: barkTex }));
    logMesh.receiveShadow = true;
    logMesh.name = 'Ilha Velha · Troncos Caídos Mangue';
    root.add(logMesh);

    // Young green-brown red mangrove propagules sprouting in clusters on the wet mudflat
    const propSites = [];
    for (let i = 0; i < 65; i++) {
      const pu = 56 + randomAt(i, 1, 1421) * 76, pv = 178 + randomAt(i, 2, 1422) * 44;
      const [px, pz] = toWorld(pu, pv);
      const py = survey(px, pz);
      if (py > -0.15 && py < 1.25) propSites.push([px, sea + py + 0.14, pz, 0.34 + randomAt(i, 3, 1423) * 0.28]);
    }
    if (propSites.length) {
      const prGeo = new CylinderGeometry(0.012, 0.026, 1.0, 4);
      const prMat = new MeshLambertMaterial({ color: 0x4b6e24 });
      const props = new InstancedMesh(prGeo, prMat, propSites.length);
      const prObj = new Object3D(), prCol = new Color();
      propSites.forEach(([x, y, z, h], i) => {
        prObj.position.set(x, y, z);
        prObj.rotation.set((randomAt(i, 4, 1424) - 0.5) * 0.28, randomAt(i, 5, 1425) * PI * 2, (randomAt(i, 6, 1426) - 0.5) * 0.28);
        prObj.scale.set(1, h, 1);
        prObj.updateMatrix();
        props.setMatrixAt(i, prObj.matrix);
        prCol.setHex(i % 3 === 0 ? 0x5c802c : i % 2 ? 0x426120 : 0x6a5534);
        props.setColorAt(i, prCol);
      });
      props.computeBoundingSphere();
      props.name = 'Ilha Velha · Propágulos Mangue';
      root.add(props);
    }

    // Weathered dugout fishing canoe resting half-buried in the mangrove mud entrance (storytelling focal point!)
    const [cx, cz] = toWorld(82, 206);
    const cy = sea + max(survey(cx, cz), -0.05) + 0.12;
    const canoe = new Group();
    canoe.name = 'Ilha Velha · Canoa Mangue';
    const cMat = new MeshLambertMaterial({ color: 0x6d5034, map: barkTex });
    const hull = new CylinderGeometry(0.42, 0.30, 3.85, 8, 1, true, 0, PI);
    hull.rotateZ(PI * 0.5);
    hull.rotateX(PI);
    const hullMesh = new Mesh(hull, cMat);
    hullMesh.scale.set(1, 0.92, 1.05);
    hullMesh.material.side = DoubleSide;
    canoe.add(hullMesh);
    for (const bx of [-0.75, 0.55]) {
      const seat = new Mesh(new CylinderGeometry(0.06, 0.06, 0.72, 5), cMat);
      seat.rotation.x = PI * 0.5;
      seat.position.set(bx, 0.12, 0);
      canoe.add(seat);
    }
    const oar = new Mesh(new CylinderGeometry(0.025, 0.025, 2.25, 5), new MeshLambertMaterial({ color: 0x8d6a48 }));
    oar.rotation.z = PI * 0.5 + 0.14;
    oar.rotation.y = 0.22;
    oar.position.set(0.35, 0.22, 0.12);
    canoe.add(oar);
    canoe.position.set(cx, cy, cz);
    canoe.rotation.set(0.08, 0.68, -0.11);
    root.add(canoe);
  }

  // === FASE 3: Modeled Crabs + 3D Mud Burrows, Nursery Fish School & Coastal Herons ===
  let crabs=null;
  const crabObj=new Object3D();
  if(crabData.length){
    // 3D mud burrow mounds with dark hole cavity right beneath each crab!
    const moundGeo=new CylinderGeometry(0.11,0.22,0.09,7);
    const holeGeo=new CylinderGeometry(0.068,0.062,0.05,6);
    holeGeo.translate(0,0.025,0);
    const moundParts=[prep(moundGeo)];
    moundGeo.dispose();
    const burrows=new InstancedMesh(mergeGeometries(moundParts),new MeshLambertMaterial({color:0x3a2e22}),crabData.length);
    const holes=new InstancedMesh(holeGeo,new MeshLambertMaterial({color:0x0f0b08}),crabData.length);
    for(const g of moundParts)g.dispose();
    const bObj=new Object3D();
    crabData.forEach((c,i)=>{
      bObj.position.set(c.x,c.y-0.02,c.z);
      bObj.rotation.set(0,c.ang,0);
      bObj.scale.set(1.0+randomAt(i,1,1501)*0.35,1,1.0+randomAt(i,2,1502)*0.35);
      bObj.updateMatrix();
      burrows.setMatrixAt(i,bObj.matrix);
      holes.setMatrixAt(i,bObj.matrix);
    });
    burrows.computeBoundingSphere();
    holes.computeBoundingSphere();
    burrows.name='Ilha Velha · Tocas Caranguejo';
    holes.name='Ilha Velha · Buracos Caranguejo';
    root.add(burrows,holes);

    // Sculpted crab silhouette (carapace + twin raised claws + eye stalks) merged into ONE InstancedMesh!
    const cParts=[];
    const shell=new CylinderGeometry(0.075,0.062,0.044,7);
    shell.scale(1.38,1.0,0.92);
    cParts.push(prep(shell));shell.dispose();
    for(const side of [-1,1]){
      const claw=new CylinderGeometry(0.018,0.032,0.095,5);
      claw.rotateZ(PI*0.38*side);
      claw.rotateY(0.35*side);
      claw.translate(side*0.105,0.012,0.075);
      cParts.push(prep(claw));claw.dispose();
      const leg=new CylinderGeometry(0.009,0.009,0.12,4);
      leg.rotateZ(PI*0.42*side);
      leg.translate(side*0.11,-0.012,-0.015);
      cParts.push(prep(leg));leg.dispose();
    }
    const cGeo=mergeGeometries(cParts);
    for(const g of cParts)g.dispose();
    const cMat=new MeshLambertMaterial({color:0xc94d1e});
    crabs=new InstancedMesh(cGeo,cMat,crabData.length);
    crabs.frustumCulled=false;
    crabs.name='Ilha Velha · Caranguejos Mangue';
    root.add(crabs);
  }

  // Juvenile fish nursery school circling smoothly among submerged mangrove prop roots!
  const nurseryData=[];
  for(let f=0;f<32;f++){
    const anchor=waterRoots[f%Math.max(1,waterRoots.length)]??toWorld(86,182);
    nurseryData.push({
      cx:anchor[0]+(randomAt(f,1,1511)-0.5)*1.4,
      cz:anchor[1]+(randomAt(f,2,1512)-0.5)*1.4,
      y:sea-0.28-randomAt(f,3,1513)*0.45,
      rad:0.85+randomAt(f,4,1514)*1.15,
      spd:0.75+randomAt(f,5,1515)*0.65,
      ph:randomAt(f,6,1516)*6.28,
      sz:0.42+randomAt(f,7,1517)*0.34,
    });
  }
  const nParts=[];
  const nBody=new CylinderGeometry(0.009,0.052,0.28,5);
  nBody.rotateX(PI/2);
  nBody.scale(0.45,1.0,1.0);
  nParts.push(prep(nBody));nBody.dispose();
  const nTail=new PlaneGeometry(0.08,0.09);
  nTail.rotateY(PI/2);
  nTail.translate(0,0,-0.17);
  nParts.push(prep(nTail));nTail.dispose();
  const nurseryFish=new InstancedMesh(mergeGeometries(nParts),new MeshLambertMaterial({side:DoubleSide}),nurseryData.length);
  for(const g of nParts)g.dispose();
  const nCol=new Color();
  for(let f=0;f<nurseryData.length;f++){
    nCol.setHex(f%3===0?0xcfd8cb:f%2?0x9cb3a8:0x829980);
    nurseryFish.setColorAt(f,nCol);
  }
  nurseryFish.computeBoundingSphere();
  nurseryFish.name='Ilha Velha · Berçário Mangue';
  root.add(nurseryFish);
  const nObj=new Object3D();

  // Coastal white herons (garças) perched quietly on muddy edges and fallen logs
  const heronSites=[];
  for(const [hu,hv,yaw] of [[86,196,0.8],[108,194,-1.2],[72,202,0.3],[98,180,2.1]]){
    const [hx,hz]=toWorld(hu,hv);
    const hy=sea+max(survey(hx,hz),-0.02);
    heronSites.push([hx,hy,hz,yaw]);
  }
  if(heronSites.length){
    const hParts=[];
    const hBody=new CylinderGeometry(0.09,0.13,0.46,6);
    hBody.rotateX(PI*0.36);hBody.translate(0,0.68,0);
    hParts.push(prep(hBody));hBody.dispose();
    const hNeck=new CylinderGeometry(0.032,0.048,0.48,5);
    hNeck.rotateX(-0.22);hNeck.translate(0,0.98,0.18);
    hParts.push(prep(hNeck));hNeck.dispose();
    const hBeak=new CylinderGeometry(0.005,0.022,0.22,4);
    hBeak.rotateX(PI*0.48);hBeak.translate(0,1.18,0.30);
    hParts.push(prep(hBeak));hBeak.dispose();
    for(const side of [-1,1]){
      const hLeg=new CylinderGeometry(0.012,0.012,0.58,4);
      hLeg.translate(side*0.055,0.28,-0.02);
      hParts.push(prep(hLeg));hLeg.dispose();
    }
    const herons=new InstancedMesh(mergeGeometries(hParts),new MeshLambertMaterial({color:0xf4f4ec}),heronSites.length);
    for(const g of hParts)g.dispose();
    const hObj=new Object3D();
    heronSites.forEach(([x,y,z,yaw],i)=>{
      hObj.position.set(x,y,z);
      hObj.rotation.set(0,yaw,0);
      hObj.scale.setScalar(0.92+randomAt(i,1,1521)*0.22);
      hObj.updateMatrix();
      herons.setMatrixAt(i,hObj.matrix);
    });
    herons.computeBoundingSphere();
    herons.name='Ilha Velha · Garças Mangue';
    root.add(herons);
  }

  const [mouthX, mouthZ] = toWorld(102, 192);
  root.audioWeight = eye => {
    const d = Math.hypot(eye.x - mouthX, eye.z - mouthZ);
    return max(0, min(1, 1 - (d - 22) / 56));
  };
  let lastRootSortX = 1e9, lastRootSortZ = 1e9;
  root.tick = (time, _daylight, eye, oceanUniforms = null) => {
    const dMouth = Math.hypot(eye.x - mouthX, eye.z - mouthZ);
    const near = dMouth < 260;
    root.visible = near;
    if (!near) return;
    // Dynamically fill uMgRoots[36] with the 36 CLOSEST submerged mangrove trees around the player/camera!
    if (oceanUniforms?.uMgRoots && waterRoots.length && Math.hypot(eye.x - lastRootSortX, eye.z - lastRootSortZ) > 6.0) {
      lastRootSortX = eye.x;
      lastRootSortZ = eye.z;
      const ranked = waterRoots
        .map(r => ({ r, d2: (r[0] - eye.x) ** 2 + (r[1] - eye.z) ** 2 }))
        .sort((a, b) => a.d2 - b.d2);
      const arr = oceanUniforms.uMgRoots.value;
      for (let i = 0; i < arr.length; i++) {
        const hit = ranked[i]?.r;
        if (hit) arr[i].set(hit[0], hit[1], hit[2], 1);
        else arr[i].set(0, -9999, 0, 0);
      }
    }
    barkClock.value = time;
    swayClock.value = time;
    if (puddles) {
      puddles.visible = dMouth < 160;
      if (puddles.visible && oceanUniforms?.tide) puddles.position.y = oceanUniforms.tide.value * 0.85;
    }
    const nearLife = dMouth < 105;
    if (crabs) {
      crabs.visible = nearLife;
      if (nearLife) {
        for(let i=0;i<crabData.length;i++){
          const c=crabData[i];
          const cycle=sin(time*0.72+c.phase);
          const out=max(0,min(1,(cycle+0.15)/0.45));
          const walk=sin(time*1.85+c.phase*2.1)*c.amp*out;
          const cx=c.x+cos(c.ang)*walk, cz=c.z+sin(c.ang)*walk;
          crabObj.position.set(cx,c.y-(1-out)*0.11,cz);
          crabObj.rotation.set(0,c.ang+PI/2,0);
          crabObj.scale.setScalar(out>0.02?1.0:0.001);
          crabObj.updateMatrix();
          crabs.setMatrixAt(i,crabObj.matrix);
        }
        crabs.instanceMatrix.needsUpdate=true;
      }
    }
    nurseryFish.visible = nearLife;
    if (nearLife) {
      const tideShift=oceanUniforms?.tide?.value??0;
      for(let i=0;i<nurseryData.length;i++){
        const d=nurseryData[i];
        const a=time*d.spd+d.ph;
        const x=d.cx+cos(a)*d.rad, z=d.cz+sin(a)*d.rad*0.82;
        const nx=d.cx+cos(a+0.1)*d.rad, nz=d.cz+sin(a+0.1)*d.rad*0.82;
        nObj.position.set(x,d.y+tideShift*0.75+sin(time*1.6+d.ph)*0.04,z);
        nObj.rotation.set(0,Math.atan2(nx-x,nz-z)+sin(time*9.0+d.ph)*0.14,0);
        nObj.scale.setScalar(d.sz);
        nObj.updateMatrix();
        nurseryFish.setMatrixAt(i,nObj.matrix);
      }
      nurseryFish.instanceMatrix.needsUpdate=true;
    }
  };
  root.dispose = () => {
    for (const c of root.children) {
      c.geometry?.dispose();
      c.material?.dispose();
    }
  };
  return root;
}
